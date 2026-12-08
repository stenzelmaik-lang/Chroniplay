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

test('Wochenziehung: fest je Figur und Woche, drei verschiedene, gemischte Stufen', async () => {
  const { questWeek, nextWeekStart, weeklyQuests } = await import('../domain/quest-board.ts');
  assert.equal(questWeek(Date.parse('2026-12-08T13:00:00Z')), '2026-W50');
  assert.equal(questWeek(Date.parse('2026-12-06T23:30:00Z')), '2026-W50'); // Montag 0:30 in Berlin
  assert.equal(questWeek(Date.parse('2026-12-06T22:30:00Z')), '2026-W49'); // Sonntag 23:30 in Berlin
  assert.equal(questWeek(Date.parse('2027-01-01T12:00:00Z')), '2026-W53');
  assert.equal(nextWeekStart(Date.parse('2026-12-08T13:00:00Z')), '2026-12-14');
  const a = weeklyQuests('char-a', '2026-W50'), again = weeklyQuests('char-a', '2026-W50'), b = weeklyQuests('char-b', '2026-W50');
  assert.deepEqual(a.map(q => q.id), again.map(q => q.id));
  assert.equal(new Set(a.map(q => q.id)).size, 3);
  assert.ok(a.some(q => q.tier <= 2) && a.some(q => q.tier >= 3));
  let differs = 0, seen = new Set();
  for (let i = 0; i < 60; i++) { const w = weeklyQuests('char-' + i, '2026-W50'); w.forEach(q => seen.add(q.id)); if (w.map(q => q.id).join() !== a.map(q => q.id).join()) differs++; }
  assert.ok(differs > 50 && seen.size >= 25, `${differs} verschieden, ${seen.size} Quests gesehen`);
  void b;
});

test('Dialogzeilen: Sprecher erkannt, lange Erzählung geteilt, nichts geht verloren', async () => {
  const { dialogue } = await import('../domain/quest-engine.ts');
  const lines = dialogue('Ein langer Satz über Kleve im Regen, der einfach nicht aufhören will und immer weitergeht. Noch ein Satz, der ebenfalls viel zu lang ist für eine einzige Zeile im Dialogfeld. Und ein dritter Satz, damit es sicher geteilt wird.\nBolle: „Hinterhof, du und ich.“\nIn der Kiste: Silber.');
  assert.equal(lines.find(l => l.speaker)?.speaker, 'Bolle');
  assert.ok(lines.filter(l => !l.speaker).length >= 3);
  assert.ok(lines.every(l => l.text.length <= 230));
  assert.equal(lines.at(-1).speaker, null);
  for (const q of QUESTS) for (const n of Object.values(q.nodes)) {
    const joined = dialogue(n.text).map(l => (l.speaker ? l.speaker + ': ' : '') + l.text).join(' ').replace(/\s+/g, '');
    assert.equal(joined, n.text.replace(/\s+/g, ''), q.id);
  }
});

test('Nachtgeschäfte-Darstellung: jede Quest bekommt Kulisse, Wetter, Siegel und Papier aus festen Listen', async () => {
  const { questLook, SCENERIES, WEATHERS, SEALS, PAPERS } = await import('../domain/quests/presentation.ts');
  const { QUESTS } = await import('../domain/quests/index.ts');
  const used = new Set();
  for (const q of QUESTS) {
    const look = questLook(q);
    assert.ok(SCENERIES.includes(look.scenery), q.id + ' Kulisse');
    assert.ok(WEATHERS.includes(look.weather), q.id + ' Wetter');
    assert.ok(SEALS.includes(look.seal), q.id + ' Siegel');
    assert.ok(PAPERS.includes(look.paper), q.id + ' Papier');
    assert.deepEqual(questLook(q), look, q.id + ' stabil');
    used.add(look.scenery);
  }
  assert.ok(used.size >= 9, 'die Startquests verteilen sich auf viele Kulissen');
  assert.equal(questLook({ id: 'x', kind: 'Raub', place: 'Irgendwo', look: { scenery: 'hafen' } }).scenery, 'hafen', 'Quest kann ihr Aussehen festlegen');
});
