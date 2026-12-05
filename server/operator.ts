import { cookies } from "next/headers";
import { operatorAccountIds } from "@/server/operator-ids";
import { accountRoles, reauthenticate } from "@/server/account-profile";
import { database, HttpError } from "@/server/database";
import { currentUser } from "@/server/platform-auth";

/**
 * Betreiber-Zugang. Three locks, all server-side:
 * 1. an active platform_admin role,
 * 2. the account id is listed in the Worker variable OPERATOR_ACCOUNT_IDS (fail-closed: unset = nobody),
 * 3. a step-up: the password was re-entered in this very session within the last 30 minutes.
 * Everyone failing 1 or 2 sees a 404, as if the area did not exist.
 */
export const ELEVATION_MINUTES = 30;
type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
export type OperatorState = { state: "denied" } | { state: "locked"; user: User } | { state: "open"; user: User; elevatedUntil: string };

export async function isOperator(user: { id: string; memberId: string }) {
  if (!operatorAccountIds().includes(user.id)) return false;
  return (await accountRoles(user.memberId)).includes("platform_admin");
}
export async function operatorState(request: Request): Promise<OperatorState> {
  const user = await currentUser(request);
  if (!user || !user.sessionId || !(await isOperator(user))) return { state: "denied" };
  const row = await database().prepare(`SELECT e.expires_at AS expiresAt FROM admin_elevations e
      JOIN auth_sessions s ON s.session_id=e.session_id AND s.user_id=e.user_id AND s.revoked_at IS NULL
      WHERE e.session_id=? AND e.user_id=? AND e.expires_at>?`)
    .bind(user.sessionId, user.id, new Date().toISOString()).first<{ expiresAt: string }>();
  return row ? { state: "open", user, elevatedUntil: row.expiresAt } : { state: "locked", user };
}
/** For every operator API: 404 for non-operators, 403 while locked. */
export async function requireOperator(request: Request) {
  const s = await operatorState(request);
  if (s.state === "denied") throw new HttpError(404, "Nicht gefunden.");
  if (s.state === "locked") throw new HttpError(403, "Bitte den Betreiberbereich mit deinem Passwort entsperren.");
  return s.user;
}
export async function unlockOperator(request: Request, value: unknown) {
  const s = await operatorState(request);
  if (s.state === "denied") throw new HttpError(404, "Nicht gefunden.");
  const password = value && typeof value === "object" && typeof (value as { password?: unknown }).password === "string" ? (value as { password: string }).password : "";
  if (!password || password.length > 200) throw new HttpError(400, "Bitte dein Passwort eingeben.");
  await reauthenticate(s.user.id, password, request); // rate-limited, 401 on a wrong password
  const now = new Date(), until = new Date(now.getTime() + ELEVATION_MINUTES * 60000).toISOString(), db = database();
  await db.batch([
    db.prepare("DELETE FROM admin_elevations WHERE user_id=? AND expires_at<=?").bind(s.user.id, now.toISOString()),
    db.prepare("INSERT INTO admin_elevations(session_id,user_id,created_at,expires_at) VALUES(?,?,?,?) ON CONFLICT(session_id) DO UPDATE SET expires_at=excluded.expires_at,created_at=excluded.created_at").bind(s.user.sessionId, s.user.id, now.toISOString(), until),
    db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) VALUES(?,?,?,'operator.unlocked',?,?)").bind(crypto.randomUUID(), s.user.id, s.user.id, JSON.stringify({ until }), now.toISOString()),
  ]);
  return { ok: true, elevatedUntil: until };
}
export async function lockOperator(request: Request) {
  const s = await operatorState(request);
  if (s.state === "denied") throw new HttpError(404, "Nicht gefunden.");
  await database().prepare("DELETE FROM admin_elevations WHERE session_id=? AND user_id=?").bind(s.user.sessionId, s.user.id).run();
  return { ok: true };
}
/** Same check for server components (the /admin page). */
export async function operatorStateFromContext() {
  const cookieStore = await cookies();
  return operatorState(new Request("http://chroniplay.local/admin", { headers: { Cookie: cookieStore.toString() } }));
}
