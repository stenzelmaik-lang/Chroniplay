// Netzplan (30.11.2026): positions of the interactive plot network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutCommandSchema, layoutId, layoutLimits, pruneLayout, snapPoint } from '../domain/board-layout.ts';

test('a plan holds integer positions within range, keyed by scene id', () => {
  assert.equal(layoutCommandSchema.safeParse({ action: 'save', scope: 'plot-1', version: 0, nodes: { 'scene-1': { x: 10, y: -20 } } }).success, true);
  assert.equal(layoutCommandSchema.safeParse({ action: 'save', scope: 'plot-1', version: 0, nodes: { 'scene-1': { x: 1.5, y: 0 } } }).success, false, 'integers only');
  assert.equal(layoutCommandSchema.safeParse({ action: 'save', scope: 'plot-1', version: 0, nodes: { 'scene-1': { x: layoutLimits.coordinate + 1, y: 0 } } }).success, false, 'range');
  assert.equal(layoutCommandSchema.safeParse({ action: 'save', scope: 'plot 1', version: 0, nodes: {} }).success, false, 'scope format');
  assert.equal(layoutCommandSchema.safeParse({ action: 'save', scope: 'plot-1', version: 0, nodes: { 'a b': { x: 0, y: 0 } } }).success, false, 'scene id format');
  assert.equal(layoutCommandSchema.safeParse({ action: 'save', scope: 'plot-1', version: 0, nodes: {}, extra: 1 }).success, false, 'strict');
});

test('a plan never holds more than the node limit', () => {
  const nodes = Object.fromEntries(Array.from({ length: layoutLimits.nodes + 1 }, (_, i) => ['scene-' + i, { x: 0, y: 0 }]));
  assert.equal(layoutCommandSchema.safeParse({ action: 'save', scope: 'plot-1', version: 0, nodes }).success, false);
});

test('snapping keeps positions on a calm grid and inside the range', () => {
  assert.deepEqual(snapPoint(13, 21), { x: 16, y: 24 });
  assert.deepEqual(snapPoint(1e9, -1e9), { x: layoutLimits.coordinate, y: -layoutLimits.coordinate });
});

test('pruning drops scenes that left the view and keeps the changed ones', () => {
  const plan = { a: { x: 0, y: 0 }, gone: { x: 8, y: 8 } };
  assert.deepEqual(pruneLayout(plan, ['a', 'b'], { b: { x: 16, y: 16 } }), { a: { x: 0, y: 0 }, b: { x: 16, y: 16 } });
  assert.equal(layoutId('plot-1'), 'layout-plot-1');
});
