// Nachtgeschäfte: jede Quest ist vollständig verdrahtet und in Zufallsdurchläufen spielbar, ohne dass jemand stirbt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTS } from '../domain/quests/index.ts';
import { validateQuest, startRun, step, options, readSheet, poolFor, KNOCKOUT_LEVELS } from '../domain/quest-engine.ts';

const strong = readSheet({ attributes: { Körperkraft: 4, Geschick: 4, Widerstandsfähigkeit: 3, Charisma: 3, Manipulation: 4, Erscheinungsbild: 3, Wahrnehmung: 3, Intelligenz: 3, Geistesschärfe: 3 },
  skills: { Diebstahl: 3, Heimlichkeit: 3, Handgemenge: 3, Nahkampf: 2, Ausflüchte: 3, Einschüchtern: 3, Sportlichkeit: 2, Szenekenntnis: 2 }, disciplines: [{ name: 'Potenz', value: 2 }], willpower: 6, blood: 10, health: { track: [] } });
const weak = readSheet({ attributes: {}, skills: {}, disciplines: [], willpower: 2, blood: 5, health: { track: ['bashing'] } });
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

test('Mindestens 30 Quests mit eindeutigen IDs, alle Stufen vertreten', () => {
  assert.equal(new Set(QUESTS.map(q => q.id)).size, QUESTS.length);
  assert.ok(QUESTS.length >= 30, `nur ${QUESTS.length}`);
  assert.deepEqual([...new Set(QUESTS.map(q => q.tier))].sort(), [1, 2, 3, 4, 5]);
});
test('Jede Quest ist vollständig verdrahtet', () => {
  for (const q of QUESTS) assert.deepEqual(validateQuest(q), [], q.id);
});
test('Fehlende Fähigkeit macht es schwerer, Wunden kosten Würfel', () => {
  const a = poolFor(strong, { attr: 'Geschick', ability: 'Diebstahl' }, 6), b = poolFor(weak, { attr: 'Geschick', ability: 'Diebstahl' }, 6), c = poolFor(weak, { attr: 'Intelligenz', ability: 'Okkultismus' }, 6);
  assert.equal(a.dice, 7); assert.equal(a.diff, 6);
  assert.equal(b.diff, 8); assert.equal(c.diff, 9);
  assert.equal(poolFor(strong, { attr: 'Geschick' }, 6, 4).dice, 2);
});
test('Zufallsdurchläufe: jede Quest endet, niemand stirbt, Beute nur bei Erfolg', () => {
  let wins = 0, runs = 0;
  for (const q of QUESTS) for (const [sheet, n] of [[strong, 25], [weak, 15]]) for (let i = 0; i < n; i++) {
    const r = rng(i * 7919 + q.id.length * 31 + (sheet === weak ? 5 : 0));
    let s = startRun(q), steps = 0, joker = i % 5 === 0;
    while (s.status === 'active' && steps++ < 80) {
      const opts = options(q, s, sheet).filter(o => o.enabled);
      const node = q.nodes[s.node];
      let action;
      if (joker && (node.kind === 'check' || node.kind === 'fight') && !s.jokerUsed) action = { type: 'joker', npcName: 'Testkontakt' };
      else if (!opts.length || (i % 9 === 0 && steps === 3)) action = { type: 'flee' };
      else action = { type: 'choose', index: opts[Math.floor(r() * opts.length)].index, willpower: i % 3 === 0 };
      const res = step(q, s, sheet, action, r); s = res.state;
      assert.ok(sheet.damage + s.damageTaken.reduce((a, d) => a + d.levels, 0) <= KNOCKOUT_LEVELS, q.id);
    }
    assert.notEqual(s.status, 'active', `${q.id} hängt in ${s.node}`);
    if (s.status === 'won') { wins++; assert.ok(s.reward.euroMinor > 0, q.id); }
    if (['fled', 'knocked_out', 'failed'].includes(s.status)) assert.equal(s.reward?.euroMinor ?? 0, 0, q.id);
    runs++;
  }
  const rate = wins / runs;
  assert.ok(rate > 0.15 && rate < 0.75, `Erfolgsquote ${rate.toFixed(2)}`);
});
