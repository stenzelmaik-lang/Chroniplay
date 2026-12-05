import { account, accountRoles } from "@/server/account-profile";
import { requireOperator } from "@/server/operator";
import { database, HttpError } from "@/server/database";
import { gmAccessState, gmDecisionInput, gmRequestInput, membershipInput, type GmRequestStatus } from "@/domain/gm-access";

type RequestRow = { id: string; status: GmRequestStatus; message: string; decisionReason: string | null; decidedAt: string | null; version: number; createdAt: string };
type EntitlementRow = { status: "active" | "revoked"; version: number };
const now = () => new Date().toISOString();
const event = (actorId: string, subjectUserId: string, action: string, metadata: unknown, stamp: string) =>
  database().prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) VALUES(?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), actorId, subjectUserId, action, JSON.stringify(metadata), stamp);

async function entitlement(memberId: string) {
  return database().prepare("SELECT status,version FROM platform_entitlements WHERE member_id=? AND entitlement='campaign_creator'")
    .bind(memberId).first<EntitlementRow>();
}
/** True when the member may create own campaigns. Read by later phases; never implied by a campaign role. */
export async function canCreateCampaigns(memberId: string) {
  return (await entitlement(memberId))?.status === "active";
}

/** The own state for the profile. Needs an account, not a campaign membership. */
export async function myGmAccess(request: Request) {
  const u = await account(request);
  const [right, latest] = await Promise.all([
    entitlement(u.memberId),
    database().prepare(`SELECT id,status,message,decision_reason AS decisionReason,decided_at AS decidedAt,version,created_at AS createdAt
      FROM gm_access_requests WHERE member_id=? ORDER BY created_at DESC LIMIT 1`).bind(u.memberId).first<RequestRow>(),
  ]);
  const entitled = right?.status === "active";
  return { state: gmAccessState(entitled, latest ?? null), request: latest ?? null };
}

export async function changeMyGmRequest(request: Request, value: unknown) {
  const u = await account(request);
  const parsed = gmRequestInput.safeParse(value);
  if (!parsed.success) throw new HttpError(400, "Die Nachricht darf höchstens 1.000 Zeichen lang sein.");
  const d = parsed.data, db = database(), stamp = now();
  if (d.action === "request") {
    if (await canCreateCampaigns(u.memberId)) throw new HttpError(409, "Du hast den SL-Zugang bereits.");
    const id = crypto.randomUUID();
    try {
      await db.batch([
        db.prepare("INSERT INTO gm_access_requests(id,member_id,status,message,created_at,updated_at) VALUES(?,?,'pending',?,?,?)").bind(id, u.memberId, d.message, stamp, stamp),
        event(u.id, u.id, "gm_access.requested", { requestId: id }, stamp),
      ]);
    } catch {
      // The partial unique index allows one open request per member, also under concurrent clicks.
      throw new HttpError(409, "Du hast bereits eine offene Anfrage.");
    }
    return { ok: true, id };
  }
  const r = await db.batch([
    db.prepare("UPDATE gm_access_requests SET status='withdrawn',version=version+1,updated_at=? WHERE id=? AND member_id=? AND status='pending' AND version=?").bind(stamp, d.id, u.memberId, d.version),
    db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'gm_access.withdrawn',?,? WHERE changes()=1").bind(crypto.randomUUID(), u.id, u.id, JSON.stringify({ requestId: d.id }), stamp),
  ]);
  if (r[0].meta.changes !== 1) throw new HttpError(409, "Die Anfrage wurde inzwischen bearbeitet. Bitte neu laden.");
  return { ok: true };
}

/** Operator APIs: platform_admin + listed operator account + unlocked session (server/operator.ts). */
async function admin(request: Request) {
  return requireOperator(request);
}
/** Admin re-check inside each write: a revoked admin cannot finish a decision that was started before. */
const adminStillActive = `EXISTS(SELECT 1 FROM auth_users u JOIN auth_member_links l ON l.auth_user_id=u.id
  JOIN platform_roles p ON p.user_id=l.member_id WHERE u.id=? AND u.status='active' AND u.email_verified_at IS NOT NULL
  AND p.role='platform_admin' AND p.status='active')`;

