import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type { Actor } from '@/domain/types';
import { applyVitals } from '@/domain/character-vitals';
import { catalogDraftInventory } from '@/domain/item-catalog';
import { dialogue, options, readSheet, startRun, step, KNOCKOUT_LEVELS, type Action, type QuestNode, type RunState } from '@/domain/quest-engine';
import { nextWeekStart, questWeek, weeklyQuests } from '@/domain/quest-board';
import { questById } from '@/domain/quests/index';
import { questLook } from '@/domain/quests/presentation';
import { characterRecord, inventoryInputSchema, itemBody, selectCharacter } from './inventory';
import { findCatalogItem } from './item-catalog';
import { favorNpcChoices, proposeFavor } from './favors-ledger';

/** Fehler des Auftragsbretts mit HTTP-Status (die Route übersetzt ihn). */
export class QuestError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

type RunRow = { id: string; campaign_id: string; character_id: string; owner_id: string; week: string; quest_id: string; state: string; status: RunState['status']; step_id: string; version: number; updated_at: string };
const personal = (a: Actor): Actor => ({ ...a, gm: false, role: 'player' });
const MAX = 9_000_000_000_000;
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4_294_967_296;
const parse = (text: string) => { try { const v = JSON.parse(text); return v && typeof v === 'object' ? v as Record<string, unknown> : {}; } catch { return {}; } };

/** Was der Spieler von einem Knoten sieht: Text als Dialogzeilen, Gegner, Optionen ohne Schwierigkeit. */
function nodeView(node: QuestNode, state: RunState) {
  const base = { kind: node.kind, title: node.title, lines: dialogue(node.text) };
  if (node.kind === 'fight') return { ...base, foe: { name: node.foe.name, figure: node.foe.figure, count: node.foe.count ?? 1, health: state.fight?.foeHealth ?? 0, max: state.fight?.foeMax ?? 0, round: state.fight?.round ?? 0, rounds: node.rounds ?? null } };
  if (node.kind === 'end') return { ...base, outcome: node.outcome };
  return base;
}

function runView(row: RunRow, body: Record<string, unknown>) {
  const quest = questById(row.quest_id);
  if (!quest) throw new QuestError(410, 'Diesen Auftrag gibt es nicht mehr.');
  const state = JSON.parse(row.state) as RunState, sheet = readSheet(body), node = quest.nodes[state.node];
  const taken = state.damageTaken.reduce((n, d) => n + d.levels, 0);
  const items = (state.reward?.items ?? []).map(id => findCatalogItem(id)?.name ?? 'Gegenstand');
  return {
    id: row.id, questId: quest.id, title: quest.title, kind: quest.kind, place: quest.place, image: quest.image ?? null, look: questLook(quest), status: state.status, revision: row.version,
    node: node ? nodeView(node, state) : null,
    options: options(quest, state, sheet).map(o => ({ index: o.index, label: o.label, enabled: o.enabled, bloodCost: o.cost?.blood ?? 0, dice: o.dice })),
    log: state.log.slice(-40), logTotal: state.log.length, jokerUsed: state.jokerUsed, canJoker: !state.jokerUsed && !!node && (node.kind === 'check' || node.kind === 'fight') && state.status === 'active',
    vitals: { willpower: sheet.willpower, blood: sheet.blood, damage: sheet.damage, knockout: KNOCKOUT_LEVELS }, damageThisRun: taken,
    reward: state.status === 'active' ? null : { euroMinor: state.reward?.euroMinor ?? 0, items },
  };
}

async function ownCharacter(db: D1Database, a: Actor, characterId: string) {
  const row = await characterRecord(db, personal(a), characterId);
  if (row.owner_id !== a.id) throw new QuestError(403, 'Das ist nicht deine Figur.');
  return row;
}

/** Brett der Woche: drei gezogene Aufträge der gewählten Figur, ihr Stand und ein laufender Auftrag. */
export async function questBoard(db: D1Database, a: Actor, characterId: string | null, nowMs = Date.now()) {
  const { characters, selected } = await selectCharacter(db, personal(a), characterId);
  const week = questWeek(nowMs), base = { characters, selectedCharacter: selected, week, nextWeek: nextWeekStart(nowMs) };
  if (!selected) return { ...base, quests: [], active: null, npcs: [] };
  const row = await ownCharacter(db, a, selected.id), body = parse(row.body);
  const runs = (await db.prepare('SELECT * FROM quest_runs WHERE campaign_id=? AND character_id=? AND week=?').bind(a.campaignId, selected.id, week).all<RunRow>()).results;
  const byQuest = new Map(runs.map(r => [r.quest_id, r]));
  const quests = weeklyQuests(selected.id, week).map(q => {
    const r = byQuest.get(q.id), s = r ? JSON.parse(r.state) as RunState : null;
    return { id: q.id, title: q.title, kind: q.kind, place: q.place, teaser: q.teaser, image: q.image ?? null, look: questLook(q),
      run: r && s ? { id: r.id, status: s.status, euroMinor: s.reward?.euroMinor ?? 0, items: (s.reward?.items ?? []).map(id => findCatalogItem(id)?.name ?? 'Gegenstand') } : null };
  });
  const activeRow = runs.find(r => r.status === 'active');
  const npcs = await favorNpcChoices(db, { actor: a, sl: false });
  return { ...base, quests, active: activeRow ? runView(activeRow, body) : null, npcs };
}

