// Visual-Novel-Engine mit der neutralen Testgeschichte (domain/novel/demo). Inhalte echter Geschichten liegen privat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_NOVEL as N } from '../domain/novel/demo/demo-novel.ts';
import { act, assetAllowed, newSave, project, reconcile, stepAt } from '../domain/novel/engine.ts';

const T = '2026-12-09T20:00:00.000Z';
const fixed = face => n => Array.from({ length: n }, () => face);
const rt = s => JSON.parse(JSON.stringify(s));

function play({ hero = 'a', picks = {}, spots = [], roll = null, cards = [], dice = fixed(8), stopAt = null }) {
  let s = newSave(N, 'test-' + hero, T);
  const seen = [];
  for (let i = 0; i < 200 && s.status !== 'done'; i++) {
    const v = project(N, s); seen.push(v);
    if (stopAt && stopAt(v)) break;
    let a;
    if (v.mode === 'choice') { const st = stepAt(N, v.at); const want = st.id === 'held' ? 'held-' + hero : picks[st.id]; a = { type: 'choose', at: v.at, option: v.options.find(o => o.id === want)?.id ?? v.options[0].id }; }
    else if (v.mode === 'examine') {
      const next = spots.find(id => v.examine.spots.some(x => x.id === id && !x.done));
      if (next) a = { type: 'spot', at: v.at, spot: next };
      else if (roll && v.examine.checks.some(c => c.id === roll && !c.rolled)) a = { type: 'roll', at: v.at, check: roll, cards };
      else a = { type: 'leave', at: v.at };
    } else if (v.mode === 'check') a = { type: 'roll', at: v.at, check: v.check.id, cards };
    else a = { type: 'next', at: v.at };
    s = rt(act(N, s, a, dice, T).save);
  }
  return { s, seen, v: project(N, s) };
}

test('Durchlauf bis zum Ende, EP genau einmal, Entscheidungsübersicht', () => {
  const { s, v } = play({ spots: ['boden'] });
  assert.equal(s.status, 'done');
  assert.equal(s.xp, 1);
  assert.deepEqual(v.decisions.map(d => d.title), ['Erste Frage', 'Übung']);
  assert.equal(v.decisions[0].choice, '„Was ist hier los?“');
});

test('Reveal: Bild, Akte und Name erst nach dem Umdrehen', () => {
  const { s, v } = play({ spots: ['boden'], stopAt: v => v.mode === 'reveal' });
  assert.equal(v.mode, 'reveal');
  assert.equal(v.reveal.prompt, 'Das Blatt liegt verdeckt da.');
  assert.equal(v.stage.poster, null);
  assert.ok(!JSON.stringify(v).includes('Name X'), 'Name vor dem Umdrehen nicht in der Ansicht');
  assert.equal(assetAllowed(N, s, 'demo-geheim'), false);
  assert.equal(assetAllowed(N, s, 'demo-geheim-akte'), false, 'Alias folgt dem Reveal-Motiv');
  const after = act(N, s, { type: 'next', at: v.at }, fixed(8), T).save;
  const v2 = project(N, after);
  assert.equal(v2.stage.poster.name, 'Name X');
  assert.equal(v2.stage.poster.photo, 'demo-geheim-akte');
  assert.equal(assetAllowed(N, after, 'demo-geheim'), true);
  assert.equal(assetAllowed(N, after, 'demo-geheim-akte'), true);
  assert.equal(assetAllowed(N, null, 'demo-raum'), true);
});

test('Zeitdruck nur mit Ruhe-Option, „merken“ steht an der Option', () => {
  const { v } = play({ stopAt: v => v.mode === 'choice' && v.at.startsWith('A1') });
  assert.deepEqual(v.timer, { seconds: 8, fallback: 'still', label: 'Schweigen' });
  assert.equal(v.options.find(o => o.id === 'frage').remember, 'Die Leitung wird sich das merken.');
  assert.equal(v.chapterLabel, 'Teil 1 · Der Raum');
  const { v: v2 } = play({ spots: ['boden'], stopAt: v => v.mode === 'choice' && v.options.some(o => o.id === 'ausweichen') });
  assert.equal(v2.timer, null, 'ohne timer im Skript kein Zeitdruck');
});

test('Veraltete Adresse ändert nichts (Doppelklick, zweiter Tab)', () => {
  let s = newSave(N, 'test-stale', T);
  const v = project(N, s);
  s = act(N, s, { type: 'next', at: v.at }, fixed(8), T).save;
  const r = act(N, s, { type: 'next', at: v.at }, fixed(8), T);
  assert.equal(r.changed, false);
});