export type GmAdminRequest = { id: string; memberId: string; status: GmRequestStatus; message: string; decisionReason: string | null; decidedAt: string | null; version: number; createdAt: string; displayName: string; accountStatus: string };
export type GmAdminEntitlement = { memberId: string; accountId: string; status: "active" | "revoked"; version: number; createdAt: string; updatedAt: string; displayName: string };
export async function gmAccessOverview(request: Request) {
  return gmAccessData((await admin(request)).memberId);
}
/** Admin data without email addresses or credential material. */
export async function gmAccessData(memberId: string) {
  if (!(await accountRoles(memberId)).includes("platform_admin")) throw new HttpError(403, "Nur für die Plattformadministration.");
  const db = database();
  const [requests, entitled] = await Promise.all([
    db.prepare(`SELECT r.id,r.member_id AS memberId,r.status,r.message,r.decision_reason AS decisionReason,r.decided_at AS decidedAt,r.version,r.created_at AS createdAt,
        u.display_name AS displayName,u.status AS accountStatus
      FROM gm_access_requests r JOIN auth_member_links l ON l.member_id=r.member_id JOIN auth_users u ON u.id=l.auth_user_id
      ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at DESC LIMIT 200`).all<GmAdminRequest>(),
    db.prepare(`SELECT e.member_id AS memberId,l.auth_user_id AS accountId,e.status,e.version,e.created_at AS createdAt,e.updated_at AS updatedAt,u.display_name AS displayName
      FROM platform_entitlements e JOIN auth_member_links l ON l.member_id=e.member_id JOIN auth_users u ON u.id=l.auth_user_id
      WHERE e.entitlement='campaign_creator' ORDER BY e.status, lower(u.display_name) LIMIT 500`).all<GmAdminEntitlement>(),
  ]);
  const counts = await db.prepare(`SELECT
      (SELECT count(*) FROM auth_users) AS accounts,
      (SELECT count(*) FROM auth_users WHERE status='blocked') AS blocked,
      (SELECT count(*) FROM campaigns WHERE id<>'plattform') AS campaigns`).first<{ accounts: number; blocked: number; campaigns: number }>();
  return { requests: requests.results, entitlements: entitled.results, counts: counts ?? { accounts: 0, blocked: 0, campaigns: 0 } };
}

export async function decideGmAccess(request: Request, value: unknown) {
  const u = await admin(request);
  const parsed = gmDecisionInput.safeParse(value);
  if (!parsed.success) throw new HttpError(400, "Bitte die Entscheidung prüfen. Eine Ablehnung oder ein Widerruf braucht eine Begründung.");
  const d = parsed.data, db = database(), stamp = now();
  if (d.action === "revoke") {
    const subject = await db.prepare("SELECT auth_user_id AS id FROM auth_member_links WHERE member_id=?").bind(d.memberId).first<{ id: string }>();
    if (!subject) throw new HttpError(404, "Konto nicht gefunden.");
    const r = await db.batch([
      db.prepare(`UPDATE platform_entitlements SET status='revoked',reason=?,granted_by=?,version=version+1,updated_at=?
        WHERE member_id=? AND entitlement='campaign_creator' AND status='active' AND version=? AND ${adminStillActive}`).bind(d.reason, u.id, stamp, d.memberId, d.version, u.id),
      db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'gm_access.revoked',?,? WHERE changes()=1").bind(crypto.randomUUID(), u.id, subject.id, JSON.stringify({ memberId: d.memberId, reason: d.reason }), stamp),
    ]);
    if (r[0].meta.changes !== 1) throw new HttpError(409, "Der SL-Zugang wurde inzwischen geändert. Bitte neu laden.");
    return { ok: true };
  }
  const target = await db.prepare(`SELECT r.member_id AS memberId,l.auth_user_id AS userId FROM gm_access_requests r
    JOIN auth_member_links l ON l.member_id=r.member_id WHERE r.id=?`).bind(d.id).first<{ memberId: string; userId: string }>();
  if (!target) throw new HttpError(404, "Anfrage nicht gefunden.");
  const status = d.action === "approve" ? "approved" : "rejected";
  const claim = db.prepare(`UPDATE gm_access_requests SET status=?,decision_reason=?,decided_by=?,decided_at=?,version=version+1,updated_at=?
    WHERE id=? AND status='pending' AND version=? AND ${adminStillActive}`).bind(status, d.reason || null, u.id, stamp, stamp, d.id, d.version, u.id);
  const decided = "EXISTS(SELECT 1 FROM gm_access_requests WHERE id=? AND status=? AND decided_at=? AND decided_by=?)";
  const statements = [claim];
  if (d.action === "approve") statements.push(db.prepare(`INSERT INTO platform_entitlements(member_id,entitlement,status,granted_by,request_id,reason,created_at,updated_at)
      SELECT ?,'campaign_creator','active',?,?,?,?,? WHERE ${decided}
      ON CONFLICT(member_id,entitlement) DO UPDATE SET status='active',granted_by=excluded.granted_by,request_id=excluded.request_id,
        reason=excluded.reason,version=platform_entitlements.version+1,updated_at=excluded.updated_at`)
    .bind(target.memberId, u.id, d.id, d.reason, stamp, stamp, d.id, status, stamp, u.id));
  statements.push(db.prepare(`INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,?,?,? WHERE ${decided}`)
    .bind(crypto.randomUUID(), u.id, target.userId, "gm_access." + status, JSON.stringify({ requestId: d.id, reason: d.reason }), stamp, d.id, status, stamp, u.id));
  const r = await db.batch(statements);
  if (r[0].meta.changes !== 1) throw new HttpError(409, "Die Anfrage wurde inzwischen bearbeitet. Bitte neu laden.");
  return { ok: true };
}

