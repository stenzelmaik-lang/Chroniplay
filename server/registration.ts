import { env } from "cloudflare:workers";
import { database, HttpError } from "@/server/database";
import { hashPassword, normalizeEmail, rateAllowed, rateKey, recordFailure } from "@/server/platform-auth";
import { mailReady, publicOrigin, renderMail, sendMail } from "@/server/mailer";
import { contributorDecisionInput, DISCORD_INVITE, forgotConfirmInput, forgotInput, mailFeatures, PLATFORM_HOME_CAMPAIGN, registerInput, REGISTRATION_TTL_MS, RESET_TTL_MS, verifyInput } from "@/domain/registration";

type TokenRow = { id: string; email_normalized: string; display_name: string | null; password_hash: string | null; target_user_id: string | null; contribution?: string | null; motivation?: string | null; discord_name?: string | null };
const now = () => new Date().toISOString();
const vars = () => env as unknown as { REGISTRATION_OPEN?: string; AUTH_ACCESS_ENVIRONMENT?: string };
const tokenEnvironment = () => vars().AUTH_ACCESS_ENVIRONMENT ?? "unset";
async function digest(token: string) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))].map(b => b.toString(16).padStart(2, "0")).join(""); }
function newToken() { return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", ""); }
const tooMany = () => new HttpError(429, "Zu viele Versuche. Bitte später erneut versuchen.");

export function accountFeatures() { return mailFeatures(vars(), mailReady()); }
// Same answer whether or not the address is known: no account enumeration.
const accepted = { ok: true, message: "Wenn die Angaben passen, ist eine E-Mail unterwegs. Bitte schau auch im Spam-Ordner nach." };

async function throttle(scope: string, req: Request) {
  const key = await rateKey(scope, req);
  if (!await rateAllowed(key)) throw tooMany();
  await recordFailure(key); // every request counts: 5 per 15 minutes and address
}
async function sweep() { await database().prepare("DELETE FROM auth_email_tokens WHERE expires_at<? OR (consumed_at IS NOT NULL AND consumed_at<?)").bind(now(), new Date(Date.now() - 7 * 86400000).toISOString()).run(); }

export async function register(req: Request, value: unknown) {
  if (!accountFeatures().registration) throw new HttpError(404, "Die Registrierung ist noch nicht geöffnet.");
  const p = registerInput.safeParse(value);
  if (!p.success) throw new HttpError(400, "Bitte Eingaben prüfen: Anzeigename 2–80 Zeichen, Passwort 12–200 Zeichen, gleiche Bestätigung, was du mitbringst und einbringen möchtest (je 20–1.000 Zeichen), Discord-Name (2–32 Zeichen, Buchstaben, Ziffern, _ und .), unbezahlte Mitwirkung, Discord und Datenschutzhinweis bestätigt.");
  await throttle("register", req);
  const d = p.data, email = normalizeEmail(d.email), db = database(), stamp = now();
  // Hash first on every path so timing does not reveal whether the address exists.
  const pw = await hashPassword(d.password);
  await sweep();
  const existing = await db.prepare("SELECT id FROM auth_users WHERE email_normalized=?").bind(email).first();
  const origin = publicOrigin(req);
  if (existing) {
    const m = renderMail({ title: "Du hast schon ein Konto", intro: "Jemand wollte mit dieser Adresse ein neues ChroniPlay-Konto anlegen. Es gibt aber schon eines.", action: { label: "Zur Anmeldung", url: `${origin}/anmelden` }, outro: "Passwort vergessen? Auf der Anmeldeseite kannst du ein neues setzen. Warst du das nicht, kannst du diese Mail ignorieren." });
    await sendMail({ to: email, subject: "Dein ChroniPlay-Konto", ...m });
    return accepted;
  }
  const open = await db.prepare("SELECT COUNT(*) AS n FROM auth_email_tokens WHERE email_normalized=? AND purpose='register' AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>? AND created_at>?").bind(email, stamp, new Date(Date.now() - 3600000).toISOString()).first<{ n: number }>();
  if ((open?.n ?? 0) >= 3) return accepted; // quietly cap mails to one address
  const token = newToken(), id = crypto.randomUUID();
  await db.batch([
    db.prepare("UPDATE auth_email_tokens SET revoked_at=?,password_hash='-',display_name='-',contribution=NULL,motivation=NULL,discord_name=NULL WHERE email_normalized=? AND purpose='register' AND consumed_at IS NULL AND revoked_at IS NULL").bind(stamp, email),
    db.prepare("INSERT INTO auth_email_tokens(id,token_hash,purpose,environment,email_normalized,display_name,password_hash,contribution,motivation,discord_name,created_at,expires_at) VALUES(?,?,'register',?,?,?,?,?,?,?,?,?)").bind(id, await digest(token), tokenEnvironment(), email, d.displayName, pw, d.contribution, d.motivation, d.discordName, stamp, new Date(Date.now() + REGISTRATION_TTL_MS).toISOString()),
  ]);
  const m = renderMail({ title: `Danke für deine Bewerbung, ${d.displayName}`, intro: "Bitte bestätige deine E-Mail-Adresse. Danach liegt deine Bewerbung als Mitwirkende*r bei pan0ram, und du bekommst im Discord eine Einladung zum Gespräch. Der Link gilt 24 Stunden und nur einmal.", action: { label: "E-Mail bestätigen", url: `${origin}/registrieren/bestaetigen#${token}` }, outro: `Geplant wird gemeinsam im Discord, in der Weltenrast: ${DISCORD_INVITE} – schau im Forum #website-entwicklung vorbei. Hast du dich nicht registriert? Dann ignoriere diese Mail einfach, es wird kein Konto angelegt.` });
  await sendMail({ to: email, subject: "Bitte bestätige deine Bewerbung bei ChroniPlay", ...m });
  return accepted;
}

export async function verifyRegistration(req: Request, value: unknown) {
  const p = verifyInput.safeParse(value); if (!p.success) throw new HttpError(400, "Der Bestätigungslink ist ungültig.");
  const key = await rateKey("register-verify", req); if (!await rateAllowed(key)) throw tooMany();
  const db = database(), stamp = now(), hash = await digest(p.data.token);
  const t = await db.prepare("SELECT id,email_normalized,display_name,password_hash,target_user_id,contribution,motivation,discord_name FROM auth_email_tokens WHERE token_hash=? AND purpose='register' AND environment=? AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>?").bind(hash, tokenEnvironment(), stamp).first<TokenRow>();
  if (!t) { await recordFailure(key); throw new HttpError(400, "Der Bestätigungslink ist ungültig, abgelaufen oder schon benutzt."); }
  const userId = crypto.randomUUID(), memberId = crypto.randomUUID(), owns = "EXISTS(SELECT 1 FROM auth_email_tokens WHERE id=? AND consumed_by=?)";
  try {
    const r = await db.batch([
      db.prepare("UPDATE auth_email_tokens SET consumed_at=?,consumed_by=? WHERE id=? AND token_hash=? AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>? AND NOT EXISTS(SELECT 1 FROM auth_users WHERE email_normalized=?)").bind(stamp, userId, t.id, hash, stamp, t.email_normalized),
      db.prepare(`INSERT INTO auth_users(id,email,email_normalized,display_name,password_hash,email_verified_at,status,created_at,updated_at) SELECT ?,?,?,?,?,?,'active',?,? WHERE ${owns}`).bind(userId, t.email_normalized, t.email_normalized, t.display_name, t.password_hash, stamp, stamp, stamp, t.id, userId),
      db.prepare(`INSERT INTO auth_identities(id,user_id,provider,provider_subject,provider_email,created_at,updated_at) SELECT ?,?,'local',?,?,?,? WHERE ${owns}`).bind(crypto.randomUUID(), userId, userId, t.email_normalized, stamp, stamp, t.id, userId),
      // Home marker for platform members; carries no campaign rights and is hidden from campaign lists.
      db.prepare(`INSERT INTO campaigns(id,name,created_at) SELECT ?,'ChroniPlay Plattform',? WHERE ${owns} AND NOT EXISTS(SELECT 1 FROM campaigns WHERE id=?)`).bind(PLATFORM_HOME_CAMPAIGN, stamp, t.id, userId, PLATFORM_HOME_CAMPAIGN),
      db.prepare(`INSERT INTO members(id,campaign_id,email,name,status,created_at) SELECT ?,?,?,?,'active',? WHERE ${owns}`).bind(memberId, PLATFORM_HOME_CAMPAIGN, t.email_normalized, t.display_name, stamp, t.id, userId),
      db.prepare(`INSERT INTO auth_member_links(auth_user_id,member_id,approved_by,approval_reference,linked_at) SELECT ?,?,'self-registration',?,? WHERE ${owns}`).bind(userId, memberId, "REGISTRATION:" + t.id, stamp, t.id, userId),
      db.prepare(`INSERT INTO contributor_profiles(user_id,contribution,motivation,discord_name,created_at) SELECT ?,?,?,?,? WHERE ${owns} AND ? IS NOT NULL`).bind(userId, t.contribution ?? null, t.motivation ?? null, t.discord_name ?? null, stamp, t.id, userId, t.contribution ?? null),
      // Data minimisation: the pending copies are no longer needed.
      db.prepare("UPDATE auth_email_tokens SET password_hash='-',display_name='-',contribution=NULL,motivation=NULL,discord_name=NULL WHERE id=? AND consumed_by=?").bind(t.id, userId),
      db.prepare(`INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'registration.verified',?,? WHERE ${owns}`).bind(crypto.randomUUID(), userId, userId, JSON.stringify({ tokenId: t.id }), stamp, t.id, userId),
    ]);
    if (r[0].meta.changes !== 1) throw new HttpError(409, "Der Link wurde inzwischen benutzt, oder es gibt schon ein Konto mit dieser Adresse.");
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(409, "Das Konto konnte nicht angelegt werden. Bitte melde dich an oder registriere dich neu.");
  }
  return { ok: true }; // explicit login afterwards, like invitations
}

export async function requestPasswordReset(req: Request, value: unknown) {
  if (!accountFeatures().selfReset) throw new HttpError(404, "Das Zurücksetzen per E-Mail ist noch nicht verfügbar.");
  const p = forgotInput.safeParse(value); if (!p.success) throw new HttpError(400, "Bitte eine gültige E-Mail-Adresse eingeben.");
  await throttle("password-forgot", req);
  const email = normalizeEmail(p.data.email), db = database(), stamp = now();
  await sweep();
  const user = await db.prepare("SELECT u.id,u.display_name FROM auth_users u JOIN auth_member_links l ON l.auth_user_id=u.id WHERE u.email_normalized=? AND u.status='active' AND u.email_verified_at IS NOT NULL").bind(email).first<{ id: string; display_name: string }>();
  if (!user) return accepted;
  const recent = await db.prepare("SELECT COUNT(*) AS n FROM auth_email_tokens WHERE target_user_id=? AND purpose='reset' AND created_at>?").bind(user.id, new Date(Date.now() - 3600000).toISOString()).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 3) return accepted;
  const token = newToken();
  await db.batch([
    db.prepare("UPDATE auth_email_tokens SET revoked_at=? WHERE target_user_id=? AND purpose='reset' AND consumed_at IS NULL AND revoked_at IS NULL").bind(stamp, user.id),
    db.prepare("INSERT INTO auth_email_tokens(id,token_hash,purpose,environment,email_normalized,target_user_id,created_at,expires_at) VALUES(?,?,'reset',?,?,?,?,?)").bind(crypto.randomUUID(), await digest(token), tokenEnvironment(), email, user.id, stamp, new Date(Date.now() + RESET_TTL_MS).toISOString()),
    db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) VALUES(?,?,?,'password.reset_requested','{}',?)").bind(crypto.randomUUID(), user.id, user.id, stamp),
  ]);
  const m = renderMail({ title: "Neues Passwort setzen", intro: `Hallo ${user.display_name}, für dein ChroniPlay-Konto wurde ein neues Passwort angefordert. Der Link gilt 30 Minuten und nur einmal.`, action: { label: "Neues Passwort setzen", url: `${publicOrigin(req)}/passwort-vergessen#${token}` }, outro: "Warst du das nicht? Dann ignoriere diese Mail, dein Passwort bleibt unverändert." });
  await sendMail({ to: email, subject: "Neues Passwort für ChroniPlay", ...m });
  return accepted;
}