/** Auftrag beginnen. Nur Aufträge dieser Woche, jeder genau einmal, nie zwei gleichzeitig. */
export async function questStart(db: D1Database, a: Actor, input: { characterId: string; questId: string }, nowMs = Date.now()) {
  const row = await ownCharacter(db, a, input.characterId), week = questWeek(nowMs);
  const quest = weeklyQuests(input.characterId, week).find(q => q.id === input.questId);
  if (!quest) throw new QuestError(404, 'Dieser Auftrag liegt diese Woche nicht auf deinem Brett.');
  const body = parse(row.body);
  if (readSheet(body).damage >= KNOCKOUT_LEVELS) throw new QuestError(409, 'Deine Figur ist zu schwer verletzt. Erst heilen, dann wieder raus in die Nacht.');
  const now = new Date(nowMs).toISOString(), id = 'quest.' + crypto.randomUUID();
  await db.prepare(`INSERT INTO quest_runs(id,campaign_id,character_id,owner_id,week,quest_id,state,status,step_id,version,created_at,updated_at)
    SELECT ?,?,?,?,?,?,?,'active',?,1,?,? WHERE NOT EXISTS(SELECT 1 FROM quest_runs WHERE campaign_id=? AND character_id=? AND status='active')
    ON CONFLICT(campaign_id,character_id,week,quest_id) DO NOTHING`)
    .bind(id, a.campaignId, input.characterId, a.id, week, quest.id, JSON.stringify(startRun(quest)), crypto.randomUUID(), now, now, a.campaignId, input.characterId).run();
  const run = await db.prepare('SELECT * FROM quest_runs WHERE campaign_id=? AND character_id=? AND week=? AND quest_id=?').bind(a.campaignId, input.characterId, week, quest.id).first<RunRow>();
  if (!run) throw new QuestError(409, 'Du hast schon einen Auftrag angefangen. Bring ihn erst zu Ende oder flieh.');
  return runView(run, body);
}

export type ActInput = { runId: string; expectedRevision: number; action: { type: 'choose'; index: number; willpower?: boolean } | { type: 'flee' } | { type: 'joker'; npcId: string } };

