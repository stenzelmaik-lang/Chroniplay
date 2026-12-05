import { env } from "cloudflare:workers";
import { account, reauthenticate } from "@/server/account-profile";
import { database, HttpError } from "@/server/database";
import { createSession, normalizeEmail, rateAllowed, rateKey, recordFailure, sessionCookie } from "@/server/platform-auth";
import { publicOrigin } from "@/server/mailer";
import { accountFeatures } from "@/server/registration";
import { PLATFORM_HOME_CAMPAIGN } from "@/domain/registration";
import { googleClaimsValid, type GoogleClaims } from "@/domain/google-auth";

// Google sign-in (OpenID Connect, authorization code + PKCE). Client ID and secret live only in
// Worker secrets. Google never grants SL or operator rights and never links an existing account
// automatically: linking needs a signed-in session plus the current password.
type GoogleEnv = { GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string; GOOGLE_OAUTH_TEST_BASE?: string; AUTH_ACCESS_ENVIRONMENT?: string };
const vars = () => env as unknown as GoogleEnv;
const COOKIE = "chroniplay_oauth";
const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const random = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const hex = (b: Uint8Array) => [...b].map(x => x.toString(16).padStart(2, "0")).join("");
const now = () => new Date().toISOString();

export function googleAvailable() { const v = vars(); return Boolean(v.GOOGLE_CLIENT_ID && v.GOOGLE_CLIENT_SECRET); }
// A fake Google is allowed only in the isolated local test environment.
function endpoints() {
  const v = vars(), test = v.AUTH_ACCESS_ENVIRONMENT === "local-test" && v.GOOGLE_OAUTH_TEST_BASE && /^http:\/\/127\.0\.0\.1:\d+$/.test(v.GOOGLE_OAUTH_TEST_BASE) ? v.GOOGLE_OAUTH_TEST_BASE : null;
  return { authorize: test ? `${test}/o/oauth2/v2/auth` : "https://accounts.google.com/o/oauth2/v2/auth", token: test ? `${test}/token` : "https://oauth2.googleapis.com/token", issuers: test ? [test] : ["https://accounts.google.com", "accounts.google.com"] };
}
const redirectUri = (req: Request) => `${publicOrigin(req)}/api/auth/google/callback`;
function readCookie(req: Request) { return req.headers.get("Cookie")?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1] ?? null; }
function flowCookie(req: Request, value: string, clear = false) {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${clear ? "" : value}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : 600}${secure}`;
}
const redirect = (location: string, cookies: string[] = []) => { const h = new Headers({ Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }); for (const c of cookies) h.append("Set-Cookie", c); return new Response(null, { status: 302, headers: h }); };

type Flow = { state: string; verifier: string; nonce: string; mode: "login" | "link"; userId: string | null };
async function beginFlow(req: Request, mode: Flow["mode"], userId: string | null) {
  const flow: Flow = { state: random(), verifier: random(48), nonce: random(), mode, userId };
  const challenge = b64url(await sha256(flow.verifier));
  const url = new URL(endpoints().authorize);
  url.search = new URLSearchParams({ client_id: vars().GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(req), response_type: "code", scope: "openid email profile", state: flow.state, nonce: flow.nonce, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" }).toString();
  return { url: url.toString(), cookie: flowCookie(req, b64url(enc.encode(JSON.stringify(flow)))) };
}

export async function startGoogleLogin(req: Request) {
  if (!googleAvailable()) return redirect("/anmelden?google=unavailable");
  const { url, cookie } = await beginFlow(req, "login", null);
  return redirect(url, [cookie]);
}
export async function startGoogleLink(req: Request, value: unknown) {
  if (!googleAvailable()) throw new HttpError(404, "Die Google-Anmeldung ist noch nicht eingerichtet.");
  const u = await account(req), password = (value as { password?: unknown })?.password;
  if (typeof password !== "string" || password.length > 200) throw new HttpError(400, "Bitte das aktuelle Passwort eingeben.");
  await reauthenticate(u.id, password, req);
  if (await database().prepare("SELECT id FROM auth_identities WHERE user_id=? AND provider='google'").bind(u.id).first()) throw new HttpError(409, "Dein Konto ist schon mit Google verbunden.");
  const { url, cookie } = await beginFlow(req, "link", u.id);
  return new Response(JSON.stringify({ url }), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", "Set-Cookie": cookie } });
}
export async function googleLinkState(req: Request) {
  const u = await account(req), db = database();
  const [identity, pw] = await Promise.all([
    db.prepare("SELECT provider_email FROM auth_identities WHERE user_id=? AND provider='google'").bind(u.id).first<{ provider_email: string | null }>(),
    db.prepare("SELECT password_hash IS NOT NULL AS has FROM auth_users WHERE id=?").bind(u.id).first<{ has: number }>(),
  ]);
  return { available: googleAvailable(), linked: Boolean(identity), googleEmail: identity?.provider_email ?? null, hasPassword: Boolean(pw?.has) };
}
export async function unlinkGoogle(req: Request, value: unknown) {
  const u = await account(req), password = (value as { password?: unknown })?.password;
  if (typeof password !== "string" || password.length > 200) throw new HttpError(400, "Bitte das aktuelle Passwort eingeben.");
  await reauthenticate(u.id, password, req); // also proves a password exists, so the account stays reachable
  const db = database(), stamp = now();
  const r = await db.batch([
    db.prepare("DELETE FROM auth_identities WHERE user_id=? AND provider='google'").bind(u.id),
    db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'google.unlinked','{}',? WHERE changes()=1").bind(crypto.randomUUID(), u.id, u.id, stamp),
  ]);
  if (r[0].meta.changes !== 1) throw new HttpError(404, "Dein Konto ist nicht mit Google verbunden.");
  return { ok: true };
}

function decodeIdToken(token: string): GoogleClaims | null {
  const part = token.split(".")[1]; if (!part) return null;
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0)))) as GoogleClaims; } catch { return null; }
}

export async function googleCallback(req: Request) {
  const clear = flowCookie(req, "", true), fail = (reason: string) => redirect(`/anmelden?google=${reason}`, [clear]);
  if (!googleAvailable()) return fail("unavailable");
  const key = await rateKey("google-callback", req);
  if (!await rateAllowed(key)) return fail("busy");
  const url = new URL(req.url), raw = readCookie(req);
  let flow: Flow | null = null;
  try { flow = raw ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0)))) as Flow : null; } catch { flow = null; }
  const state = url.searchParams.get("state"), code = url.searchParams.get("code");
  if (url.searchParams.get("error")) return fail("cancelled");
  // Constant-time-ish comparison of hashes; the state binds the callback to this browser.
  if (!flow || !state || !code || code.length > 2048 || hex(await sha256(state)) !== hex(await sha256(flow.state))) { await recordFailure(key); return fail("invalid"); }
  const v = vars(), ep = endpoints();
  let idToken: string | undefined;
  try {
    const res = await fetch(ep.token, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: v.GOOGLE_CLIENT_ID!, client_secret: v.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(req), grant_type: "authorization_code", code_verifier: flow.verifier }), signal: AbortSignal.timeout(8000) });
    if (res.ok) idToken = ((await res.json()) as { id_token?: string }).id_token;
  } catch { idToken = undefined; }
  // The ID token comes straight from Google's token endpoint over TLS (OIDC Core 3.1.3.7), so
  // the claims are checked here; the signature check is not required on this back channel.
  const claims = idToken ? decodeIdToken(idToken) : null;
  if (!claims || !googleClaimsValid(claims, { clientId: v.GOOGLE_CLIENT_ID!, issuers: ep.issuers, nonce: flow.nonce, nowSeconds: Math.floor(Date.now() / 1000) })) { await recordFailure(key); return fail("invalid"); }
  const db = database(), stamp = now(), email = normalizeEmail(claims.email!), sub = claims.sub;
  const linked = await db.prepare("SELECT u.id,u.status,u.email_verified_at FROM auth_identities i JOIN auth_users u ON u.id=i.user_id JOIN auth_member_links l ON l.auth_user_id=u.id WHERE i.provider='google' AND i.provider_subject=?").bind(sub).first<{ id: string; status: string; email_verified_at: string | null }>();

  if (flow.mode === "link") {
    const u = await account(req).catch(() => null);
    if (!u || u.id !== flow.userId) return fail("invalid");
    if (linked) return redirect(linked.id === u.id ? "/profil?google=linked" : "/profil?google=taken", [clear]);
    try {
      await db.batch([
        db.prepare("INSERT INTO auth_identities(id,user_id,provider,provider_subject,provider_email,created_at,updated_at) SELECT ?,?,'google',?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM auth_identities WHERE user_id=? AND provider='google')").bind(crypto.randomUUID(), u.id, sub, email, stamp, stamp, u.id),
        db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'google.linked','{}',? WHERE changes()=1").bind(crypto.randomUUID(), u.id, u.id, stamp),
      ]);
    } catch { return redirect("/profil?google=taken", [clear]); }
    return redirect("/profil?google=linked", [clear]);
  }

  if (linked) {
    if (linked.status !== "active" || !linked.email_verified_at) return fail("blocked");
    const s = await createSession(linked.id);
    await db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) VALUES(?,?,?,'google.login','{}',?)").bind(crypto.randomUUID(), linked.id, linked.id, stamp).run();
    return redirect("/spielbereich", [clear, sessionCookie(s.token, req)]);
  }
  // Never attach Google to an existing account by e-mail; the owner links it in the profile.
  if (await db.prepare("SELECT id FROM auth_users WHERE email_normalized=?").bind(email).first()) return fail("exists");
  if (!accountFeatures().registration) return fail("closed");
  const userId = crypto.randomUUID(), memberId = crypto.randomUUID(), name = (claims.name ?? claims.given_name ?? email.split("@")[0]).trim().slice(0, 80) || "Spieler";
  try {
    const r = await db.batch([
      db.prepare("INSERT INTO auth_users(id,email,email_normalized,display_name,password_hash,email_verified_at,status,created_at,updated_at) SELECT ?,?,?,?,NULL,?,'active',?,? WHERE NOT EXISTS(SELECT 1 FROM auth_users WHERE email_normalized=?) AND NOT EXISTS(SELECT 1 FROM auth_identities WHERE provider='google' AND provider_subject=?)").bind(userId, email, email, name, stamp, stamp, stamp, email, sub),
      db.prepare("INSERT INTO auth_identities(id,user_id,provider,provider_subject,provider_email,created_at,updated_at) SELECT ?,?,'google',?,?,?,? WHERE EXISTS(SELECT 1 FROM auth_users WHERE id=?)").bind(crypto.randomUUID(), userId, sub, email, stamp, stamp, userId),
      db.prepare("INSERT INTO campaigns(id,name,created_at) SELECT ?,'ChroniPlay Plattform',? WHERE EXISTS(SELECT 1 FROM auth_users WHERE id=?) AND NOT EXISTS(SELECT 1 FROM campaigns WHERE id=?)").bind(PLATFORM_HOME_CAMPAIGN, stamp, userId, PLATFORM_HOME_CAMPAIGN),
      db.prepare("INSERT INTO members(id,campaign_id,email,name,status,created_at) SELECT ?,?,?,?,'active',? WHERE EXISTS(SELECT 1 FROM auth_users WHERE id=?)").bind(memberId, PLATFORM_HOME_CAMPAIGN, email, name, stamp, userId),
      db.prepare("INSERT INTO auth_member_links(auth_user_id,member_id,approved_by,approval_reference,linked_at) SELECT ?,?,'google-registration',?,? WHERE EXISTS(SELECT 1 FROM auth_users WHERE id=?)").bind(userId, memberId, "GOOGLE:" + hex(await sha256(sub)).slice(0, 16), stamp, userId),
      db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'google.registered','{}',? WHERE EXISTS(SELECT 1 FROM auth_users WHERE id=?)").bind(crypto.randomUUID(), userId, userId, stamp, userId),
    ]);
    if (r[0].meta.changes !== 1) return fail("exists");
  } catch { return fail("invalid"); }
  const s = await createSession(userId);
  return redirect("/spielbereich", [clear, sessionCookie(s.token, req)]);
}