export async function confirmPasswordReset(req: Request, value: unknown) {
  const p = forgotConfirmInput.safeParse(value); if (!p.success) throw new HttpError(400, "Bitte Passwörter prüfen: 12–200 Zeichen, gleiche Bestätigung.");
  const key = await rateKey("password-forgot-confirm", req); if (!await rateAllowed(key)) throw tooMany();
  const db = database(), stamp = now(), hash = await digest(p.data.token);
  const t = await db.prepare("SELECT t.id,t.email_normalized,t.target_user_id,u.version FROM auth_email_tokens t JOIN auth_users u ON u.id=t.target_user_id WHERE t.token_hash=? AND t.purpose='reset' AND t.environment=? AND t.consumed_at IS NULL AND t.revoked_at IS NULL AND t.expires_at>? AND u.status='active'").bind(hash, tokenEnvironment(), stamp).first<TokenRow & { version: number }>();
  if (!t) { await recordFailure(key); throw new HttpError(400, "Der Link ist ungültig, abgelaufen oder schon benutzt."); }
  const pw = await hashPassword(p.data.password), nonce = crypto.randomUUID(), owns = "EXISTS(SELECT 1 FROM auth_email_tokens WHERE id=? AND consumed_by=?)";
  const r = await db.batch([
    db.prepare("UPDATE auth_email_tokens SET consumed_at=?,consumed_by=? WHERE id=? AND token_hash=? AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>? AND EXISTS(SELECT 1 FROM auth_users u WHERE u.id=auth_email_tokens.target_user_id AND u.version=? AND u.status='active')").bind(stamp, nonce, t.id, hash, stamp, t.version),
    db.prepare(`UPDATE auth_users SET password_hash=?,version=version+1,updated_at=? WHERE id=? AND version=? AND ${owns}`).bind(pw, stamp, t.target_user_id, t.version, t.id, nonce),
    db.prepare(`UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL AND ${owns}`).bind(stamp, t.target_user_id, t.id, nonce),
    db.prepare(`UPDATE auth_email_tokens SET revoked_at=? WHERE target_user_id=? AND consumed_at IS NULL AND revoked_at IS NULL AND ${owns}`).bind(stamp, t.target_user_id, t.id, nonce),
    db.prepare(`UPDATE auth_access_grants SET revoked_at=? WHERE target_user_id=? AND purpose='reset' AND consumed_at IS NULL AND revoked_at IS NULL AND ${owns}`).bind(stamp, t.target_user_id, t.id, nonce),
    db.prepare(`INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'password.reset_by_mail','{}',? WHERE ${owns}`).bind(crypto.randomUUID(), t.target_user_id, t.target_user_id, stamp, t.id, nonce),
  ]);
  if (r[0].meta.changes !== 1) throw new HttpError(409, "Der Link wurde inzwischen benutzt. Bitte fordere einen neuen an.");
  const m = renderMail({ title: "Dein Passwort wurde geändert", intro: "Das Passwort deines ChroniPlay-Kontos wurde eben über den Link aus unserer Mail geändert. Alle bisherigen Anmeldungen wurden beendet.", outro: "Warst du das nicht? Setze sofort über „Passwort vergessen“ ein neues Passwort und melde dich bei der Projektleitung." });
  await sendMail({ to: t.email_normalized, subject: "Dein ChroniPlay-Passwort wurde geändert", ...m });
  return { ok: true };
}

