/**
 * Nachtgeschäfte: kleine Quest-Abenteuer zwischen den Spielabenden (Panos Wunsch vom 08.12.2026).
 * Reine Spielregel ohne Datenbank. Gewürfelt wird mit einem eingespeisten Zufall (Server: crypto).
 * V20-nah: Würfelpool Attribut + Fähigkeit, Erfolge ab Schwierigkeit, Einsen heben Erfolge auf, Patzer bei 0 Erfolgen mit Einsen.
 * Fehlt die Fähigkeit, wird es deutlich schwerer (Talente +1, Fertigkeiten +2, Wissen +3). Die Schwierigkeit sieht der Spieler nie.
 * Sterben ist ausgeschlossen: Bei 6 Schadensstufen ist die Figur außer Gefecht, die Quest endet ohne Beute.
 */
import { resolveFigure, type TierId } from './standard-figures.ts';
import type { QuestLook } from './quests/presentation.ts';

export const ATTRIBUTE_NAMES = ['Körperkraft', 'Geschick', 'Widerstandsfähigkeit', 'Charisma', 'Manipulation', 'Erscheinungsbild', 'Wahrnehmung', 'Intelligenz', 'Geistesschärfe'] as const;
const TALENTS = ['Aufmerksamkeit', 'Ausdruck', 'Ausflüchte', 'Einschüchtern', 'Empathie', 'Führungsqualitäten', 'Handgemenge', 'Magiegespür', 'Sportlichkeit', 'Szenekenntnis'];
const SKILLS = ['Diebstahl', 'Etikette', 'Fahren', 'Handwerk', 'Heimlichkeit', 'Nahkampf', 'Schusswaffen', 'Tierkunde', 'Überleben', 'Vortrag'];
export const DISCIPLINE_NAMES = ['Animalismus', 'Auspex', 'Beherrschung', 'Demenz', 'Fleischformen', 'Geschwindigkeit', 'Gestaltwandel', 'Illusion', 'Nekromantie', 'Potenz', 'Präsenz', 'Schattenbeherrschung', 'Schlangengestalt', 'Schnelligkeit', 'Seelenstärke', 'Thaumaturgie', 'Verdunkelung'];
const KNOWLEDGES = ['Akademisches Wissen', 'Computer', 'Finanzen', 'Gesetzeskenntnis', 'Medizin', 'Nachforschungen', 'Naturwissenschaften', 'Okkultismus', 'Politik', 'Technologie'];
/** Ab dieser Zahl an Schadensstufen ist die Figur außer Gefecht (eine Stufe vor V20-„Außer Gefecht“, damit niemand in Starre fällt). */
export const KNOCKOUT_LEVELS = 6;
const PENALTY = [0, 0, -1, -1, -2, -2, -5];

export type Pool = { attr: string; ability?: string; discipline?: string };
export type Damage = { levels: number; type: 'bashing' | 'lethal' };
export type Approach = {
  label: string; pool: Pool; diff: number; need?: number;
  success: string; fail: string; partial?: string; botch?: string;
  failDamage?: Damage; botchDamage?: Damage; flag?: string;
};
export type Choice = { label: string; to: string; ifFlag?: string; unlessFlag?: string; needs?: Pool & { min: number }; flag?: string; cost?: { blood?: number } };
export type Foe = { name: string; figure: string; tier: TierId; count?: number; note?: string };
export type Reward = { euro: [number, number]; items?: { id: string; chance: number }[]; note?: string };
export type QuestNode =
  | { kind: 'scene'; title: string; text: string; choices: Choice[] }
  | { kind: 'check'; title: string; text: string; approaches: Approach[] }
  | { kind: 'fight'; title: string; text: string; foe: Foe; win: string; yielded?: string; rounds?: number }
  | { kind: 'end'; title: string; text: string; outcome: 'success' | 'partial' | 'fail'; reward?: Reward };
export type Quest = {
  id: string; title: string; kind: string; place: string; teaser: string;
  /** 1 leicht bis 5 extrem, nur für die Ziehung, nie sichtbar */
  tier: 1 | 2 | 3 | 4 | 5; image?: string; start: string; nodes: Record<string, QuestNode>;
  /** Darstellung (Kulisse, Wetter, Siegel). Fehlt sie, wird sie aus Art und Ort abgeleitet. */
  look?: Partial<QuestLook>;
};

