// Browser check of the Regie-Überarbeitung (Regie window): passages with SL direction, NSC role, moods with one-click
// activation, and the player table without SL texts. Isolated local instance with a started evening only
// (scripts/test-local.mjs --regie). Run: CVK_TEST_URL=http://127.0.0.1:8870 node --experimental-strip-types tests/regie-workshop-browser.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { emptyScene } from '../domain/story-scene.ts';
import { emptyStory } from '../domain/command-workspace.ts';
import { htmlToRichText } from '../domain/location-rich-text.ts';
const { chromium } = await import(process.env.CVK_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.CVK_TEST_URL || 'http://127.0.0.1:8870';
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/, 'Synthetic local fixture only');
const output = process.env.CVK_SCREENSHOTS || '.local-work/regie-workshop'; mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.CVK_PLAYWRIGHT_CHANNEL || undefined });
const errors = [];
const pass = label => console.log('PASS ' + label);
async function request(ctx, path, data, status = 200) { const r = await ctx.request.fetch(base + path, { method: data ? 'POST' : 'GET', headers: { Origin: base }, ...(data ? { data } : {}) }); const body = await r.json(); assert.ok(Array.isArray(status) ? status.includes(r.status()) : r.status() === status, path + ' ' + r.status() + ' ' + JSON.stringify(body).slice(0, 220)); return body; }
async function login(id) { const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' }); await request(ctx, '/api/auth/login', { email: id + '@example.invalid', password: 'ChroniPlay-Demo-2036!' }); return ctx; }
const M = { direction: 'SL_BROWSER_DIRECTION_5K', hides: 'SL_BROWSER_HIDES_5K' };
try {
  const gm = await login('command-gm'), a = await login('command-a');
  const active = await request(gm, '/api/live-table?view=active'); assert.ok(active.room?.started, 'started evening');
  const q = '/api/live-stage?sessionId=' + active.room.sessionId;
  const kaserne = await request(gm, q + '&regie=' + encodeURIComponent((await request(gm, q + '&catalog=1')).scenes[0].id));
  const npcId = kaserne.npcs[0].id;
  const up = await gm.request.fetch(base + '/api/files', { method: 'POST', headers: { Origin: base }, multipart: { visibility: 'sl', file: { name: 'stimmung.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) } } });
  assert.ok([200, 201].includes(up.status()), 'upload ' + up.status()); const image = (await up.json()).id;
  const story = (await request(gm, '/api/command-center/story', { action: 'create', clientRequestId: randomUUID(), document: { ...emptyStory(), title: 'SYNTHETISCH Regie-Browser' } }, 201)).story;
  const mood = randomUUID(), stamp = randomUUID().slice(0, 6);
  const scene = (await request(gm, '/api/command-center/scenes', { action: 'create', clientRequestId: randomUUID(), document: {
    ...emptyScene(story.id), title: 'SYNTHETISCH Werkbank im Browser ' + stamp,
    moods: [{ id: mood, name: 'Nebelkeller', backdropFileId: image, youtube: [], effects: ['fog', 'darkness'], isDefault: false }],
    passages: [{ id: randomUUID(), title: 'Ankunft im Keller', text: htmlToRichText('<p>Die Tür knarrt im Dunkeln.</p>'), direction: M.direction, moodId: mood }],
    cast: [{ id: randomUUID(), npcId, presence: 'start', role: { why: '', wants: '', knows: '', hides: M.hides, reacts: '', intervenes: '', leaves: '' }, dialogue: '', cardNote: '' }],
  } }, 201)).scene;

  const page = await gm.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + '/sl/regie'); await page.locator('[data-regie-studio]').waitFor();
  await page.getByLabel('Szene in der Regie', { exact: true }).selectOption(scene.id);
  const narration = page.locator('[data-area="narration"]');
  await narration.getByText('Ankunft im Keller', { exact: true }).waitFor();
  await narration.locator('[data-direction]').getByText(M.direction).waitFor();
  pass('Regie window: passage title and SL direction visible in the narration');
  await page.screenshot({ path: output + '/regie-abschnitte.png', fullPage: false });

  // The passage button activates its mood: picture and effects for the whole round.
  await narration.getByRole('button', { name: 'Stimmung „Nebelkeller“ starten' }).click();
  await page.getByText('Stimmung „Nebelkeller“ läuft für alle.').waitFor();
  const after = await request(gm, q);
  assert.equal(after.stageSceneId, scene.id, 'the scene was started first');
  assert.equal(after.backdrop?.fileId, image, 'mood picture on the stage');
  assert.deepEqual([...after.effects].sort(), ['darkness', 'fog'], 'mood effects on the stage');
  pass('one click on the passage mood starts the scene and sets picture and effects');

  // The NPC card shows the SL role of this scene.
  await page.getByRole('navigation', { name: 'Arbeitsansichten der Regie' }).getByRole('button', { name: 'Proben & NPCs', exact: true }).click();
  const npcPane = page.locator('[data-area="npcs"]');
  const npcTab = page.getByRole('tab', { name: 'Szenen-NPCs' });
  if (await npcTab.count()) await npcTab.click();
  await npcPane.locator('[data-cast-role]').getByText(M.hides).waitFor();
  await page.screenshot({ path: output + '/regie-nsc-rolle.png' });
  pass('NPC card shows the SL role of this scene');

  // The player table shows the effects but none of the SL texts.
  const player = await a.newPage(); player.on('pageerror', e => errors.push(e.message));
  await player.goto(base + '/spielbereich?bereich=sitzung'); await player.waitForLoadState('networkidle');
  const html = await player.content();
  for (const marker of Object.values(M)) assert.ok(!html.includes(marker), 'player page has no ' + marker);
  const playerStage = await request(a, q);
  assert.deepEqual([...playerStage.effects].sort(), ['darkness', 'fog'], 'player receives the mood effects');
  await player.screenshot({ path: output + '/spieltisch-stimmung.png' });
  pass('player table: mood effects arrive, no SL direction or role in the page');

  await request(gm, '/api/live-stage', { sessionId: active.room.sessionId, runId: active.room.runId, expectedVersion: (await request(gm, q)).version, command: { action: 'effects', effects: [] } });
  assert.deepEqual(errors, [], 'no JavaScript page errors');
  pass('no JavaScript page errors');
  console.log('ALL PASS: Regie-Werkbank im Browser');
} finally { await browser.close(); }
