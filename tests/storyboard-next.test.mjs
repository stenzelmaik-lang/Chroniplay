// Chronik "Als Nächstes" (29.11.2026): which evening the Storyboard offers first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextEvening } from '../domain/storyboard.ts';

const evening = (id, date, status = 'draft', updatedAt = '2026-11-01T00:00:00.000Z') => ({ id, version: 1, updatedAt, document: { title: id, date, summary: '', notes: '', storyIds: [], sceneIds: [], placeIds: [], status, favorite: false, pinned: false } });
const now = '2026-11-29T20:00';

test('the earliest evening dated now or later comes first', () => {
  const r = nextEvening([evening('later', '2026-12-12T19:00'), evening('soon', '2026-12-05T19:00'), evening('past', '2026-11-20T19:00')], now);
  assert.equal(r.session.id, 'soon'); assert.equal(r.upcoming, true);
});

test('an evening later today still counts as upcoming', () => {
  assert.equal(nextEvening([evening('tonight', '2026-11-29T21:30')], now).session.id, 'tonight');
});

test('without a future date the most recently changed open evening is offered, marked as not upcoming', () => {
  const r = nextEvening([evening('old', '', 'draft', '2026-11-10T00:00:00.000Z'), evening('fresh', '2026-11-01T19:00', 'ready', '2026-11-28T00:00:00.000Z')], now);
  assert.equal(r.session.id, 'fresh'); assert.equal(r.upcoming, false);
});

test('completed and archived evenings are never offered', () => {
  assert.equal(nextEvening([evening('done', '2026-12-05T19:00', 'completed'), evening('gone', '2026-12-06T19:00', 'archived')], now), null);
});
