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

// Card figures and readable card texts (01.12.2026).
import { bookOverview, liteText } from '../domain/storyboard.ts';
const scene = (id, over = {}) => ({ id, title: id, version: 1, storyId: '', archived: false, sessionIds: [], preparation: { readiness: 'idea', sections: [] }, ...over });

test('a book counts every scene of its evenings plus its idea tray, each once', () => {
  const scenes = [scene('a', { sessionIds: ['e1'], board: { status: 'ready' } }), scene('b', { sessionIds: ['e1', 'e2'], board: { status: 'deferred' } }), scene('idea', { storyId: 'book' }), scene('gone', { storyId: 'book', archived: true })];
  const e1 = { ...evening('e1', '2026-12-05T19:00'), document: { ...evening('e1', '2026-12-05T19:00').document, storyIds: ['book'], sceneIds: ['a', 'b'] } };
  const e2 = { ...evening('e2', ''), document: { ...evening('e2', '').document, storyIds: ['book'], sceneIds: ['b'] } };
  const o = bookOverview('book', [e1, e2, evening('other', '')], scenes, now);
  assert.deepEqual({ evenings: o.evenings, scenes: o.scenes, ready: o.ready, deferred: o.deferred, ideas: o.ideas }, { evenings: 2, scenes: 3, ready: 1, deferred: 1, ideas: 1 });
  assert.equal(o.next.session.id, 'e1');
});

test('card texts show Markdown emphasis as text, never raw asterisks', () => {
  assert.deepEqual(liteText('**Der Hunger bleibt** ist *düster*.'), [{ bullet: false, segments: [{ text: 'Der Hunger bleibt', bold: true }, { text: ' ist ' }, { text: 'düster', italic: true }, { text: '.' }] }]);
  assert.deepEqual(liteText('# Titel\n- Punkt\n\n1. Erstens'), [{ bullet: false, segments: [{ text: 'Titel' }] }, { bullet: true, segments: [{ text: 'Punkt' }] }, { bullet: true, segments: [{ text: 'Erstens' }] }]);
  assert.equal(liteText('5 * 3 = 15')[0].segments[0].text, '5 * 3 = 15', 'a lone asterisk stays');
  assert.equal(liteText('<b>kein HTML</b>')[0].segments[0].text, '<b>kein HTML</b>', 'HTML stays plain text');
  assert.equal(liteText('a\nb\nc', 2).length, 2);
});