test('Lupe gibt das Detail ohne Wurf, Karte zählt einmal mit dem Wurf', () => {
  const b = play({ hero: 'b', spots: ['boden', 'lupe'] });
  assert.ok(b.s.flags.includes('detail'));
  assert.equal(Object.keys(b.s.rolls).filter(k => k.endsWith('#detail')).length, 0);
  const a = play({ spots: ['boden'], roll: 'detail', cards: ['karte'], dice: fixed(9) });
  const rec = Object.entries(a.s.rolls).find(([k]) => k.endsWith('#detail'))[1];
  assert.equal(rec.bonusDice, 1);
  assert.equal(a.s.inventory.find(i => i.id === 'karte').charges, 0);
});

test('Schwerpunkt wirkt als V20-Spezialisierung und wird mit dem Wurf fest', () => {
  let s = newSave(N, 'test-focus', T);
  for (let i = 0; i < 20 && project(N, s).mode !== 'examine'; i++) { const v = project(N, s);
    s = act(N, s, v.mode === 'choice' ? { type: 'choose', at: v.at, option: v.options[0].id } : { type: 'next', at: v.at }, fixed(8), T).save; }
  let v = project(N, s);
  s = act(N, s, { type: 'focus', at: v.at, focus: 'blick' }, fixed(8), T).save;
  v = project(N, s); s = act(N, s, { type: 'spot', at: v.at, spot: 'boden' }, fixed(8), T).save;
  v = project(N, s); assert.equal(v.examine.checks[0].focus, 'Blick');
  s = act(N, s, { type: 'roll', at: v.at, check: 'detail', cards: [] }, fixed(10), T).save;
  const rec = Object.entries(s.rolls).find(([k]) => k.endsWith('#detail'))[1];
  assert.equal(rec.rule, 'v20-normal+spezialisierung');
  assert.equal(rec.successes, rec.dice.length * 2, 'jede Zehn zählt doppelt');
  assert.equal(project(N, s).sheet.focus.locked, true);
});

test('Übungsschaden zählt nur einmal', () => {
  const { s } = play({ spots: ['boden'], picks: { t2: 'ausweichen' }, dice: fixed(2) });
  assert.equal(s.ledger.filter(l => l.key.endsWith(':t2')).length, 1);
});

test('Schriftstück als Papier: Umschlag und Seiten kommen mit, verdeckte Bilder nicht', () => {
  const steps = N.scenes.A1.steps;
  const i = steps.findIndex(x => x.t === 'closeup');
  const doc = { envelope: { sealed: 'demo-zu', open: 'demo-auf', shard: 'demo-geheim' }, pages: ['demo-s1', 'demo-geheim', 'demo-s2'] };
  const M = { ...N, scenes: { ...N.scenes, A1: { ...N.scenes.A1, steps: steps.map((x, k) => k === i ? { ...x, doc } : x) } } };
  const { v } = (() => { let s = newSave(M, 'doc', T); for (let n = 0; n < 200; n++) { const w = project(M, s); if (w.mode === 'closeup' || s.status === 'done') return { v: w };
    const a = w.mode === 'choice' ? { type: 'choose', at: w.at, option: w.options[0].id } : w.mode === 'examine' ? { type: 'leave', at: w.at } : w.mode === 'check' ? { type: 'roll', at: w.at, check: w.check.id, cards: [] } : { type: 'next', at: w.at };
    s = rt(act(M, s, a, fixed(8), T).save); } return { v: null }; })();
  assert.equal(v?.mode, 'closeup');
  assert.deepEqual(v.closeup.doc, { envelope: { sealed: 'demo-zu', open: 'demo-auf', shard: null }, pages: ['demo-s1', 'demo-s2'], desk: null, paper: null });
  assert.deepEqual(v.closeup.lines, ['Eins', 'Zwei', 'Drei'], 'Lesetext bleibt');
  const plain = play({ stopAt: x => x.mode === 'closeup' }).seen.at(-1);
  assert.equal(plain.closeup.doc, null, 'ohne doc bleibt die Textkarte');
});

