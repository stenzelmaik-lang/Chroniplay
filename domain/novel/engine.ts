/**
 * Visual-Novel-Engine: reiner Zustandsautomat ohne Datenbank und ohne Oberfläche.
 * - Jeder Schritt hat eine stabile Adresse (pos). Aktionen tragen die Adresse, an der sie gemeint waren (at);
 *   passt sie nicht mehr (Doppelklick, zweiter Tab, Neuladen), bleibt der Stand unverändert.
 * - Würfe entstehen genau einmal mit dem eingespeisten Würfelzieher (Server: domain/w10.ts, crypto) und werden
 *   gespeichert. Neuladen würfelt nie neu.
 * - EP, Heilung und Kartenverbrauch laufen über ein Hauptbuch mit Schlüssel Spielstand:Kapitel:Aktion und zählen nur einmal.
 * - project() liefert die Spieleransicht. Bilder aus gatedAssets erscheinen dort erst nach ihrem Reveal-Schritt.
 */
import { evaluateNormalV20 } from '../w10.ts';
import { evaluateV20 } from '../w10-core.ts';
import { applyVitals, readVitals } from '../character-vitals.ts';
import { readSheet, poolFor } from '../quest-engine.ts';
import type { CastMember, CheckSpec, Cond, HeroDef, Intent, JournalEntry, Layers, LayerSprite, NovelDef, Step } from './types.ts';

export const NOVEL_SAVE_FORMAT = 1;
export type DiceSource = (pool: number) => number[];

export type RollRecord = {
  checkId: string; label: string; poolLabel: string; dice: number[]; difficulty: number; bonusDice: number; cards: string[];
  successes: number; outcome: 'success' | 'failure' | 'botch'; rule: string;
  /** Schwerpunkt (V20-Spezialisierung), der bei diesem Wurf galt: Zehnen zählten doppelt. */
  focus?: string | null;
};
export type StageState = { bg: string | null; cut: string | null; cast: CastMember[]; chapter: { label: string; title: string; image?: string } | null; caption: string | null; fx: 'flicker' | null; prop: 'akte' | null; layers?: Layers | null;
  /** Reveal-Motiv, dessen Akte gerade auf der Bühne liegt. */
  poster?: string | null; board?: string | null };
export type NovelSave = {
  format: number; saveId: string; novelId: string; chapterId: string; createdAt: string; updatedAt: string; revision: number;
  heroId: string | null; pos: string | null; flags: string[]; vars: Record<string, string>;
  journal: JournalEntry[]; sheet: Record<string, unknown> | null; inventory: { id: string; charges: number }[];
  rolls: Record<string, RollRecord>; lastRoll: (RollRecord & { at: string }) | null; spotsDone: string[];
  revealed: string[]; ledger: { key: string; label: string; xp: number }[]; xp: number;
  /** Prüfsumme der Szene, in der der Spielstand steht. Weicht sie beim Laden ab, beginnt die Szene neu (siehe reconcile). */
  sceneSig?: string | null;
  /** Gewählter Schwerpunkt der Heldin (FocusDef.id). Fest, sobald ein Wurf ihn genutzt hat. */
  focus?: string | null;
  stage: StageState; status: 'playing' | 'done';
};

export type NovelAction =
  | { type: 'next'; at: string }
  | { type: 'choose'; at: string; option: string }
  | { type: 'spot'; at: string; spot: string }
  | { type: 'leave'; at: string }
  | { type: 'roll'; at: string; check: string; cards?: string[] }
  | { type: 'focus'; at: string; focus: string };

export class NovelError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

// ---------- Adressen ----------
type Seg = string | number;
const enc = (segs: Seg[]) => segs.join('/');
const dec = (pos: string): Seg[] => pos.split('/').map((s, i) => i > 0 && /^\d+$/.test(s) ? Number(s) : s);

function childList(step: Step, key: string): Step[] | null {
  if (step.t === 'choice' && key.startsWith('o:')) return step.options.find(o => o.id === key.slice(2))?.steps ?? null;
  if (step.t === 'examine' && key.startsWith('s:')) return step.spots.find(s => s.id === key.slice(2))?.steps ?? null;
  if (step.t === 'examine' && key.startsWith('k:')) { const [, id, out] = key.split(':'); const c = step.checks?.find(x => x.id === id); return c ? outcomeSteps(c, out) : null; }
  if (step.t === 'check' && key.startsWith('k:')) return outcomeSteps(step.spec, key.split(':')[2]);
  if (step.t === 'if') return key === 'then' ? step.then : key === 'else' ? step.else ?? [] : null;
  return null;
}
function outcomeSteps(c: CheckSpec, out: string) { return out === 'success' ? c.onSuccess : out === 'botch' ? c.onBotch ?? c.onFailure : c.onFailure; }