export type Sheet = { attributes: Record<string, number>; skills: Record<string, number>; disciplines: Record<string, number>; willpower: number; blood: number | null; damage: number };
export type LogEntry = { node: string; text: string; dice?: number[]; diff?: number; successes?: number; tone?: 'good' | 'bad' | 'neutral' };
export type FightState = { foeHealth: number; foeMax: number; round: number; defending: boolean };
export type RunState = {
  questId: string; node: string; flags: string[]; log: LogEntry[]; damageTaken: Damage[]; jokerUsed: boolean;
  fight: FightState | null; status: 'active' | 'won' | 'partial' | 'failed' | 'fled' | 'knocked_out';
  reward?: { euroMinor: number; items: string[] };
};
export type Rng = () => number;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const num = (v: unknown) => { const n = typeof v === 'string' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? Math.trunc(n) : 0; };

/** Liest den Bogen: Attribute, Fähigkeiten, Disziplinen, Willenskraft, Blut und bisherigen Schaden. */
export function readSheet(body: Record<string, unknown>): Sheet {
  const obj = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
  const attributes = Object.fromEntries(ATTRIBUTE_NAMES.map(n => [n, clamp(num(obj(body.attributes)[n]) || 1, 1, 10)]));
  const skills = Object.fromEntries(Object.entries(obj(body.skills)).map(([k, v]) => [k, clamp(num(v), 0, 10)]));
  const disciplines: Record<string, number> = {};
  if (Array.isArray(body.disciplines)) for (const d of body.disciplines) { const r = obj(d); if (typeof r.name === 'string') disciplines[r.name] = clamp(num(r.value), 0, 10); }
  const health = obj(body.health), track = Array.isArray(health.track) ? health.track.length : 0;
  const wp = body.willpowerTemporary ?? body.willpower;
  return { attributes, skills, disciplines, willpower: clamp(num(wp), 0, 10), blood: body.blood === undefined ? null : clamp(num(body.blood), 0, 100), damage: clamp(track, 0, 7) };
}

/** Würfelpool und versteckte Schwierigkeit. Fehlende Fähigkeit macht es spürbar schwerer. */
export function poolFor(sheet: Sheet, pool: Pool, baseDiff: number, extraDamage = 0) {
  const attr = sheet.attributes[pool.attr] ?? 1;
  let diff = baseDiff, ability = 0, label = pool.attr;
  if (pool.ability) {
    ability = sheet.skills[pool.ability] ?? 0; label += ' + ' + pool.ability;
    if (!ability) diff += TALENTS.includes(pool.ability) ? 1 : SKILLS.includes(pool.ability) ? 2 : KNOWLEDGES.includes(pool.ability) ? 3 : 2;
  }
  if (pool.discipline) {
    ability = sheet.disciplines[pool.discipline] ?? 0; label += ' + ' + pool.discipline;
    if (!ability) diff += 3;
  }
  const penalty = PENALTY[clamp(sheet.damage + extraDamage, 0, 6)];
  return { dice: Math.max(1, attr + ability + penalty), diff: clamp(diff, 3, 10), label, untrained: !!(pool.ability || pool.discipline) && !ability, penalty };
}

export function roll(rng: Rng, dice: number, diff: number, autoSuccess = 0) {
  const faces = Array.from({ length: dice }, () => 1 + Math.floor(rng() * 10));
  const hits = faces.filter(f => f >= diff).length, ones = faces.filter(f => f === 1).length;
  const botch = hits === 0 && ones > 0 && autoSuccess === 0;
  return { faces, successes: botch ? 0 : Math.max(0, hits - ones) + autoSuccess, botch };
}

export function startRun(quest: Quest): RunState {
  return { questId: quest.id, node: quest.start, flags: [], log: [], damageTaken: [], jokerUsed: false, fight: null, status: 'active' };
}
const taken = (s: RunState) => s.damageTaken.reduce((n, d) => n + d.levels, 0);