test('Ermittlungsakte: Karten, Verbindungen und Stempel folgen dem Spielstand, Wahl per Karte', () => {
  const steps = N.scenes.A1.steps, i = steps.findIndex(x => x.t === 'choice' && x.id === 't1');
  const board = { id: 'akte', title: 'Testakte', bg: 'demo-geheim', cards: [
    { id: 'k1', kind: 'foto', title: 'Eins', text: 'a', photo: 'demo-geheim', at: [20, 30] },
    { id: 'k2', kind: 'notiz', title: 'Zwei', text: 'b', at: [60, 30] },
    { id: 'k3', kind: 'schluss', title: 'Drei', text: 'c', at: [60, 70], cond: { flag: 'gefragt' } } ],
    links: [{ from: 'k2', to: 'k3', tone: 'fest' }, { from: 'k1', to: 'k2', cond: { flag: 'gefragt' } }],
    stamps: [{ card: 'k2', text: 'BELEG', cond: { flag: 'gefragt' } }] };
  const choice = { ...steps[i], drag: 'k2', options: steps[i].options.map(o => ({ ...o, card: o.id === 'frage' ? 'k1' : 'k2' })) };
  const M = { ...N, boards: { akte: board }, scenes: { ...N.scenes, A1: { ...N.scenes.A1, steps: [...steps.slice(0, i), { t: 'stage', board: 'akte' }, choice, { t: 'line', who: 'stimme', text: 'Akte offen.' }, { t: 'stage', board: null }, ...steps.slice(i + 1)] } } };
  let s = newSave(M, 'akte', T), v;
  for (let n = 0; n < 50; n++) { v = project(M, s); if (v.mode === 'choice' && v.at.startsWith('A1')) break;
    const a = v.mode === 'choice' ? { type: 'choose', at: v.at, option: v.options[0].id } : { type: 'next', at: v.at }; s = rt(act(M, s, a, fixed(8), T).save); }
  assert.equal(v.stage.board.title, 'Testakte');
  assert.equal(v.stage.board.bg, null, 'verdecktes Bild bleibt verdeckt');
  assert.equal(v.stage.board.cards[0].photo, null);
  assert.deepEqual(v.stage.board.cards.map(c => c.id), ['k1', 'k2'], 'Karte mit Bedingung fehlt noch');
  assert.deepEqual(v.stage.board.links, [], 'Verbindung zu fehlender Karte und ungültige Verbindung fehlen');
  assert.deepEqual(v.stage.board.stamps, []);
  assert.equal(v.stage.board.drag, 'k2');
  assert.deepEqual(v.options.map(o => o.card), ['k1', 'k2']);
  s = rt(act(M, s, { type: 'choose', at: v.at, option: 'frage' }, fixed(8), T).save); v = project(M, s);
  for (let n = 0; n < 5 && !v.stage.board.cards.some(c => c.id === 'k3'); n++) { s = rt(act(M, s, { type: 'next', at: v.at }, fixed(8), T).save); v = project(M, s); }
  assert.deepEqual(v.stage.board.cards.map(c => c.id), ['k1', 'k2', 'k3']);
  assert.equal(v.stage.board.links.length, 2);
  assert.deepEqual(v.stage.board.stamps, [{ card: 'k2', text: 'BELEG' }]);
  assert.equal(v.stage.board.drag, null, 'außerhalb der Wahl nichts zu ziehen');
  for (let n = 0; n < 10 && v.stage.board; n++) { s = rt(act(M, s, { type: 'next', at: v.at }, fixed(8), T).save); v = project(M, s); }
  assert.equal(v.stage.board, null, 'board: null schließt die Akte');
});

test('Zeitablauf-Option: unsichtbar, nur als Standardantwort des Timers, wählbar per Timer', () => {
  const M = structuredClone(N);
  const t1 = Object.values(M.scenes).flatMap(sc => sc.steps).find(st => st.t === 'choice' && st.id === 't1');
  t1.options.push({ id: 'zoegern', label: 'Zu lange gezögert', intent: 'ruhe', onTimeout: true, steps: [] });
  let s = newSave(M, 'test-timeout', T);
  for (let i = 0; i < 50; i++) { const v = project(M, s); if (v.mode === 'choice' && v.at.startsWith('A1')) break;
    const a = v.mode === 'choice' ? { type: 'choose', at: v.at, option: v.options.find(o => o.id === 'held-a')?.id ?? v.options[0].id } : { type: 'next', at: v.at };
    s = rt(act(M, s, a, fixed(8), T).save); }
  const v = project(M, s);
  assert.ok(!v.options.some(o => o.id === 'zoegern'), 'nicht sichtbar');
  assert.deepEqual(v.timer, { seconds: 8, fallback: 'zoegern', label: 'Zu lange gezögert' });
  const after = act(M, s, { type: 'choose', at: v.at, option: 'zoegern' }, fixed(8), T).save;
  assert.equal(after.vars['wahl:t1'], 'zoegern');
});

test('Geänderte Szene: Spielstand beginnt die Szene neu und behält seine Werte', () => {
  const { s } = play({ stopAt: v => v.mode === 'choice' && v.at.startsWith('A1') });
  assert.ok(s.sceneSig);
  assert.equal(reconcile(N, s).restarted, false, 'gleiche Fassung bleibt, wo sie ist');
  const scene = s.pos.split('/')[0];
  const M = structuredClone(N); M.scenes[scene].steps.unshift({ t: 'line', who: 'regie', text: 'Neu eingefügt.' });
  const r = reconcile(M, s);
  assert.equal(r.restarted, true);
  assert.equal(r.save.pos.split('/')[0], scene);
  assert.notEqual(r.save.pos, s.pos);
  assert.deepEqual(r.save.vars, s.vars); assert.deepEqual(r.save.flags, s.flags); assert.equal(r.save.heroId, s.heroId);
  const old = { ...s }; delete old.sceneSig;
  assert.equal(reconcile(N, old).restarted, true, 'alter Spielstand ohne Prüfsumme beginnt die Szene neu');
});