/** Liste, in der die Adresse liegt, plus Index. */
function locate(novel: NovelDef, segs: Seg[]): { list: Step[]; index: number } {
  const scene = novel.scenes[segs[0] as string];
  if (!scene) throw new NovelError(500, `Szene ${String(segs[0])} fehlt.`);
  let list = scene.steps;
  for (let i = 1; i < segs.length - 1; i += 2) {
    const step = list[segs[i] as number]; const next = step && childList(step, segs[i + 1] as string);
    if (!next) throw new NovelError(500, `Adresse ${enc(segs)} ist ungültig.`);
    list = next;
  }
  return { list, index: segs[segs.length - 1] as number };
}
export function stepAt(novel: NovelDef, pos: string): Step { const { list, index } = locate(novel, dec(pos)); const s = list[index]; if (!s) throw new NovelError(500, `Kein Schritt bei ${pos}.`); return s; }

/** Nächste Adresse nach dem Schritt bei pos. Eine abgeschlossene Betrachtung kehrt zur Betrachtung zurück. */
function after(novel: NovelDef, segs: Seg[]): Seg[] | null {
  const { list, index } = locate(novel, segs);
  if (index + 1 < list.length) return [...segs.slice(0, -1), index + 1];
  if (segs.length === 2) return null; // Szenenende
  const parent = segs.slice(0, -2), parentStep = locate(novel, parent);
  if (parentStep.list[parentStep.index].t === 'examine') return parent;
  return after(novel, parent);
}

// ---------- Bedingungen ----------
const arr = (v: string | string[] | undefined) => v === undefined ? [] : Array.isArray(v) ? v : [v];
export function holds(novel: NovelDef, s: NovelSave, c?: Cond): boolean {
  if (!c) return true;
  if (c.hero && !arr(c.hero).includes(s.heroId ?? '')) return false;
  if (c.flag && !arr(c.flag).every(f => s.flags.includes(f))) return false;
  if (c.notFlag && arr(c.notFlag).some(f => s.flags.includes(f))) return false;
  if (c.var && !Object.entries(c.var).every(([k, v]) => arr(v).includes(s.vars[k] ?? ''))) return false;
  if (c.item) { const it = s.inventory.find(i => i.id === c.item); if (!it || it.charges === 0) return false; }
  if (c.discipline) { const d = readSheet(s.sheet ?? {}).disciplines[c.discipline.name] ?? 0; if (d < c.discipline.min) return false; }
  if (c.damaged !== undefined) { const dmg = readVitals(s.sheet ?? {}).health.track.length > 0; if (dmg !== c.damaged) return false; }
  return true;
}
const stepCond = (st: Step): Cond | undefined => 'cond' in st && st.t !== 'if' ? st.cond : undefined;

// ---------- Start ----------
export function newSave(novel: NovelDef, saveId: string, now: string): NovelSave {
  const s: NovelSave = {
    format: NOVEL_SAVE_FORMAT, saveId, novelId: novel.id, chapterId: novel.chapterId, createdAt: now, updatedAt: now, revision: 0,
    heroId: null, pos: enc([novel.start, 0]), flags: [], vars: {}, journal: [], sheet: null, inventory: [], rolls: {}, lastRoll: null,
    spotsDone: [], revealed: [], ledger: [], xp: 0, focus: null, stage: { bg: null, cut: null, cast: [], chapter: null, caption: null, fx: null, prop: null, layers: null }, status: 'playing',
  };
  return settle(novel, s);
}
function chooseHero(novel: NovelDef, s: NovelSave, heroId: string) {
  const hero = novel.heroes.find(h => h.id === heroId);
  if (!hero) throw new NovelError(400, 'Unbekannte Heldin.');
  // Eigener Bogen und eigenes Inventar dieses Spielstands. Kein Import aus Spielerbögen.
  s.heroId = hero.id; s.sheet = structuredClone(hero.sheet);
  s.inventory = hero.inventory.map(id => ({ id, charges: novel.cards[id]?.charges ?? -1 }));
}

// ---------- Automatische Schritte ----------
function ledgerKey(s: NovelSave, key: string) { return `${s.saveId}:${s.chapterId}:${key}`; }
function once(s: NovelSave, key: string, label: string, xp = 0) {
  const k = ledgerKey(s, key);
  if (s.ledger.some(l => l.key === k)) return false;
  s.ledger.push({ key: k, label, xp }); s.xp += xp; return true;
}
function addJournal(s: NovelSave, e: JournalEntry) { if (!s.journal.some(j => j.id === e.id)) s.journal.push(e); }