/** Was der Spieler im aktuellen Knoten tun kann (für die Anzeige). Schwierigkeiten bleiben verborgen. */
export function options(quest: Quest, state: RunState, sheet: Sheet) {
  const node = quest.nodes[state.node];
  if (!node || state.status !== 'active') return [];
  const extra = taken(state);
  if (node.kind === 'scene') return node.choices.map((c, i) => ({ index: i, label: c.label, enabled: (!c.ifFlag || state.flags.includes(c.ifFlag)) && (!c.unlessFlag || !state.flags.includes(c.unlessFlag))
    && (!c.needs || poolValue(sheet, c.needs) >= c.needs.min) && (!c.cost?.blood || (sheet.blood ?? 0) >= c.cost.blood), hidden: !!c.ifFlag && !state.flags.includes(c.ifFlag), cost: c.cost, dice: null as null | { dice: number; label: string; untrained: boolean } }))
    .filter(o => !o.hidden);
  if (node.kind === 'check') return node.approaches.map((a, i) => { const p = poolFor(sheet, a.pool, a.diff, extra); return { index: i, label: a.label, enabled: true, hidden: false, cost: undefined, dice: { dice: p.dice, label: p.label, untrained: p.untrained } }; });
  if (node.kind === 'fight') return fightTactics(sheet).map((t, i) => { const p = poolFor(sheet, t.pool, 6, extra); return { index: i, label: t.label, enabled: true, hidden: false, cost: undefined, dice: { dice: p.dice, label: p.label, untrained: p.untrained } }; });
  return [];
}
function poolValue(sheet: Sheet, p: Pool) { return p.discipline ? sheet.disciplines[p.discipline] ?? 0 : p.ability ? sheet.skills[p.ability] ?? 0 : sheet.attributes[p.attr] ?? 0; }

/** Kampftaktiken: immer Fäuste, Nahkampf, Schusswaffe, Abwehr. Flucht und Joker sind eigene Aktionen. */
export function fightTactics(sheet: Sheet) {
  const list: { id: string; label: string; pool: Pool; bonus: number; type: Damage['type'] }[] = [
    { id: 'fists', label: 'Mit bloßen Händen angreifen', pool: { attr: 'Körperkraft', ability: 'Handgemenge' }, bonus: 0, type: 'bashing' },
    { id: 'melee', label: 'Mit Messer oder Knüppel angreifen', pool: { attr: 'Geschick', ability: 'Nahkampf' }, bonus: 1, type: 'lethal' },
    { id: 'guns', label: 'Schießen', pool: { attr: 'Geschick', ability: 'Schusswaffen' }, bonus: 2, type: 'lethal' },
    { id: 'defend', label: 'In Deckung gehen und abwehren', pool: { attr: 'Geschick', ability: 'Sportlichkeit' }, bonus: 0, type: 'bashing' },
  ];
  if ((sheet.disciplines['Potenz'] ?? 0) > 0) list.push({ id: 'potence', label: 'Mit übernatürlicher Kraft zuschlagen (1 Blut)', pool: { attr: 'Körperkraft', ability: 'Handgemenge' }, bonus: 3, type: 'bashing' });
  return list;
}

function foeStats(foe: Foe) {
  const f = resolveFigure(foe.figure, foe.tier);
  const attack = f?.actions.reduce((best, a) => a.damage && a.pool > (best?.pool ?? -1) ? a : best, undefined as undefined | (typeof f.actions)[number]);
  const health = f?.health?.filter(h => h.penalty !== null).length ?? 6;
  return { attack: (attack?.pool ?? 4) + (foe.count && foe.count > 1 ? foe.count - 1 : 0), damage: attack?.damage?.dice ?? 2, type: (attack?.damage?.kind === 'bashing' ? 'bashing' : 'lethal') as Damage['type'],
    soak: f?.soak?.bashing ?? 2, defense: Math.max(f?.attributes.Geschick ?? 2, 1), health: Math.max(3, health + (foe.count && foe.count > 1 ? 2 * (foe.count - 1) : 0)) };
}

export type Action = { type: 'choose'; index: number; willpower?: boolean } | { type: 'flee' } | { type: 'joker'; npcName: string };
export type StepResult = { state: RunState; spend: { willpower: number; blood: number }; damage: Damage[]; favor?: { npcName: string } };

