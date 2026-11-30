import type { Actor } from '@/domain/types';
import { welcomeDocumentSchema, welcomeId, type WelcomeCommand, type WelcomeDocument, type WelcomeView } from '@/domain/table-welcome';
import { HttpError } from '@/server/database';
import { gmOnly } from '@/server/access';
import { parseObject, type EntityRow } from '@/server/entities';

/** Szene 00 · Begrüßung (30.11.2026): one SL NOTE entity per evening (documentKind table_welcome, id welcome-<sessionId>).
 * Writes are compare-and-set on the version with an audit event in the same batch. The table reads it by its fixed id. */
const predicate = "type='NOTE' AND canon_status='GM_SECRET' AND visibility='sl' AND legacy_record_id IS NULL AND json_extract(content,'$.documentKind')='table_welcome'";
const conflict = 'Die Begrüßung wurde inzwischen anderswo geändert. Lade den Spielabend neu.';

/** Stored welcome of an evening without role check – only for the live table, which checks the room itself. */
export async function storedWelcome(db: D1Database, campaignId: string, sessionId: string): Promise<{ version: number; document: WelcomeDocument } | null> {
  const row = await db.prepare(`SELECT version,content FROM entities WHERE campaign_id=? AND id=? AND ${predicate}`).bind(campaignId, welcomeId(sessionId)).first<Pick<EntityRow, 'version' | 'content'>>();
  if (!row) return null;
  const parsed = welcomeDocumentSchema.safeParse(parseObject(row.content).document);
  return parsed.success ? { version: row.version, document: parsed.data } : null;
}

export async function readWelcome(db: D1Database, a: Actor, sessionId: string): Promise<WelcomeView> {
  gmOnly(a);
  const stored = await storedWelcome(db, a.campaignId, sessionId);
  return { sessionId, version: stored?.version || 0, document: stored?.document || { title: '', text: '', imageFileId: '' } };
}

async function validate(db: D1Database, a: Actor, command: WelcomeCommand, before: WelcomeDocument | null) {
  const evening = await db.prepare("SELECT id FROM records WHERE campaign_id=? AND id=? AND kind='sitzungen'").bind(a.campaignId, command.sessionId).first<{ id: string }>();
  if (!evening) throw new HttpError(404, 'Spielabend nicht verfügbar.');
  const image = command.document.imageFileId;
  if (image && image !== before?.imageFileId) {
    const file = await db.prepare('SELECT mime FROM files WHERE campaign_id=? AND id=?').bind(a.campaignId, image).first<{ mime: string }>();
    if (!file) throw new HttpError(404, 'Das Bild ist nicht verfügbar.');
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.mime)) throw new HttpError(400, 'Für die Begrüßung eignet sich nur ein Bild (JPEG, PNG, WebP oder GIF).');
  }
}

export async function saveWelcome(db: D1Database, a: Actor, command: WelcomeCommand): Promise<WelcomeView> {
  gmOnly(a);
  const before = await storedWelcome(db, a.campaignId, command.sessionId);
  if ((before?.version || 0) !== command.version) throw new HttpError(409, conflict);
  await validate(db, a, command, before?.document || null);
  const id = welcomeId(command.sessionId), now = new Date().toISOString(), version = (before?.version || 0) + 1;
  const content = JSON.stringify({ documentKind: 'table_welcome', canonStatus: 'GM_SECRET', sessionId: command.sessionId, document: command.document });
  const mutation = before
    ? db.prepare(`UPDATE entities SET content=?,version=version+1,updated_at=? WHERE campaign_id=? AND id=? AND version=? AND ${predicate}`).bind(content, now, a.campaignId, id, before.version)
    : db.prepare(`INSERT OR IGNORE INTO entities(id,campaign_id,type,canon_status,owner_id,visibility,title,content,gm_body,version,created_at,updated_at) VALUES(?,?,'NOTE','GM_SECRET',?,'sl','Begrüßung',?,'',1,?,?)`).bind(id, a.campaignId, a.id, content, now, now);
  const event = db.prepare("INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,?,?,'command.welcome.saved',?,? WHERE changes()=1")
    .bind(crypto.randomUUID(), a.campaignId, id, a.id, JSON.stringify({ version, sessionId: command.sessionId, document: command.document }), now);
  const [result] = await db.batch([mutation, event]);
  if (result.meta.changes !== 1) throw new HttpError(409, conflict);
  return { sessionId: command.sessionId, version, document: command.document };
}