/** Führt automatische Schritte aus, bis ein Schritt eine Handlung der Spielerin braucht. */
/** Wechselt nur Pose oder Reihenfolge derselben freien Figuren, bleiben alle an ihrem Platz (sonst springt jemand quer über die Bühne). */
function keepOrder(novel: NovelDef, s: NovelSave, before: CastMember[], next: CastMember[]): CastMember[] {
  if (next.some(m => m.place) || before.some(m => m.place) || next.length !== before.length) return next;
  const was = before.map(m => resolveWho(novel, s, m.who)), ids = next.map(m => resolveWho(novel, s, m.who));
  if (!ids.every(id => was.includes(id)) || new Set(ids).size !== ids.length) return next;
  return [...next].sort((a, b) => was.indexOf(resolveWho(novel, s, a.who)) - was.indexOf(resolveWho(novel, s, b.who)));
}

/** Läuft die automatischen Schritte ab und merkt sich die Fassung der Szene, in der der Spielstand danach steht. */
function settle(novel: NovelDef, s: NovelSave): NovelSave {
  const out = runAuto(novel, s);
  out.sceneSig = out.pos ? sceneSig(novel, dec(out.pos)[0] as string) : null;
  return out;
}
function runAuto(novel: NovelDef, s: NovelSave): NovelSave {
  for (let guard = 0; guard < 500 && s.pos; guard++) {
    const segs = dec(s.pos), st = stepAt(novel, s.pos);
    if (!holds(novel, s, stepCond(st))) { advance(novel, s, segs); continue; }
    switch (st.t) {
      case 'stage':
        if (st.bg !== undefined) s.stage.bg = st.bg;
        if (st.cut !== undefined) s.stage.cut = st.cut;
        if (st.cast) s.stage.cast = keepOrder(novel, s, s.stage.cast, st.cast);
        if (st.caption !== undefined) s.stage.caption = st.caption;
        if (st.fx !== undefined) s.stage.fx = st.fx;
        if (st.prop !== undefined) s.stage.prop = st.prop;
        if (st.layers !== undefined) s.stage.layers = st.layers;
        if (st.poster !== undefined) s.stage.poster = null;
        if (st.board !== undefined) s.stage.board = st.board;
        s.stage.chapter = st.chapter ?? null;
        if (st.chapter) return s; // Kapitelkarte wartet auf „Weiter“
        advance(novel, s, segs); continue;
      case 'set':
        for (const f of arr(st.flag)) if (!s.flags.includes(f)) s.flags.push(f);
        for (const [k, v] of Object.entries(st.var ?? {})) { s.vars[k] = v; if (k === 'hero') chooseHero(novel, s, v); }
        advance(novel, s, segs); continue;
      case 'journal': addJournal(s, st.entry); advance(novel, s, segs); continue;
      case 'item':
        if (!s.inventory.some(i => i.id === st.id)) s.inventory.push({ id: st.id, charges: novel.cards[st.id]?.charges ?? -1 });
        if (novel.items[st.id]?.kind === 'journal') addJournal(s, { id: 'item:' + st.id, kind: 'gegenstand', title: novel.items[st.id].title, text: novel.items[st.id].text });
        advance(novel, s, segs); continue;
      case 'vitals': {
        const key = 'vitals:' + st.once;
        if (s.sheet && !s.ledger.some(l => l.key === ledgerKey(s, key))) {
          const cmd = st.op === 'damage-bashing' ? { op: 'damage' as const, type: 'bashing' as const, levels: 1 } : { op: 'heal.blood' as const, aggravated: false, extraSameDay: false };
          try { s.sheet = applyVitals(s.sheet, cmd, { gm: true }).body; once(s, key, st.op === 'damage-bashing' ? 'Übungsschaden' : 'Erholung mit Blut'); }
          catch { /* Regel greift nicht (z. B. kein Schaden, kein Blut): nichts buchen. */ }
        }
        advance(novel, s, segs); continue;
      }
      case 'if': { const branch = holds(novel, s, st.cond) ? 'then' : 'else'; const list = branch === 'then' ? st.then : st.else ?? [];
        if (list.length) { s.pos = enc([...segs, branch, 0]); continue; } advance(novel, s, segs); continue; }
      case 'goto': s.pos = enc([st.scene, 0]); s.spotsDone = []; continue;
      case 'reward': once(s, 'reward:' + st.key, st.label, st.xp); advance(novel, s, segs); continue;
      case 'end': s.status = 'done'; return s;
      case 'examine': // Die Betrachtung bringt ihre eigene Bühne mit (Figuren und Ebenen; Bedingungen wertet project aus).
        s.stage.bg = st.bg; s.stage.cut = null;
        if (st.cast) s.stage.cast = st.cast;
        if (st.layers) s.stage.layers = st.layers;
        return s;
      default: return s; // line, choice, check, closeup warten
    }
  }
  return s;
}