/** Ein Schritt. Liefert neuen Zustand und was auf dem Bogen passieren muss (Willenskraft, Blut, Schaden). */
export function step(quest: Quest, prev: RunState, sheet: Sheet, action: Action, rng: Rng): StepResult {
  const state: RunState = structuredClone(prev);
  const out: StepResult = { state, spend: { willpower: 0, blood: 0 }, damage: [] };
  const node = quest.nodes[state.node];
  if (!node || state.status !== 'active') throw new Error('Diese Quest ist bereits abgeschlossen.');
  const say = (text: string, extra: Partial<LogEntry> = {}) => state.log.push({ node: state.node, text, ...extra });
  const hurt = (d: Damage | undefined, why: string) => {
    if (!d) return;
    const room = KNOCKOUT_LEVELS - sheet.damage - taken(state);
    const levels = clamp(d.levels, 0, Math.max(0, room));
    if (!levels) return;
    state.damageTaken.push({ levels, type: d.type }); out.damage.push({ levels, type: d.type });
    say(`${why}: ${levels} ${levels === 1 ? 'Stufe' : 'Stufen'} ${d.type === 'lethal' ? 'tödlicher' : 'Wucht-'}schaden.`, { tone: 'bad' });
    if (sheet.damage + taken(state) >= KNOCKOUT_LEVELS) { state.status = 'knocked_out'; state.fight = null; say('Dir wird schwarz vor Augen. Du kommst irgendwo wieder zu dir, ohne Beute, aber am Leben.', { tone: 'bad' }); }
  };
  const go = (to: string) => {
    if (state.status !== 'active') return;
    const next = quest.nodes[to];
    if (!next) throw new Error(`Quest ${quest.id}: Knoten ${to} fehlt.`);
    state.node = to;
    if (next.kind === 'fight') { const f = foeStats(next.foe); state.fight = { foeHealth: f.health, foeMax: f.health, round: 0, defending: false }; }
    else state.fight = null;
    if (next.kind === 'end') finish(next, state, rng);
  };

  if (action.type === 'flee') {
    // Flucht gelingt immer. Mitten im Kampf kostet sie einen letzten Treffer, wenn der Gegner schneller ist.
    if (node.kind === 'fight' && state.fight) {
      const f = foeStats(node.foe), r = roll(rng, f.attack, 6), esc = roll(rng, Math.max(1, (sheet.attributes.Geschick ?? 1) + (sheet.skills['Sportlichkeit'] ?? 0)), 6);
      if (r.successes > esc.successes) hurt({ levels: 1, type: f.type }, `${node.foe.name} erwischt dich beim Rückzug`);
    }
    if (state.status === 'active') { state.status = 'fled'; state.fight = null; say('Du ziehst dich zurück. Heute nicht. Die Nacht ist lang, und Kleve vergisst nichts.', { tone: 'neutral' }); }
    return out;
  }

  if (action.type === 'joker') {
    if (state.jokerUsed) throw new Error('Den Joker hast du in dieser Quest schon eingesetzt.');
    state.jokerUsed = true; out.favor = { npcName: action.npcName };
    say(`Du rufst ${action.npcName} an. Ein kurzes Schweigen, dann: „Ich kümmere mich. Du schuldest mir was.“ Eine Gefallenmünze wandert ins Netz der Schuld.`, { tone: 'neutral' });
    if (node.kind === 'check') { const a = node.approaches[0]; if (a.flag) state.flags.push(a.flag); go(a.success); }
    else if (node.kind === 'fight') { say(`${node.foe.name} wird abgelenkt und verschwindet in der Nacht.`, { tone: 'good' }); go(node.win); }
    else throw new Error('Den Joker kannst du nur bei einer Probe oder in einem Kampf einsetzen.');
    return out;
  }

  const willpower = !!action.willpower && sheet.willpower > 0;
  if (willpower) out.spend.willpower = 1;
  if (node.kind === 'scene') {
    const c = node.choices[action.index];
    if (!c) throw new Error('Diese Möglichkeit gibt es nicht.');
    const opts = options(quest, prev, sheet).find(o => o.index === action.index);
    if (!opts?.enabled) throw new Error('Diese Möglichkeit steht dir gerade nicht offen.');
    if (c.cost?.blood) out.spend.blood = c.cost.blood;
    out.spend.willpower = 0;
    if (c.flag) state.flags.push(c.flag);
    say('» ' + c.label, { tone: 'neutral' });
    go(c.to);
    return out;
  }
  if (node.kind === 'check') {
    const a = node.approaches[action.index];
    if (!a) throw new Error('Diese Vorgehensweise gibt es nicht.');
    const p = poolFor(sheet, a.pool, a.diff, taken(state)), r = roll(rng, p.dice, p.diff, willpower ? 1 : 0), need = a.need ?? 1;
    const tone = r.successes >= need ? 'good' : 'bad';
    say(`${a.label} (${p.label}${willpower ? ', Willenskraft' : ''}): ${r.botch ? 'Patzer!' : `${r.successes} ${r.successes === 1 ? 'Erfolg' : 'Erfolge'}`}`, { dice: r.faces, successes: r.successes, tone });
    if (r.botch) { hurt(a.botchDamage ?? a.failDamage, 'Das ging gründlich schief'); go(a.botch ?? a.fail); }
    else if (r.successes >= need) { if (a.flag) state.flags.push(a.flag); go(a.success); }
    else if (r.successes > 0 && a.partial) go(a.partial);
    else { hurt(a.failDamage, 'Das tut weh'); go(a.fail); }
    return out;
  }
  if (node.kind === 'fight') {
    const t = fightTactics(sheet)[action.index], fs = state.fight!;
    if (!t) throw new Error('Diese Taktik gibt es nicht.');
    const f = foeStats(node.foe);
    fs.round++;
    if (t.id === 'potence') out.spend.blood = 1;
    const p = poolFor(sheet, t.pool, Math.min(9, 4 + Math.ceil(f.defense / 2)), taken(state));
    const r = roll(rng, p.dice, p.diff, willpower ? 1 : 0);
    let block = 0;
    if (t.id === 'defend') {
      block = r.successes;
      say(`Runde ${fs.round}: Du weichst aus (${p.label}): ${r.successes} ${r.successes === 1 ? 'Erfolg' : 'Erfolge'}.`, { dice: r.faces, successes: r.successes, tone: r.successes ? 'good' : 'bad' });
    } else if (r.successes > 0) {
      const dmg = roll(rng, Math.max(1, (sheet.attributes['Körperkraft'] ?? 1) + t.bonus + r.successes - 1), 6), soak = roll(rng, f.soak, 6).successes;
      const levels = Math.max(t.id === 'guns' || t.bonus >= 2 ? 1 : 0, dmg.successes - (t.type === 'bashing' ? soak : Math.floor(soak / 2)));
      fs.foeHealth = Math.max(0, fs.foeHealth - levels);
      say(`Runde ${fs.round}: ${t.label} (${p.label}): Treffer! ${node.foe.name} verliert ${levels} ${levels === 1 ? 'Stufe' : 'Stufen'}.`, { dice: r.faces, successes: r.successes, tone: 'good' });
    } else say(`Runde ${fs.round}: ${t.label} (${p.label}): ${r.botch ? 'Patzer, du stolperst!' : 'daneben.'}`, { dice: r.faces, successes: 0, tone: 'bad' });
    if (fs.foeHealth <= 0) { say(`${node.foe.name} geht zu Boden.`, { tone: 'good' }); go(node.win); return out; }
    if (node.yielded && fs.foeHealth <= Math.floor(fs.foeMax / 3)) { say(`${node.foe.name} hebt die Hände: „Schon gut, schon gut!“`, { tone: 'good' }); go(node.yielded); return out; }
    const ar = roll(rng, f.attack + (r.botch ? 2 : 0), 6), net = ar.successes - block;
    if (net > 0) {
      const dmg = roll(rng, f.damage + net - 1, 6), soak = roll(rng, Math.max(1, sheet.attributes['Widerstandsfähigkeit'] ?? 1) + (sheet.disciplines['Seelenstärke'] ?? 0), 6).successes;
      let levels = Math.max(0, dmg.successes - soak);
      if (f.type === 'bashing') levels = Math.floor(levels / 2) + (levels % 2 && rng() < .5 ? 1 : 0);
      if (levels) hurt({ levels, type: f.type }, `${node.foe.name} trifft dich`);
      else say(`${node.foe.name} trifft, aber du steckst es weg.`, { tone: 'neutral' });
    } else say(`${node.foe.name} greift an und verfehlt dich.`, { tone: 'good' });
    if (state.status === 'active' && node.rounds && fs.round >= node.rounds) { say('Sirenen in der Ferne. Ihr lasst voneinander ab.', { tone: 'neutral' }); go(node.yielded ?? node.win); }
    return out;
  }
  throw new Error('Hier gibt es nichts mehr zu tun.');
}

