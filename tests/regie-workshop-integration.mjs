// Regie-Überarbeitung (05.12.2026): Szene-2.0-Werkbank → Regie → Spieltisch against a running isolated instance with a
// started evening (scripts/test-local.mjs --regie). Synthetic accounts only; never production.
// Run: CVK_TEST_URL=http://127.0.0.1:8870 node --experimental-strip-types tests/regie-workshop-integration.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { emptyScene } from '../domain/story-scene.ts';
import { emptyStory } from '../domain/command-workspace.ts';
import { htmlToRichText } from '../domain/location-rich-text.ts';

const base = process.env.CVK_TEST_URL || 'http://127.0.0.1:8870';
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/, 'Only local isolated instances are allowed.');
const password = 'ChroniPlay-Demo-2036!';
async function login(id) { const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify({ email: id + '@example.invalid', password }) }); assert.equal(r.status, 200, 'login ' + id); return r.headers.get('set-cookie').split(';')[0]; }
const client = cookie => ({
  cookie,
  get: async path => { const r = await fetch(base + path, { headers: { Cookie: cookie } }); const text = await r.text(); return { status: r.status, text, json: () => JSON.parse(text) }; },
  send: async (path, body, method = 'POST') => { const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookie }, body: JSON.stringify(body) }); const text = await r.text(); return { status: r.status, text, json: () => JSON.parse(text) }; },
});
const gm = client(await login('command-gm')), a = client(await login('command-a')), b = client(await login('command-b'));
const pass = label => console.log('PASS ' + label);

async function upload(name) {
  const form = new FormData();
  form.set('file', new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }), name);
  form.set('visibility', 'sl');
  const r = await fetch(base + '/api/files', { method: 'POST', headers: { Cookie: gm.cookie, Origin: base }, body: form });
  assert.ok([200, 201].includes(r.status), 'upload ' + name + ' (' + r.status + ')');
  return (await r.json()).id;
}

const active = (await gm.get('/api/live-table?view=active')).json();
const sessionId = active.room?.sessionId, runId = active.room?.runId;
assert.ok(sessionId && active.room.open && active.room.started, 'Start the synthetic evening first (--regie starts it).');
const q = '/api/live-stage?sessionId=' + encodeURIComponent(sessionId);
const catalog = (await gm.get(q + '&catalog=1')).json();
const kaserne = (await gm.get(q + '&regie=' + encodeURIComponent(catalog.scenes[0].id))).json();
const npcId = kaserne.npcs[0]?.id, placeId = kaserne.place?.id || kaserne.locations?.[0]?.id || '';
assert.ok(npcId, 'fixture NPC available');

// Markers that must reach the SL and must never reach a player.
const M = { direction: 'SL_REGIE_DIRECTION_7Q', hides: 'SL_CAST_HIDES_7Q', agenda: 'SL_NPC_AGENDA_7Q', placeNote: 'SL_PLACE_NOTE_7Q', purpose: 'SL_OVERVIEW_PURPOSE_7Q' };
const [imgDefault, imgTorch, imgForeign] = [await upload('stimmung-dunkel.png'), await upload('stimmung-fackel.png'), await upload('fremd.png')];

const block = await gm.send('/api/content-blocks', { entityId: npcId, kind: 'sl_agenda', content: '<p>' + M.agenda + '</p>', visibility: 'sl_secret', position: 0 });
assert.ok([200, 201].includes(block.status), 'NPC SL block created (' + block.status + ' ' + block.text.slice(0, 120) + ')');

const story = await gm.send('/api/command-center/story', { action: 'create', clientRequestId: randomUUID(), document: { ...emptyStory(), title: 'SYNTHETIC Regie-Werkbank' } });
assert.equal(story.status, 201, story.text);
const moodDark = randomUUID(), moodTorch = randomUUID();
const doc = {
  ...emptyScene(story.json().story.id), title: 'SYNTHETIC Regie-Werkbank-Szene',
  context: { situation: 'Kalter Keller', purpose: M.purpose, prerequisites: '', entries: ['Treppe'], tone: 'still', ending: 'open' },
  moods: [
    { id: moodDark, name: 'Dunkel', backdropFileId: imgDefault, youtube: [], effects: ['fog'], isDefault: true },
    { id: moodTorch, name: 'Fackel', backdropFileId: imgTorch, youtube: [], effects: ['candlelight'], isDefault: false },
  ],
  passages: [{ id: randomUUID(), title: 'Ankunft', text: htmlToRichText('<p>Die Tür knarrt.</p>'), direction: M.direction, moodId: moodTorch }],
  cast: [{ id: randomUUID(), npcId, presence: 'later', role: { why: '', wants: 'Ruhe', knows: '', hides: M.hides, reacts: '', intervenes: '', leaves: '' }, dialogue: '', cardNote: '' }],
  ...(placeId ? { placeId, places: [{ id: randomUUID(), placeId, main: true, note: M.placeNote, unlockable: true }] } : {}),
};
const created = await gm.send('/api/command-center/scenes', { action: 'create', clientRequestId: randomUUID(), document: doc });
assert.equal(created.status, 201, created.text.slice(0, 300));
const scene = created.json().scene;
pass('fixture: workshop scene with overview, passage direction, two moods, cast role and NPC agenda');