// Operator view only (the admin page and API sit behind the operator gate).
export type ContributorApplication = { id: string; displayName: string; contribution: string; motivation: string; discordName: string; status: "new" | "invited" | "declined"; version: number; createdAt: string; decidedAt: string | null };
export async function contributorApplications() {
  const r = await database().prepare("SELECT c.user_id AS id,u.display_name AS displayName,c.contribution,c.motivation,c.discord_name AS discordName,c.status,c.version,c.created_at AS createdAt,c.decided_at AS decidedAt FROM contributor_profiles c JOIN auth_users u ON u.id=c.user_id ORDER BY CASE c.status WHEN 'new' THEN 0 ELSE 1 END, c.created_at DESC LIMIT 100").all<ContributorApplication>();
  return r.results;
}
export async function decideContributor(operatorId: string, value: unknown) {
  const p = contributorDecisionInput.safeParse(value); if (!p.success) throw new HttpError(400, "Ungültige Entscheidung.");
  const d = p.data, db = database(), stamp = now();
  const r = await db.batch([
    db.prepare("UPDATE contributor_profiles SET status=?,decided_by=?,decided_at=?,version=version+1 WHERE user_id=? AND version=?").bind(d.status, d.status === "new" ? null : operatorId, d.status === "new" ? null : stamp, d.userId, d.version),
    db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'contributor.status_changed',?,? WHERE changes()=1").bind(crypto.randomUUID(), operatorId, d.userId, JSON.stringify({ status: d.status }), stamp),
  ]);
  if (r[0].meta.changes !== 1) throw new HttpError(409, "Die Bewerbung wurde inzwischen geändert. Bitte neu laden.");
  return { ok: true };
}