function finish(node: Extract<QuestNode, { kind: 'end' }>, state: RunState, rng: Rng) {
  state.status = node.outcome === 'success' ? 'won' : node.outcome === 'partial' ? 'partial' : 'failed';
  const r = node.reward;
  if (!r) { state.reward = { euroMinor: 0, items: [] }; return; }
  const euro = r.euro[0] + Math.floor(rng() * (r.euro[1] - r.euro[0] + 1));
  state.reward = { euroMinor: Math.max(0, euro) * 100, items: (r.items ?? []).filter(i => rng() < i.chance).map(i => i.id) };
}

/** Prüft eine Quest auf erreichbare Enden und fehlende Knoten (für Tests). */
export function validateQuest(q: Quest) {
  const problems: string[] = [];
  const targets = (n: QuestNode) => n.kind === 'scene' ? n.choices.map(c => c.to) : n.kind === 'check' ? n.approaches.flatMap(a => [a.success, a.fail, a.partial, a.botch].filter(Boolean) as string[]) : n.kind === 'fight' ? [n.win, n.yielded].filter(Boolean) as string[] : [];
  if (!q.nodes[q.start]) problems.push('Start fehlt');
  const seen = new Set<string>(), queue = [q.start];
  while (queue.length) { const id = queue.pop()!; if (seen.has(id)) continue; seen.add(id); const n = q.nodes[id]; if (!n) { problems.push('fehlt: ' + id); continue; } queue.push(...targets(n)); }
  for (const id of Object.keys(q.nodes)) if (!seen.has(id)) problems.push('unerreichbar: ' + id);
  if (![...seen].some(id => q.nodes[id]?.kind === 'end' && (q.nodes[id] as { outcome: string }).outcome === 'success')) problems.push('kein Erfolgsende');
  for (const n of Object.values(q.nodes)) {
    if (n.kind === 'fight' && !resolveFigure(n.foe.figure, n.foe.tier)) problems.push('Gegner unbekannt: ' + n.foe.figure);
    if (n.kind === 'check') for (const a of n.approaches) if (![...ATTRIBUTE_NAMES].includes(a.pool.attr as typeof ATTRIBUTE_NAMES[number])) problems.push('Attribut unbekannt: ' + a.pool.attr);
    if (n.kind === 'check') for (const a of n.approaches) if (a.pool.discipline && !DISCIPLINE_NAMES.includes(a.pool.discipline)) problems.push('Disziplin unbekannt: ' + a.pool.discipline);
    if (n.kind === 'check') for (const a of n.approaches) if (a.pool.ability && ![...TALENTS, ...SKILLS, ...KNOWLEDGES].includes(a.pool.ability)) problems.push('Fähigkeit unbekannt: ' + a.pool.ability);
  }
  return problems;
}

export type DialogueLine = { speaker: string | null; text: string };
/** Zerlegt einen Knotentext in Novel-Zeilen: "Name: „…“" spricht eine Figur, alles andere der Erzähler. */
export function dialogue(text: string): DialogueLine[] {
  return text.split('\n').map(l => l.trim()).filter(Boolean).flatMap((l): DialogueLine[] => {
    const m = /^([A-ZÄÖÜ][\p{L} .'-]{0,30}):\s+(„.+)$/u.exec(l);
    if (m) return [{ speaker: m[1], text: m[2] }];
    // Lange Erzählabsätze in lesbare Häppchen teilen (an Satzenden, höchstens ~220 Zeichen).
    const sentences = l.match(/[^.!?…]+[.!?…]+[“"]?\s*|[^.!?…]+$/g) ?? [l];
    const chunks: string[] = [];
    for (const sentence of sentences) {
      const last = chunks.length - 1;
      if (last >= 0 && chunks[last].length + sentence.length <= 220) chunks[last] += sentence; else chunks.push(sentence);
    }
    return chunks.map(c => ({ speaker: null, text: c.trim() })).filter(c => c.text);
  });
}