/** Campaigns for the operator: name, kind of membership counts. No content of any campaign. */
export async function adminCampaigns(memberId: string) {
  if (!(await accountRoles(memberId)).includes("platform_admin")) throw new HttpError(403, "Nur für die Plattformadministration.");
  const rows = await database().prepare(`SELECT c.id,c.name,c.created_at AS createdAt,
      (SELECT count(*) FROM campaign_memberships cm WHERE cm.campaign_id=c.id AND cm.status='active' AND cm.role='player') AS players,
      (SELECT count(*) FROM campaign_memberships cm WHERE cm.campaign_id=c.id AND cm.status='active' AND cm.role IN ('campaign_owner','campaign_gm')) AS leaders,
      (SELECT count(*) FROM campaign_memberships cm WHERE cm.campaign_id=c.id AND cm.status<>'active') AS inactive
    FROM campaigns c WHERE c.id<>'plattform' ORDER BY lower(c.name)`).all<{ id: string; name: string; createdAt: string; players: number; leaders: number; inactive: number }>();
  return rows.results;
}

/**
 * The operator assigns an existing account to a campaign, or pauses/restores a membership. Role changes between
 * Spieler and SL stay in changeCampaignRole. Owners and editors are never created or changed here.
 */
export async function manageCampaignMembership(request: Request, value: unknown) {
  const u = await admin(request);
  const parsed = membershipInput.safeParse(value);
  if (!parsed.success) throw new HttpError(400, "Bitte Konto, Kampagne, Rolle und Begründung prüfen.");
  const d = parsed.data, db = database(), stamp = now();
  const target = await db.prepare(`SELECT l.member_id AS memberId,u.status FROM auth_users u JOIN auth_member_links l ON l.auth_user_id=u.id WHERE u.id=?`)
    .bind(d.accountId).first<{ memberId: string; status: string }>();
  if (!target) throw new HttpError(404, "Konto nicht gefunden.");
  if (!(await db.prepare("SELECT id FROM campaigns WHERE id=? AND id<>'plattform'").bind(d.campaignId).first())) throw new HttpError(404, "Kampagne nicht gefunden.");
  if (d.accountId === u.id) throw new HttpError(400, "Die eigenen Kampagnenrechte bleiben hier geschützt.");
  if (d.action === "assign") {
    if (target.status !== "active") throw new HttpError(409, "Gesperrte Konten können keiner Kampagne zugeordnet werden.");
    const r = await db.batch([
      db.prepare(`INSERT INTO campaign_memberships(campaign_id,user_id,role,status,source,granted_by,created_at,updated_at)
        SELECT ?,?,?,'active','manual',?,?,? WHERE ${adminStillActive} AND NOT EXISTS(SELECT 1 FROM campaign_memberships WHERE campaign_id=? AND user_id=?)`)
        .bind(d.campaignId, target.memberId, d.role, u.id, stamp, stamp, u.id, d.campaignId, target.memberId),
      db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'campaign_membership.assigned',?,? WHERE changes()=1")
        .bind(crypto.randomUUID(), u.id, d.accountId, JSON.stringify({ campaignId: d.campaignId, memberId: target.memberId, role: d.role, reason: d.reason }), stamp),
    ]);
    if (r[0].meta.changes !== 1) throw new HttpError(409, "Das Konto ist dieser Kampagne bereits zugeordnet.");
    return { ok: true };
  }
  const r = await db.batch([
    db.prepare(`UPDATE campaign_memberships SET status=?,version=version+1,updated_at=?
      WHERE campaign_id=? AND user_id=? AND version=? AND role IN ('player','campaign_gm') AND status IN ('active','blocked') AND status<>? AND ${adminStillActive}`)
      .bind(d.status, stamp, d.campaignId, target.memberId, d.version, d.status, u.id),
    db.prepare("INSERT INTO auth_security_events(id,actor_id,subject_user_id,action,metadata,created_at) SELECT ?,?,?,'campaign_membership.status_changed',?,? WHERE changes()=1")
      .bind(crypto.randomUUID(), u.id, d.accountId, JSON.stringify({ campaignId: d.campaignId, memberId: target.memberId, status: d.status, reason: d.reason }), stamp),
  ]);
  if (r[0].meta.changes !== 1) throw new HttpError(409, "Die Mitgliedschaft wurde inzwischen geändert oder ist hier nicht änderbar. Bitte neu laden.");
  return { ok: true };
}
