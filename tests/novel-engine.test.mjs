// Visual-Novel-Engine mit der neutralen Testgeschichte (domain/novel/demo). Inhalte echter Geschichten liegen privat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_NOVEL as N } from '../domain/novel/demo/demo-novel.ts';
import { act, assetAllowed, newSave, project, stepAt } from '../domain/novel/engine.ts';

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
  assert.deepEqual(v.timer, { seconds: 8, fallback: 'still' });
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