// ---------- Szenenfassung ----------
const sigCache = new WeakMap<object, string>();
/** Kurze Prüfsumme (FNV-1a) über den Inhalt einer Szene. Ändert sich die Szene, passen gespeicherte Schrittadressen nicht mehr. */
export function sceneSig(novel: NovelDef, scene: string): string | null {
  const sc = novel.scenes[scene]; if (!sc) return null;
  const hit = sigCache.get(sc); if (hit) return hit;
  const txt = JSON.stringify(sc.steps); let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  const out = h.toString(16).padStart(8, '0'); sigCache.set(sc, out); return out;
}
/** Beim Laden: Steht der Spielstand in einer Szene, die sich seitdem geändert hat (oder ohne Prüfsumme), beginnt diese Szene neu.
 *  Werte, Flags, Akte, Bogen, Inventar und Ledger bleiben; einmalige Belohnungen und Würfe bleiben einmalig. */
export function reconcile(novel: NovelDef, save: NovelSave): { save: NovelSave; restarted: boolean } {
  if (save.status === 'done' || !save.pos) return { save, restarted: false };
  const scene = dec(save.pos)[0] as string, sig = sceneSig(novel, scene);
  if (!sig || save.sceneSig === sig) return { save, restarted: false };
  const s: NovelSave = structuredClone(save);
  s.pos = enc([scene, 0]); s.spotsDone = []; s.lastRoll = null;
  return { save: settle(novel, s), restarted: true };
}
function advance(novel: NovelDef, s: NovelSave, segs: Seg[]) { const n = after(novel, segs); s.pos = n ? enc(n) : null; }

// ---------- Aktionen ----------
export function act(novel: NovelDef, prev: NovelSave, action: NovelAction, dice: DiceSource, now: string): { save: NovelSave; changed: boolean } {
  if (prev.status === 'done' || !prev.pos || action.at !== prev.pos) return { save: prev, changed: false };
  const s: NovelSave = structuredClone(prev), segs = dec(s.pos!), st = stepAt(novel, s.pos!);
  s.lastRoll = null;
  if (action.type === 'focus') {
    const f = hero(novel, s)?.focus.find(x => x.id === action.focus);
    if (!f) throw new NovelError(400, 'Diesen Schwerpunkt gibt es für diese Heldin nicht.');
    if (focusLocked(s)) throw new NovelError(409, 'Der Schwerpunkt ist schon in einem Wurf verwendet worden.');
    if (s.focus === f.id) return { save: prev, changed: false };
    s.focus = f.id; s.revision++; s.updatedAt = now;
    return { save: s, changed: true }; // Stand bleibt auf derselben Adresse
  }
  if (action.type === 'next') {
    if (!['line', 'closeup', 'reveal', 'stage'].includes(st.t)) throw new NovelError(409, 'Hier ist eine Entscheidung nötig.');
    if (st.t === 'closeup') { const item = novel.items[st.id]; if (item && !s.inventory.some(i => i.id === st.id)) { s.inventory.push({ id: st.id, charges: -1 }); if (item.kind === 'journal') addJournal(s, { id: 'item:' + st.id, kind: 'gegenstand', title: item.title, text: item.text }); } }
    if (st.t === 'stage') s.stage.chapter = null;
    // Das Umdrehen ist die Handlung der Spielerin: erst jetzt werden Bild und Name freigegeben.
    if (st.t === 'reveal') { if (!s.revealed.includes(st.asset)) s.revealed.push(st.asset); s.vars['reveal:' + st.asset] = st.name; s.stage.poster = st.asset; }
    advance(novel, s, segs);
  } else if (action.type === 'choose') {
    if (st.t !== 'choice') throw new NovelError(409, 'Hier gibt es keine Auswahl.');
    const o = st.options.find(x => x.id === action.option && holds(novel, s, x.cond));
    if (!o) throw new NovelError(400, 'Diese Antwort steht nicht zur Wahl.');
    s.vars['wahl:' + st.id] = o.id;
    if (o.steps.length) s.pos = enc([...segs, 'o:' + o.id, 0]); else advance(novel, s, segs);
  } else if (action.type === 'spot') {
    if (st.t !== 'examine') throw new NovelError(409, 'Hier gibt es nichts zu betrachten.');
    const spot = st.spots.find(x => x.id === action.spot && holds(novel, s, x.cond));
    if (!spot) throw new NovelError(400, 'Diese Stelle ist nicht verfügbar.');
    const doneKey = `${st.id}:${spot.id}`;
    if (s.spotsDone.includes(doneKey) && !spot.repeatable) return { save: prev, changed: false };
    if (!s.spotsDone.includes(doneKey)) s.spotsDone.push(doneKey);
    if (spot.steps.length) s.pos = enc([...segs, 's:' + spot.id, 0]);
  } else if (action.type === 'leave') {
    if (st.t !== 'examine' || !holds(novel, s, st.leave.cond)) throw new NovelError(409, 'Noch nicht.');
    advance(novel, s, segs);
  } else if (action.type === 'roll') {
    const spec = st.t === 'check' ? st.spec : st.t === 'examine' ? st.checks?.find(c => c.id === action.check) : undefined;
    if (!spec || (st.t === 'check' && spec.id !== action.check) || !holds(novel, s, spec.cond)) throw new NovelError(409, 'Hier gibt es diese Probe nicht.');
    const rollKey = `${s.pos}#${spec.id}`;
    if (s.rolls[rollKey]) return { save: prev, changed: false }; // ein Wurf je Probe, Neuladen würfelt nicht neu
    const record = rollCheck(novel, s, spec, action.cards ?? [], dice);
    s.rolls[rollKey] = record; s.lastRoll = { ...record, at: s.pos! };
    s.pos = enc([...segs, `k:${spec.id}:${record.outcome}`, 0]);
    if (!outcomeSteps(spec, record.outcome).length) advance(novel, s, segs);
  }
  s.revision++; s.updatedAt = now;
  return { save: settle(novel, s), changed: true };
}

