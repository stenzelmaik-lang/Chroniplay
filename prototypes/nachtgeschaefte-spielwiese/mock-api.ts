/**
 * Ersatz für api-client in der Spielwiese: beantwortet /api/quests wie der Server, aber im Browser
 * (echte Quest-Engine, echte Quests, ein Demo-Bogen). Nichts wird gespeichert außer im Speicher der Seite.
 */
import { dialogue, options, startRun, step, KNOCKOUT_LEVELS, type QuestNode, type RunState, type Sheet } from '@/domain/quest-engine';
import { weeklyQuests } from '@/domain/quest-board';
import { QUESTS, questById } from '@/domain/quests/index';
import { questLook } from '@/domain/quests/presentation';

export class ApiError extends Error { status: number; constructor(m: string, s: number) { super(m); this.status = s; } }
const params = new URLSearchParams(location.search);
const sheet: Sheet = {
  attributes: { Körperkraft: 3, Geschick: 3, Widerstandsfähigkeit: 2, Charisma: 2, Manipulation: 3, Erscheinungsbild: 2, Wahrnehmung: 3, Intelligenz: 2, Geistesschärfe: 3 },
  skills: { Handgemenge: 2, Nahkampf: 2, Sportlichkeit: 2, Heimlichkeit: 3, Diebstahl: 2, Szenekenntnis: 2, Aufmerksamkeit: 2, Einschüchtern: 1, Ausflüchte: 2, Schusswaffen: 1 },
  disciplines: { Potenz: 1, Geschwindigkeit: 1 }, willpower: 5, blood: 9, damage: 0,
};
const character = { id: 'demo-figur', name: params.get('name') ?? 'Mara Voss' };
const week = '2026-W50';
const picked = params.get('quests')?.split(',').map(id => questById(id)).filter(Boolean) as typeof QUESTS[number][] | undefined;
const board = picked?.length ? picked : weeklyQuests(character.id, week);
const runs = new Map<string, { id: string; questId: string; state: RunState; version: number }>();
let seq = 0;
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;

function nodeView(node: QuestNode, state: RunState) {
  const base = { kind: node.kind, title: node.title, lines: dialogue(node.text) };
  if (node.kind === 'fight') return { ...base, foe: { name: node.foe.name, figure: node.foe.figure, count: node.foe.count ?? 1, health: state.fight?.foeHealth ?? 0, max: state.fight?.foeMax ?? 0, round: state.fight?.round ?? 0, rounds: node.rounds ?? null } };
  if (node.kind === 'end') return { ...base, outcome: node.outcome };
  return base;
}
const itemName = (id: string) => id.replace(/^item\./, '').split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
function runView(r: { id: string; questId: string; state: RunState; version: number }) {
  const quest = questById(r.questId)!, state = r.state, node = quest.nodes[state.node];
  const taken = state.damageTaken.reduce((n, d) => n + d.levels, 0);
  return { id: r.id, questId: quest.id, title: quest.title, kind: quest.kind, place: quest.place, image: quest.image ?? null, look: questLook(quest), status: state.status, revision: r.version,
    node: node ? nodeView(node, state) : null,
    options: options(quest, state, { ...sheet }).map(o => ({ index: o.index, label: o.label, enabled: o.enabled, bloodCost: o.cost?.blood ?? 0, dice: o.dice })),
    log: state.log.slice(-40), logTotal: state.log.length, jokerUsed: state.jokerUsed, canJoker: !state.jokerUsed && !!node && (node.kind === 'check' || node.kind === 'fight') && state.status === 'active',
    vitals: { willpower: sheet.willpower, blood: sheet.blood, damage: sheet.damage, knockout: KNOCKOUT_LEVELS }, damageThisRun: taken,
    reward: state.status === 'active' ? null : { euroMinor: state.reward?.euroMinor ?? 0, items: (state.reward?.items ?? []).map(itemName) } };
}
const delay = () => new Promise(r => setTimeout(r, 160));

export async function api<T>(url: string, method = 'GET', body?: Record<string, unknown>): Promise<T> {
  await delay();
  if (method === 'GET') {
    const active = [...runs.values()].find(r => r.state.status === 'active');
    return { characters: [character], selectedCharacter: character, week, nextWeek: '2026-12-14',
      quests: board.map(q => { const r = [...runs.values()].find(x => x.questId === q.id);
        return { id: q.id, title: q.title, kind: q.kind, place: q.place, teaser: q.teaser, image: q.image ?? null, look: questLook(q),
          run: r ? { id: r.id, status: r.state.status, euroMinor: r.state.reward?.euroMinor ?? 0, items: (r.state.reward?.items ?? []).map(itemName) } : null }; }),
      active: active ? runView(active) : null, npcs: [{ id: 'npc-1', title: 'Avi (Electric Taberna)' }, { id: 'npc-2', title: 'Silas Vance' }] } as T;
  }
  if (body?.op === 'start') {
    const q = questById(String(body.questId))!;
    const existing = [...runs.values()].find(x => x.questId === q.id);
    if (existing) return runView(existing) as T;
    const r = { id: 'run-' + ++seq, questId: q.id, state: startRun(q), version: 1 };
    runs.set(r.id, r); return runView(r) as T;
  }
  if (body?.op === 'act') {
    const r = runs.get(String(body.runId))!, q = questById(r.questId)!;
    const action = body.action as { type: string; index?: number; willpower?: boolean; npcId?: string };
    const res = step(q, r.state, { ...sheet, damage: sheet.damage }, action.type === 'joker' ? { type: 'joker', npcName: action.npcId === 'npc-2' ? 'Silas Vance' : 'Avi' } : action as never, rnd);
    r.state = res.state; r.version++;
    sheet.willpower -= res.spend.willpower; if (sheet.blood !== null) sheet.blood -= res.spend.blood;
    sheet.damage += res.damage.reduce((n, d) => n + d.levels, 0);
    return runView(r) as T;
  }
  throw new ApiError('Unbekannt', 400);
}
