// CP-001 / CP-002 acceptance against a running isolated instance (scripts/test-local.mjs --ultio-pager or --regie).
// One SL account, two separate player accounts, synthetic data only; never production.
// Run: CVK_TEST_URL=http://127.0.0.1:8871 node --experimental-strip-types tests/regie-guide-integration.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { regieEditTarget } from '../domain/regie-guide.ts';

const base = process.env.CVK_TEST_URL || 'http://127.0.0.1:8871';
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/, 'Only local isolated instances are allowed.');
async function login(id) { const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify({ email: id + '@example.invalid', password: 'ChroniPlay-Demo-2036!' }) }); assert.equal(r.status, 200, 'login ' + id); return r.headers.getSetCookie().map(c => c.split(';')[0]).join('; '); }
const client = cookie => ({
  get: async path => { const r = await fetch(base + path, { headers: { Cookie: cookie }, redirect: 'manual' }); const text = await r.text(); return { status: r.status, text, json: () => JSON.parse(text) }; },
  send: async (path, body) => { const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookie }, body: JSON.stringify(body) }); const text = await r.text(); return { status: r.status, text, json: () => JSON.parse(text) }; },
});
const gm = client(await login('command-gm')), a = client(await login('command-a')), b = client(await login('command-b'));
const pass = label => console.log('PASS ' + label);

const active = (await gm.get('/api/live-table?view=active')).json();
const sessionId = active.room?.sessionId, runId = active.room?.runId;
assert.ok(sessionId && active.room.open && active.room.started, 'Start the synthetic evening first (--ultio-pager starts it).');
const q = '/api/live-stage?sessionId=' + encodeURIComponent(sessionId);
const snap = async (who, extra = '') => (await who.get(q + extra)).json();
async function stage(who, command, expected = 200) { const s = await snap(who); const r = await who.send('/api/live-stage', { sessionId, runId, expectedVersion: s.version, command }); assert.equal(r.status, expected, command.action + ': ' + r.text.slice(0, 200)); return r; }

// 1. Evening status: preparation, schedule and live state are separate, GM only.
const gmSnap = await snap(gm, '&catalog=1');
assert.ok(gmSnap.evening, 'GM snapshot carries the evening status');
assert.equal(typeof gmSnap.evening.prepared?.total, 'number', 'prepared evening with scene count');
assert.equal(gmSnap.evening.appointment, null, 'no calendar entry is linked by title or date');
assert.ok(gmSnap.evening.startedAt, 'start time of this run');
assert.ok(gmSnap.scenes.every(s => typeof s.storyId === 'string'), 'scene cards carry their book for the way back');
for (const [name, player] of [['A', a], ['B', b]]) {
  const view = await snap(player, '&catalog=1');
  assert.equal(view.evening, undefined, 'player ' + name + ' gets no evening status');
  assert.deepEqual(view.scenes, [], 'player ' + name + ' gets no scene list');
  assert.equal(view.stageSceneId, undefined, 'player ' + name + ' does not learn the private stage scene');
  assert.ok(!JSON.stringify(view).includes(gmSnap.evening.prepared.title), 'player ' + name + ' never sees the preparation title');
}
pass('evening status: GM only, no guessed calendar link, separate from the live state');

// 2. Way back to the Werkbank: planned scene with book, evening and scene; missing scene goes to the evening.
const planned = gmSnap.scenes[0];
const target = regieEditTarget({ sceneId: planned.id, sessionId, planned: gmSnap.scenes, more: gmSnap.moreScenes || [] });
const params = new URL(target.href, base).searchParams;
assert.deepEqual([params.get('buch'), params.get('abend'), params.get('szene')], [planned.storyId, sessionId, planned.id]);
const page = await gm.get(target.href);
assert.equal(page.status, 200, 'the Werkbank opens for the GM');
const sceneApi = await gm.get('/api/command-center/scenes?id=' + encodeURIComponent(planned.id));
assert.equal(sceneApi.status, 200, 'the target scene is editable');
for (const [name, player] of [['A', a], ['B', b]]) {
  const refused = await player.get('/api/command-center/scenes?id=' + encodeURIComponent(planned.id));
  assert.ok([401, 403, 404].includes(refused.status), 'player ' + name + ' cannot read the Werkbank scene (' + refused.status + ')');
  const other = await player.get(target.href);
  assert.ok(!other.text.includes(planned.title), 'the Werkbank page tells player ' + name + ' nothing about the scene');
}
const missing = regieEditTarget({ sceneId: 'scene-' + randomUUID(), sessionId, planned: gmSnap.scenes, more: gmSnap.moreScenes || [] });
assert.equal(missing.kind, 'missing');
assert.equal((await gm.get('/api/command-center/scenes?id=' + encodeURIComponent('scene-' + randomUUID()))).status, 404, 'a missing scene is reported, not opened');
pass('way back: right scene for planned scenes, explained way to the evening for missing ones, nothing for players');