/** Würfelpool aus dem Novel-Bogen (Unterbau der Nachtgeschäfte: poolFor), Auswertung mit evaluateNormalV20. */
export function checkPool(novel: NovelDef, s: NovelSave, spec: CheckSpec, cards: string[]) {
  const sheet = readSheet(s.sheet ?? {});
  const p = poolFor(sheet, spec.pool, spec.difficulty);
  const usable = (spec.cards ?? []).filter(id => holds(novel, s, { item: id }));
  const chosen = cards.filter(c => usable.includes(c)).slice(0, 1); // nie zwei Kartenboni auf einem Wurf
  const bonus = chosen.reduce((n, id) => n + (novel.cards[id]?.bonusDice ?? 0), 0);
  const f = focusFor(novel, s, spec.id);
  return { dice: Math.min(30, p.dice + bonus), base: p.dice, difficulty: p.diff, label: p.label, untrained: p.untrained, bonus, chosen, usable, focus: f };
}
function rollCheck(novel: NovelDef, s: NovelSave, spec: CheckSpec, cards: string[], dice: DiceSource): RollRecord {
  const p = checkPool(novel, s, spec, cards);
  const faces = dice(p.dice);
  // Ohne Schwerpunkt unverändert die Normalprobe; mit Schwerpunkt der V20-Kern mit Spezialisierung (Zehnen doppelt).
  const report = p.focus ? (() => { const r = evaluateV20(faces, { difficulty: p.difficulty, specialtyApplies: true });
    return { dice: faces, netSuccesses: r.netRolledSuccesses, outcome: r.outcome, rule: 'v20-normal+spezialisierung' }; })() : evaluateNormalV20(faces, p.difficulty);
  if (p.focus) once(s, 'focus-used', `Schwerpunkt ${p.focus.label} in einem Wurf verwendet`);
  for (const id of p.chosen) { // Karte wird erst mit dem bestätigten Wurf verbraucht
    if (once(s, 'card:' + id, `Karte ${novel.cards[id]?.title ?? id} eingesetzt`)) { const it = s.inventory.find(i => i.id === id); if (it && it.charges > 0) it.charges--; }
  }
  return { checkId: spec.id, label: spec.label, poolLabel: p.label, dice: [...report.dice], difficulty: p.difficulty, bonusDice: p.bonus, cards: p.chosen, successes: report.netSuccesses, outcome: report.outcome, rule: report.rule, focus: p.focus?.label ?? null };
}
function focusFor(novel: NovelDef, s: NovelSave, checkId: string) {
  const f = hero(novel, s)?.focus.find(x => x.id === s.focus);
  return f && f.checks.includes(checkId) ? f : null;
}
function focusLocked(s: NovelSave) { return s.ledger.some(l => l.key === ledgerKey(s, 'focus-used')); }

