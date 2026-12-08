import test from 'node:test';
import assert from 'node:assert/strict';
import { nextInDirection, isTyping } from '../app/spielbereich/modules/game-ui/use-game-controls.ts';

const box = (left, top, w = 100, h = 100) => ({ left, top, width: w, height: h, right: left + w, bottom: top + h });
const grid = [];
for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) grid.push({ el: `r${r}c${c}`, rect: box(c * 110, r * 110) });
const from = id => grid.find(g => g.el === id).rect;
const others = id => grid.filter(g => g.el !== id);

test('Pfeiltasten wandern im Slot-Raster zum direkten Nachbarn', () => {
  assert.equal(nextInDirection(from('r1c1'), others('r1c1'), 'ArrowRight'), 'r1c2');
  assert.equal(nextInDirection(from('r1c1'), others('r1c1'), 'ArrowLeft'), 'r1c0');
  assert.equal(nextInDirection(from('r1c1'), others('r1c1'), 'ArrowUp'), 'r0c1');
  assert.equal(nextInDirection(from('r1c1'), others('r1c1'), 'ArrowDown'), 'r2c1');
});

test('Am Rand gibt es kein Ziel, statt quer zu springen', () => {
  assert.equal(nextInDirection(from('r0c3'), others('r0c3'), 'ArrowRight'), undefined);
  assert.equal(nextInDirection(from('r0c0'), others('r0c0'), 'ArrowUp'), undefined);
});

test('Ausgerichtete Ziele schlagen nähere, aber versetzte', () => {
  const cands = [{ el: 'aligned', rect: box(300, 0) }, { el: 'diagonal', rect: box(150, 160) }];
  assert.equal(nextInDirection(box(0, 0), cands, 'ArrowRight'), 'aligned');
});

test('Unbekannte Tasten und Textfelder lösen keine Navigation aus', () => {
  assert.equal(nextInDirection(box(0, 0), grid, 'Enter'), undefined);
  assert.equal(isTyping({ tagName: 'INPUT' }), true);
  assert.equal(isTyping({ tagName: 'BUTTON' }), false);
  assert.equal(isTyping(null), false);
});