// 1. The Regie receives the workshop content.
const ctx = (await gm.get(q + '&regie=' + encodeURIComponent(scene.id))).json();
assert.equal(ctx.overview?.purpose, M.purpose, 'overview reaches the Regie');
assert.equal(ctx.passages?.[0]?.direction, M.direction, 'passage direction reaches the Regie');
assert.equal(ctx.passages[0].moodName, 'Fackel', 'passage names the mood it starts');
assert.deepEqual(ctx.moods.map(m => [m.name, m.isDefault, m.backdrop?.fileId, m.effects]), [['Dunkel', true, imgDefault, ['fog']], ['Fackel', false, imgTorch, ['candlelight']]]);
const npc = ctx.npcs.find(n => n.id === npcId);
assert.equal(npc?.cast?.role?.hides, M.hides, 'cast role reaches the NPC card');
assert.ok(npc.blocks?.some(b => b.kind === 'sl_agenda' && b.content.includes(M.agenda)), 'NSC-Akte SL block reaches the NPC card');
if (placeId) { const loc = ctx.locations.find(l => l.id === placeId); if (loc) assert.equal(loc.note, M.placeNote, 'scene note reaches the place card'); }
pass('Regie context carries overview, passages with direction, moods, cast role, NSC-Akte and place note');

// 2. Players never read it.
for (const [name, player] of [['A', a], ['B', b]]) {
  const denied = await player.get(q + '&regie=' + encodeURIComponent(scene.id));
  assert.ok([403, 404].includes(denied.status), 'player ' + name + ' refused (' + denied.status + ')');
  for (const marker of Object.values(M)) assert.ok(!denied.text.includes(marker), 'refusal leaks nothing');
}
const anonymous = await fetch(base + q + '&regie=' + encodeURIComponent(scene.id));
assert.equal(anonymous.status, 401, 'anonymous refused');
pass('players and anonymous visitors get no Regie context');

// 3. Starting the scene brings the default mood: picture and effects.
const stage = async who => (await who.get(q)).json();
async function command(body) { const current = await stage(gm); return gm.send('/api/live-stage', { sessionId, runId, expectedVersion: current.version, command: body }); }
let r = await command({ action: 'activateScene', sceneId: scene.id });
assert.equal(r.status, 200, r.text.slice(0, 200));
let gmView = await stage(gm);
assert.equal(gmView.backdrop?.fileId, imgDefault, 'default mood picture is the stage backdrop');
assert.deepEqual(gmView.effects, ['fog'], 'default mood effects start with the scene');
const aView = await stage(a);
assert.deepEqual(aView.effects, ['fog'], 'players see the mood effects');
assert.equal(aView.backdrop?.fileId, undefined, 'players never get the backdrop file id');
pass('scene start: default mood picture and effects for the whole round');

// 4. Another mood's picture is a valid stage picture of the running scene; a foreign picture is not.
r = await command({ action: 'backdrop', fileId: imgTorch });
assert.equal(r.status, 200, 'mood picture accepted (' + r.status + ' ' + r.text.slice(0, 160) + ')');
r = await command({ action: 'effects', effects: ['candlelight'] });
assert.equal(r.status, 200);
assert.equal((await stage(gm)).backdrop?.fileId, imgTorch);
r = await command({ action: 'backdrop', fileId: imgForeign });
assert.equal(r.status, 400, 'a picture outside the running scene stays refused');
r = await a.send('/api/live-stage', { sessionId, runId, expectedVersion: (await stage(a)).version, command: { action: 'backdrop', fileId: imgTorch } });
assert.ok([403, 409].includes(r.status), 'players cannot switch the mood picture (' + r.status + ')');
pass('mood activation: mood picture allowed, foreign picture and player refused');

// 5. Released narration carries the passage text, never the SL direction or other SL texts.
const fresh = (await gm.get(q + '&regie=' + encodeURIComponent(scene.id))).json();
r = await gm.send('/api/live-table', { action: 'showScene', sessionId, runId, eventId: randomUUID(), sceneId: scene.id, sceneVersion: fresh.scene.version, audience: { scope: 'all' } });
assert.equal(r.status, 200, r.text.slice(0, 200));
for (const [name, player] of [['A', a], ['B', b]]) {
  const res = await player.get(q);
  const view = res.json();
  assert.match(view.sceneInfo?.narration || '', /Die Tür knarrt/, 'player ' + name + ' reads the narration');
  for (const marker of Object.values(M)) assert.ok(!res.text.includes(marker), 'player ' + name + ' snapshot has no SL marker ' + marker);
}
pass('released narration: passage text only; no direction, role, agenda, overview or place note at the table');

// 6. An edited scene has a newer version; the stale version is refused (the Regie now retries with the fresh one).
const saved = await gm.send('/api/command-center/scenes', { action: 'save', id: scene.id, version: fresh.scene.version, document: { ...doc, gmNotes: '<p>nachträglich</p>' } });
assert.equal(saved.status, 200, saved.text.slice(0, 200));
r = await gm.send('/api/live-table', { action: 'showScene', sessionId, runId, eventId: randomUUID(), sceneId: scene.id, sceneVersion: fresh.scene.version, audience: { scope: 'all' } });
assert.equal(r.status, 409, 'stale scene version is refused (' + r.status + ')');
const refreshed = (await gm.get(q + '&catalog=1')).json();
const listed = [...refreshed.scenes, ...(refreshed.moreScenes || [])].find(s => s.id === scene.id);
assert.ok(listed && listed.version > fresh.scene.version, 'a fresh scene list carries the new version');
r = await gm.send('/api/live-table', { action: 'showScene', sessionId, runId, eventId: randomUUID(), sceneId: scene.id, sceneVersion: listed.version, audience: { scope: 'all' } });
assert.equal(r.status, 200, 'release with the fresh version works');
pass('edited scene: stale version refused, fresh version from the scene list releases');

// Clean the table again (the isolated store is disposable, the evening stays usable).
await command({ action: 'effects', effects: [] });
await command({ action: 'backdrop', fileId: null });
console.log('ALL PASS: Regie-Werkbank – Werkbank-Inhalte in der Regie, Stimmungen am Tisch, nichts Geheimes beim Spieler');