// ---------- Spieleransicht ----------
export type CastView = { asset: string; kind: 'sprite' | 'card'; who: string; name: string; active: boolean; mask?: 'counter'; near?: boolean; isHero: boolean; place: { x: number; h: number; b: number } | null };
export type NovelView = ReturnType<typeof project>;

const intentLabel: Record<Intent, string> = { gespraech: 'Gespräch', nachfragen: 'Nachfragen', zuhoeren: 'Zuhören', untersuchen: 'Untersuchen', probe: 'Probe', ruhe: 'Ruhe', entscheidung: 'Entscheidung', anmelden: 'Anmelden', weiter: 'Weiter' };
export { intentLabel };

function hero(novel: NovelDef, s: NovelSave): HeroDef | null { return novel.heroes.find(h => h.id === s.heroId) ?? null; }
export function companions(novel: NovelDef, s: NovelSave) { return novel.heroes.filter(h => h.id !== s.heroId); }
function resolveWho(novel: NovelDef, s: NovelSave, who: string): string {
  const c = companions(novel, s);
  if (who === '@hero' || who === 'spielfigur') return s.heroId ?? who;
  if (who === '@c1') return c[0]?.id ?? who;
  if (who === '@c2') return c[1]?.id ?? who;
  if (who === '@companion') return s.vars.companion ?? who;
  return who;
}
function nameOf(novel: NovelDef, id: string) { return novel.heroes.find(h => h.id === id)?.name ?? novel.speakers[id]?.name ?? id; }
function text(novel: NovelDef, s: NovelSave, t: string) { return t.replaceAll('{spielfigur.name}', hero(novel, s)?.name ?? 'Ich'); }