// 3. Handout: before release only the GM, after release only the chosen audience, same after reload.
const ctx = (await gm.get(q + '&regie=' + encodeURIComponent(planned.id))).json();
const handout = ctx.handouts?.[0];
assert.ok(handout, 'fixture handout in the first scene');
await stage(a, { action: 'add', kind: 'document', sourceId: handout.id, sourceKind: handout.sourceKind || 'entity' }, 403);
await stage(gm, { action: 'add', kind: 'document', sourceId: handout.id, sourceKind: handout.sourceKind || 'entity' });
const onTable = (await snap(gm)).objects.find(o => o.sourceId === handout.id);
assert.equal(onTable?.visibility, 'sl', 'laid on the table, only for the GM');
for (const player of [a, b]) assert.equal((await snap(player)).objects.some(o => o.sourceId === handout.id), false, 'not visible before release');
await stage(gm, { action: 'add', kind: 'document', sourceId: handout.id, sourceKind: handout.sourceKind || 'entity', visible: true, recipients: ['command-a'] });
assert.ok((await snap(a)).objects.some(o => o.sourceId === handout.id), 'A sees the released handout');
assert.equal((await snap(b)).objects.some(o => o.sourceId === handout.id), false, 'B does not');
assert.ok((await snap(a)).objects.some(o => o.sourceId === handout.id), 'A still sees it after reloading');
const placed = (await snap(gm)).objects.find(o => o.sourceId === handout.id);
await stage(gm, { action: 'remove', id: placed.id });
assert.equal((await snap(a)).objects.some(o => o.sourceId === handout.id), false, 'gone after removal');
pass('handout: private before release, only the chosen audience after, stable on reload');

// 4. Pager only to A: A sees and acknowledges, B never, withdrawal removes it also after reload; no GM text at the players.
const prepared = ctx.pagers.find(p => p.recipientIds.length === 1 && p.text.trim());
assert.ok(prepared, 'fixture pager for one player');
const recipient = prepared.recipientIds[0], [rc, other] = recipient === 'command-a' ? [a, b] : [b, a];
const before = await snap(gm);
if (before.pagers?.some(p => p.id === prepared.id)) await stage(gm, { action: 'pagerWithdraw', id: prepared.id }); // repeatable
const play = { action: 'pager', id: prepared.id, origin: 'vorbereitet', text: prepared.text, recipients: [recipient], ...(prepared.title.trim() ? { title: prepared.title } : {}), ...(prepared.sender.trim() ? { sender: prepared.sender } : {}) };
await stage(rc, play, 403);
await stage(gm, play);
await stage(gm, play, 409);
const rcView = await snap(rc), otherView = await snap(other);
assert.ok(rcView.pagers.some(p => p.id === prepared.id && p.text === prepared.text), 'recipient sees the pager');
assert.equal(otherView.pagers.some(p => p.id === prepared.id), false, 'the other player gets nothing');
if (prepared.cue.trim()) for (const view of [rcView, otherView]) assert.ok(!JSON.stringify(view).includes(prepared.cue.trim()), 'the GM cue never reaches a player');
await stage(other, { action: 'pagerAck', id: prepared.id }, 404);
await stage(rc, { action: 'pagerRead', id: prepared.id });
await stage(rc, { action: 'pagerAck', id: prepared.id });
const acked = (await snap(gm)).pagers.find(p => p.id === prepared.id);
assert.ok(acked.acks?.some(x => x.id === recipient), 'the GM sees the confirmed acknowledgement');
await stage(gm, { action: 'pagerWithdraw', id: prepared.id });
assert.equal((await snap(rc)).pagers.some(p => p.id === prepared.id), false, 'withdrawn: gone for the recipient after reload');
assert.equal((await snap(other)).pagers.some(p => p.id === prepared.id), false);
assert.ok((await gm.get(q + '&regie=' + encodeURIComponent(planned.id))).json().pagers.some(p => p.id === prepared.id), 'the prepared pager itself stays');
pass('pager only to one player: seen, acknowledged, not at the other player, withdrawn after reload, template kept');

// 5. A normal V20 roll for one player lands with that audience and in this run's dice journal.
const eventId = randomUUID();
const roll = await gm.send('/api/live-table', { action: 'roll', sessionId, runId, eventId, pool: 5, target: 6, audience: { scope: 'players', playerIds: ['command-a'] } });
assert.equal(roll.status, 200, roll.text.slice(0, 200));
const aDice = (await snap(a)).dice, bDice = (await snap(b)).dice, gmDice = (await snap(gm)).dice;
assert.equal(aDice.sessionId, runId, 'journal of this run');
assert.ok(aDice.events.some(e => e.id === eventId), 'A sees the roll');
assert.ok(gmDice.events.some(e => e.id === eventId), 'the GM sees the roll');
assert.equal(bDice.events.some(e => e.id === eventId), false, 'B does not');
pass('V20 roll: right audience, right session journal');
console.log('All CP-001/CP-002 acceptance checks passed.');
