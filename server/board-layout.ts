import type { Actor } from '@/domain/types';
import { layoutId, layoutNodesSchema, type BoardLayout, type LayoutCommand } from '@/domain/board-layout';
import { HttpError } from '@/server/database';
import { gmOnly } from '@/server/access';
import { parseObject, type EntityRow } from '@/server/entities';
import { readStory } from '@/server/command-workspace';
import { preparedSession } from '@/server/story-preparation';

/** Netzplan (30.11.2026): one SL-only NOTE entity per book or evening (documentKind board_layout) holding node positions
 * of the plot network. Every write is a compare-and-set on its version with an audit event in the same batch. */
const predicate = "type='NOTE' AND canon_status='GM_SECRET' AND visibility='sl' AND legacy_record_id IS NULL AND json_extract(content,'$.documentKind')='board_layout'";
const conflict = 'Der Netzplan wurde inzwischen anderswo geändert. Lade die Ansicht neu.';

export async function readLayout(db: D1Database, a: Actor, scope: string): Promise<BoardLayout> {
  gmOnly(a);
  const row = await db.prepare(`SELECT * FROM entities WHERE campaign_id=? AND id=? AND ${predicate}`).bind(a.campaignId, layoutId(scope)).first<EntityRow>();
  if (!row) return { scope, version: 0, nodes: {} };
  const parsed = layoutNodesSchema.safeParse((parseObject(row.content).nodes));
  // An unreadable plan never breaks the network: it falls back to the automatic layout and is replaced on the next save.
  return { scope, version: row.version, nodes: parsed.success ? parsed.data : {} };
}

/** A plan belongs to an existing book (plot dossier) or an existing evening of this campaign. */
async function validateScope(db: D1Database, a: Actor, scope: string) {
  const story = await readStory(db, a, scope).catch(error => { if (error instanceof HttpError && error.status === 404) return null; throw error; });
  if (story) return;
  await preparedSession(db, a, scope).catch(error => { if (error instanceof HttpError && error.status === 404) throw new HttpError(404, 'Buch oder Spielabend für diesen Netzplan nicht verfügbar.'); throw error; });
}

export async function saveLayout(db: D1Database, a: Actor, command: LayoutCommand): Promise<BoardLayout> {
  gmOnly(a);
  const before = await readLayout(db, a, command.scope);
  if (before.version !== command.version) throw new HttpError(409, conflict);
  if (before.version === 0) await validateScope(db, a, command.scope);
  const id = layoutId(command.scope), now = new Date().toISOString(), version = before.version + 1;
  const content = JSON.stringify({ documentKind: 'board_layout', canonStatus: 'GM_SECRET', scope: command.scope, nodes: command.nodes });
  const mutation = before.version === 0
    ? db.prepare(`INSERT OR IGNORE INTO entities(id,campaign_id,type,canon_status,owner_id,visibility,title,content,gm_body,version,created_at,updated_at) VALUES(?,?,'NOTE','GM_SECRET',?,'sl','Netzplan',?,'',1,?,?)`).bind(id, a.campaignId, a.id, content, now, now)
    : db.prepare(`UPDATE entities SET content=?,version=version+1,updated_at=? WHERE campaign_id=? AND id=? AND version=? AND ${predicate}`).bind(content, now, a.campaignId, id, before.version);
  const event = db.prepare("INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,?,?,'command.layout.saved',?,? WHERE changes()=1")
    .bind(crypto.randomUUID(), a.campaignId, id, a.id, JSON.stringify({ version, scope: command.scope, nodes: Object.keys(command.nodes).length }), now);
  const [result] = await db.batch([mutation, event]);
  if (result.meta.changes !== 1) throw new HttpError(409, conflict);
  return { scope: command.scope, version, nodes: command.nodes };
}