export function project(novel: NovelDef, s: NovelSave) {
  const h = hero(novel, s), st = s.pos ? stepAt(novel, s.pos) : null;
  const gated = (asset: string | null | undefined) => !!asset && novel.gatedAssets.includes(asset) && !s.revealed.includes(asset);
  const safe = (asset: string | null | undefined) => (asset && !gated(asset) ? asset : null);
  let speaker: { id: string; name: string; isHero: boolean; asset: string | null } | null = null, line: string | null = null;
  if (st?.t === 'line') {
    const id = resolveWho(novel, s, st.who), hd = novel.heroes.find(x => x.id === id);
    speaker = id === 'regie' ? null : { id, name: id === 'stimme' ? 'Stimme' : nameOf(novel, id), isHero: id === s.heroId, asset: hd ? hd.portrait : novel.speakers[id]?.portrait ?? novel.speakers[id]?.sprite ?? null };
    line = text(novel, s, st.text);
  }
  const cast: CastView[] = s.stage.cast.filter(m => holds(novel, s, m.cond)).map(m => {
    const id = resolveWho(novel, s, m.who), hd = novel.heroes.find(x => x.id === id);
    const asset = hd ? hd.poses[m.pose ?? 'neutral'] ?? hd.poses.neutral : m.pose ?? novel.speakers[id]?.sprite ?? id;
    return { asset, kind: m.kind ?? 'sprite', who: id, name: nameOf(novel, id), active: speaker ? speaker.id === id : false, mask: m.mask, near: m.near, isHero: id === s.heroId, place: m.place ?? null };
  }).filter((c, i, all) => !gated(c.asset) && all.findIndex(x => x.who === c.who) === i);
  const options = st?.t === 'choice' ? st.options.filter(o => !o.onTimeout && holds(novel, s, o.cond)).map(o => ({ id: o.id, label: text(novel, s, o.label), intent: o.intent, intentLabel: intentLabel[o.intent], hint: o.hint ?? null,
    hero: st.id === 'held' ? heroCard(novel, o.id.replace('held-', '')) : null, hotspot: o.hotspot ?? null, remember: o.remember ?? null, card: o.card ?? null })) : [];
  const layer = (xs?: LayerSprite[]) => (xs ?? []).filter(x => holds(novel, s, x.cond) && !gated(x.asset)).map(({ cond: _c, ...x }) => x);
  const L = s.stage.layers ?? null;
  const layers = L ? { mid: layer(L.mid), props: layer(L.props), front: layer(L.front) } : null;
  const focusDef = h?.focus.find(f => f.id === s.focus) ?? null;
  const focusView = (checkId: string) => focusDef && focusDef.checks.includes(checkId) ? focusDef.label : null;
  const examine = st?.t === 'examine' ? {
    id: st.id, prompt: st.prompt, bg: st.bg,
    spots: st.spots.filter(x => holds(novel, s, x.cond)).map(x => ({ id: x.id, label: x.label, intent: x.intent, intentLabel: intentLabel[x.intent], hint: x.hint, box: x.box, crop: x.crop ?? null, zoom: x.zoom ?? null, done: s.spotsDone.includes(`${st.id}:${x.id}`) })),
    checks: (st.checks ?? []).filter(c => holds(novel, s, c.cond)).map(c => { const p = checkPool(novel, s, c, []); const rolled = s.rolls[`${s.pos}#${c.id}`] ?? null;
      return { id: c.id, label: c.label, poolLabel: p.label, dice: p.base, untrained: p.untrained, risk: c.risk, rolled: !!rolled, focus: focusView(c.id),
        cards: p.usable.map(id => ({ ...novel.cards[id] })) }; }),
    canLeave: holds(novel, s, st.leave.cond), leaveLabel: st.leave.label,
  } : null;
  const check = st?.t === 'check' ? (() => { const p = checkPool(novel, s, st.spec, []); return { id: st.spec.id, label: st.spec.label, poolLabel: p.label, dice: p.base, untrained: p.untrained, risk: st.spec.risk, focus: focusView(st.spec.id), cards: p.usable.map(id => ({ ...novel.cards[id] })) }; })() : null;
  const vit = s.sheet ? readVitals(s.sheet) : null, sh = s.sheet ? readSheet(s.sheet) : null;
  const mode = !st ? 'end' : st.t === 'stage' ? 'chapter' : st.t === 'line' ? 'line' : st.t === 'choice' ? 'choice' : st.t === 'examine' ? 'examine' : st.t === 'check' ? 'check' : st.t === 'closeup' ? 'closeup' : st.t === 'reveal' ? 'reveal' : st.t === 'end' ? 'end' : 'line';
  return {
    saveId: s.saveId, revision: s.revision, at: s.pos ?? '', mode, status: s.status,
    scene: s.pos ? novel.scenes[dec(s.pos)[0] as string]?.title ?? '' : '',
    hero: h ? { id: h.id, name: h.name, clan: h.clan, portrait: h.portrait } : null,
    companions: h ? companions(novel, s).map(c => ({ id: c.id, name: c.name, portrait: c.portrait })) : [],
    stage: { bg: safe(s.stage.bg), cut: safe(s.stage.cut), cast, chapter: s.stage.chapter, caption: s.stage.caption, fx: s.stage.fx, prop: s.stage.prop, layers,
      poster: (() => { const a = s.stage.poster; if (!a || !s.revealed.includes(a)) return null; const r = revealDef(novel, a);
        return { asset: a, name: s.vars['reveal:' + a] ?? r?.name ?? '', ...(r?.poster ?? { title: '', fields: [] }) }; })(),
      board: (() => { const b = s.stage.board ? novel.boards?.[s.stage.board] : null; if (!b) return null;
        const cards = b.cards.filter(c => holds(novel, s, c.cond)).map(({ cond: _c, photo, ...c }) => ({ ...c, photo: safe(photo) }));
        const has = (id: string) => cards.some(c => c.id === id);
        return { id: b.id, title: b.title, ref: b.ref ?? null, bg: safe(b.bg), cards,
          links: (b.links ?? []).filter(l => holds(novel, s, l.cond) && has(l.from) && has(l.to)).map(({ cond: _c, ...l }) => l),
          stamps: (b.stamps ?? []).filter(x => holds(novel, s, x.cond) && has(x.card)).map(({ cond: _c, ...x }) => x),
          drag: st?.t === 'choice' ? st.drag ?? null : null, target: st?.t === 'choice' ? st.target ?? null : null }; })() },
    speaker, line, narration: st?.t === 'line' && st.who === 'regie', options, examine, check, prompt: st?.t === 'choice' ? st.prompt ?? null : null,
    closeup: st?.t === 'closeup' ? { id: st.id, title: st.title, lines: st.lines, seal: st.seal ?? null,
      doc: st.doc ? { envelope: st.doc.envelope && !gated(st.doc.envelope.sealed) && !gated(st.doc.envelope.open) ? { sealed: st.doc.envelope.sealed, open: st.doc.envelope.open, shard: safe(st.doc.envelope.shard) } : null,
        pages: st.doc.pages.filter(p => !gated(p)), desk: safe(st.doc.desk), paper: safe(st.doc.paper) } : null } : null,
    reveal: st?.t === 'reveal' ? { hotspot: st.hotspot ?? null, prompt: st.prompt ?? null, back: st.back ?? null } : null,
    chapterLabel: s.pos ? novel.scenes[dec(s.pos)[0] as string]?.chapter ?? null : null,
    timer: st?.t === 'choice' && st.timer ? (() => { const f = st.options.find(o => o.onTimeout && holds(novel, s, o.cond)) ?? st.options.find(o => o.intent === 'ruhe' && holds(novel, s, o.cond)); return f ? { seconds: st.timer, fallback: f.id, label: text(novel, s, f.label) } : null; })() : null,
    decisions: st?.t === 'end' ? decisions(novel, s) : [],
    revealed: s.revealed.filter(a => novel.gatedAssets.includes(a)),
    end: st?.t === 'end' ? { title: st.title, text: text(novel, s, st.text) } : null,
    lastRoll: s.lastRoll,
    journal: s.journal,
    inventory: s.inventory.map(i => ({ id: i.id, charges: i.charges, item: novel.items[i.id] ?? null, card: novel.cards[i.id] ?? null })),
    sheet: sh && vit ? { attributes: sh.attributes, skills: Object.fromEntries(Object.entries(sh.skills).filter(([, v]) => v > 0)), disciplines: sh.disciplines,
      blood: vit.blood.current, bloodMax: vit.blood.max, willpower: vit.willpower.temporary, willpowerMax: vit.willpower.permanent, health: vit.health.level, damage: vit.health.track.length, note: h?.sheetNote ?? '',
      focus: { chosen: s.focus ?? null, locked: focusLocked(s), options: h?.focus.map(f => ({ id: f.id, label: f.label, text: f.text })) ?? [] } } : null,
    xp: s.xp, ledger: s.ledger.map(l => ({ label: l.label, xp: l.xp })),
  };
}
export function heroCard(novel: NovelDef, id: string) {
  const h = novel.heroes.find(x => x.id === id); if (!h) return null;
  const sh = readSheet(h.sheet);
  return { id: h.id, name: h.name, clan: h.clan, tagline: h.tagline, portrait: h.portrait, sprite: h.poses.neutral, place: h.origin.place, bg: h.origin.bg,
    disciplines: sh.disciplines, top: Object.entries(sh.skills).sort((a, b) => b[1] - a[1]).slice(0, 4), note: h.sheetNote,
    tools: h.inventory.map(i => novel.items[i]?.title ?? novel.cards[i]?.title ?? i), focus: h.focus.map(f => f.label) };
}