/** Ein Schritt im Auftrag. Würfel fallen auf dem Server; Bogen, Konto, Inventar und Spielstand werden gemeinsam gebucht. */
export async function questAct(db: D1Database, a: Actor, input: ActInput, nowMs = Date.now()) {
  const run = await db.prepare('SELECT * FROM quest_runs WHERE id=? AND campaign_id=?').bind(input.runId, a.campaignId).first<RunRow>();
  if (!run || run.owner_id !== a.id) throw new QuestError(404, 'Auftrag nicht gefunden.');
  if (run.status !== 'active') throw new QuestError(409, 'Dieser Auftrag ist schon abgeschlossen.');
  if (run.version !== input.expectedRevision) throw new QuestError(409, 'Der Auftrag ist schon weiter. Lade die Ansicht neu.');
  const quest = questById(run.quest_id);
  if (!quest) throw new QuestError(410, 'Diesen Auftrag gibt es nicht mehr.');
  const row = await ownCharacter(db, a, run.character_id), body = parse(row.body), sheet = readSheet(body);
  const prev = JSON.parse(run.state) as RunState, node = quest.nodes[prev.node];

  let action: Action, npc: { id: string; title: string } | undefined;
  if (input.action.type === 'joker') {
    const wanted = input.action.npcId;
    npc = (await favorNpcChoices(db, { actor: a, sl: false })).find(n => n.id === wanted);
    if (!npc) throw new QuestError(404, 'Diese Person kannst du nicht anrufen.');
    action = { type: 'joker', npcName: npc.title };
  } else if (input.action.type === 'flee') action = { type: 'flee' };
  else {
    if (node?.kind === 'fight' && options(quest, prev, sheet)[input.action.index]?.label.includes('(1 Blut)') && (sheet.blood ?? 0) < 1) throw new QuestError(409, 'Dafür fehlt dir das Blut.');
    action = { type: 'choose', index: input.action.index, willpower: !!input.action.willpower };
  }
  let result;
  try { result = step(quest, prev, sheet, action, random); } catch (e) { throw new QuestError(400, e instanceof Error ? e.message : 'Dieser Schritt geht nicht.'); }

  // Bogen: Willenskraft, Blut, Schaden. Die Engine hat den Schaden schon so begrenzt, dass niemand stirbt.
  let next = body; const changes: Record<string, unknown> = {}, parts: string[] = [];
  const apply = (c: Parameters<typeof applyVitals>[1]) => { try { const r = applyVitals(next, c, { gm: true }); next = r.body; Object.assign(changes, r.changes); parts.push(r.summary); } catch { /* Wert nicht erfasst: nichts abbuchen */ } };
  if (result.spend.willpower) apply({ op: 'willpower.spend', note: quest.title });
  if (result.spend.blood) apply({ op: 'blood.spend', amount: result.spend.blood, note: quest.title });
  for (const d of result.damage) apply({ op: 'damage', type: d.type, levels: d.levels, note: quest.title });

  const now = new Date(nowMs).toISOString(), stepId = crypto.randomUUID(), state = result.state, C = a.campaignId;
  const guard = 'EXISTS(SELECT 1 FROM quest_runs WHERE id=? AND step_id=?)', g = [run.id, stepId];
  const statements: D1PreparedStatement[] = [
    db.prepare(`UPDATE quest_runs SET state=?,status=?,step_id=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND status='active'
      AND EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND version=?)`)
      .bind(JSON.stringify(state), state.status, stepId, now, run.id, C, run.version, row.id, C, row.version),
  ];
  if (parts.length) {
    const operation = crypto.randomUUID(), stamped = { ...next, engineOperationId: operation };
    statements.push(
      db.prepare(`UPDATE records SET body=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND ${guard}`).bind(JSON.stringify(stamped), now, row.id, C, row.version, ...g),
      db.prepare(`INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,?,?,'character.vitals',?,? FROM records WHERE id=? AND campaign_id=? AND json_extract(body,'$.engineOperationId')=?`)
        .bind(operation, C, row.id, a.id, JSON.stringify({ reason: `${parts.join(', ')} · Auftrag „${quest.title}“`, changes, previousVersion: row.version, version: row.version + 1, quest: quest.id }), now, row.id, C, operation),
    );
  }
  const reward = state.status !== 'active' ? state.reward : undefined;
  if (reward && reward.euroMinor > 0) {
    const accountId = 'account.' + row.id, requestId = `quest:${run.id}`;
    statements.push(
      db.prepare(`INSERT INTO commerce_accounts(id,campaign_id,character_id,owner_id,currency,balance_minor,version,created_at,updated_at)
        SELECT ?,?,?,?,'EUR',0,1,?,? WHERE ${guard} AND NOT EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? OR (campaign_id=? AND character_id=?))`)
        .bind(accountId, C, row.id, a.id, now, now, ...g, accountId, C, row.id),
      db.prepare(`UPDATE commerce_accounts SET balance_minor=balance_minor+?,version=version+1,updated_at=? WHERE campaign_id=? AND character_id=? AND owner_id=? AND balance_minor+?<=? AND ${guard}`)
        .bind(reward.euroMinor, now, C, row.id, a.id, reward.euroMinor, MAX, ...g),
      db.prepare(`INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,created_at)
        SELECT ?,?,?,?,?,?,'adjustment',?,? WHERE ${guard} AND NOT EXISTS(SELECT 1 FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?)`)
        .bind('quest.' + crypto.randomUUID(), C, a.id, requestId, requestId, stepId,
          JSON.stringify({ characterId: row.id, deltaMinor: reward.euroMinor, currency: 'EUR', reason: `Auftrag: ${quest.title}`, automatic: 'quest', questId: quest.id }), now, ...g, C, a.id, requestId),
    );
  }
  for (const catalogId of reward?.items ?? []) {
    const template = findCatalogItem(catalogId);
    if (!template) continue;
    const item = inventoryInputSchema.parse(catalogDraftInventory(template, row.id, 'private')), id = 'item.' + crypto.randomUUID(), itemJson = itemBody(item);
    statements.push(
      db.prepare(`INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,'inventar','private',?,?,'',1,?,? WHERE ${guard}`).bind(id, C, a.id, template.name, itemJson, now, now, ...g),
      db.prepare(`UPDATE entities SET type='ITEM',canon_status='WORKING',visibility='private',title=?,content=?,version=1,updated_at=? WHERE id=? AND campaign_id=? AND ${guard}`).bind(template.name, itemJson, now, id, C, ...g),
      db.prepare(`INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) SELECT ?,?,?,?,'character.owns','private',? WHERE ${guard}`).bind(crypto.randomUUID(), C, row.id, id, now, ...g),
    );
  }
  const [first] = await db.batch(statements);
  if (!first.meta.changes) throw new QuestError(409, 'Deine Figur oder der Auftrag wurde gerade woanders geändert. Lade die Ansicht neu.');
  if (result.favor && npc) {
    try {
      await proposeFavor(db, { actor: a, sl: false }, { operationId: crypto.randomUUID(), characterId: row.id, npcId: npc.id, direction: 'owes', kind: 'favor', tier: 1,
        description: `Joker im Auftrag „${quest.title}“`, terms: `${npc.title} hat geholfen. Der Gefallen wird eingefordert, wenn es passt.`, visibility: 'parties' }, now);
    } catch { /* Die Münze kann die SL nachtragen; der Auftrag bleibt gültig. */ }
  }
  const fresh = await db.prepare('SELECT * FROM quest_runs WHERE id=?').bind(run.id).first<RunRow>();
  return runView(fresh!, parts.length ? next : body);
}