/** Darf dieses Bild für diesen Spielstand ausgeliefert werden? */
export function assetAllowed(novel: NovelDef, s: NovelSave | null, asset: string) {
  const gate = novel.gateAlias?.[asset] ?? asset;
  return !novel.gatedAssets.includes(gate) || (!!s && s.revealed.includes(gate));
}

/** Alle Schritte des Skripts in Lesereihenfolge (auch in Wahlen, Proben, Betrachtungen und Verzweigungen). */
function allSteps(novel: NovelDef): Step[] {
  const out: Step[] = [];
  const walk = (xs: Step[] | undefined) => { for (const st of xs ?? []) { out.push(st);
    if (st.t === 'choice') st.options.forEach(o => walk(o.steps));
    else if (st.t === 'if') { walk(st.then); walk(st.else); }
    else if (st.t === 'check') { walk(st.spec.onSuccess); walk(st.spec.onFailure); walk(st.spec.onBotch); }
    else if (st.t === 'examine') { st.spots.forEach(x => walk(x.steps)); st.checks?.forEach(c => { walk(c.onSuccess); walk(c.onFailure); walk(c.onBotch); }); } } };
  Object.values(novel.scenes).forEach(sc => walk(sc.steps));
  return out;
}
const revealDef = (novel: NovelDef, asset: string) => allSteps(novel).find((x): x is Extract<Step, { t: 'reveal' }> => x.t === 'reveal' && x.asset === asset) ?? null;
/** Entscheidungsübersicht: jede Wahl mit recap, die in diesem Spielstand getroffen wurde. */
function decisions(novel: NovelDef, s: NovelSave) {
  return allSteps(novel).flatMap(x => { if (x.t !== 'choice' || !x.recap) return [];
    const o = x.options.find(o => o.id === s.vars['wahl:' + x.id]); return o ? [{ id: x.id, title: x.recap, choice: text(novel, s, o.label) }] : []; });
}
