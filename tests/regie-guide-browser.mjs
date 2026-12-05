// CP-001 / CP-002 in the browser: way back to the Werkbank, evening status in the Regie head, pager and atmosphere tools
// beside the reading text, "In der Regie" preview, pager at the table without a duplicate text banner.
// Isolated local instance with a started evening only (scripts/test-local.mjs --ultio-pager).
// Run: CVK_TEST_URL=http://127.0.0.1:8871 node --experimental-strip-types tests/regie-guide-browser.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const { chromium } = await import(process.env.CVK_PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.CVK_TEST_URL || 'http://127.0.0.1:8871';
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/, 'Synthetic local fixture only');
const output = process.env.CVK_SCREENSHOTS || '.local-work/regie-guide'; mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.CVK_PLAYWRIGHT_CHANNEL || undefined });
const errors = [];
const pass = label => console.log('PASS ' + label);
async function request(ctx, path, data, status = 200) { const r = await ctx.request.fetch(base + path, { method: data ? 'POST' : 'GET', headers: { Origin: base }, ...(data ? { data } : {}) }); const body = await r.json(); assert.equal(r.status(), status, path + ': ' + JSON.stringify(body).slice(0, 200)); return body; }
async function login(id, viewport = { width: 1440, height: 1000 }) { const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce' }); await request(ctx, '/api/auth/login', { email: id + '@example.invalid', password: 'ChroniPlay-Demo-2036!' }); return ctx; }
try {
  const gm = await login('command-gm'), a = await login('command-a', { width: 900, height: 800 });
  const active = await request(gm, '/api/live-table?view=active'); assert.ok(active.room?.started, 'started evening');
  const sessionId = active.room.sessionId, runId = active.room.runId, q = '/api/live-stage?sessionId=' + sessionId;
  const catalog = await request(gm, q + '&catalog=1');
  const scene = catalog.scenes[0];
  const ctx = await request(gm, q + '&regie=' + encodeURIComponent(scene.id));
  const pager = ctx.pagers.find(p => p.recipientIds.length === 1 && p.text.trim());
  // Repeatable: earlier runs may have left this prepared pager sent.
  const stage = async command => { const s = await request(gm, q); return request(gm, '/api/live-stage', { sessionId, runId, expectedVersion: s.version, command }); };
  if ((await request(gm, q)).pagers?.some(p => p.id === pager.id)) await stage({ action: 'pagerWithdraw', id: pager.id });

  const page = await gm.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + '/sl/regie'); await page.locator('[data-regie-studio]').waitFor();
  await page.getByLabel('Szene in der Regie', { exact: true }).selectOption(scene.id);
  await page.locator('[data-area="narration"]').waitFor();

  // Evening status in the head: short line, details in place.
  const status = page.locator('[data-regie-status]');
  await status.locator('summary').getByText('Am Tisch:').waitFor();
  await status.locator('summary').click();
  await status.locator('[data-status-line="rehearsal"]').getByText(/keinen getrennten Probelauf/).waitFor();
  await status.locator('[data-status-line="appointment"]').getByText(/Nicht zugeordnet/).waitFor();
  await status.locator('[data-status-line="prepared"]').getByText(/Szenen spielbereit/).waitFor();
  assert.ok(await page.locator('[data-area="narration"]').isVisible(), 'the reading area stays visible with the details open');
  await page.screenshot({ path: output + '/regie-abendstatus.png' });
  await status.locator('summary').click();
  pass('Regie head: evening status with table scene, preparation, calendar and rehearsal note, reading area kept');

  // Way back: book, evening and scene.
  const href = await page.locator('[data-edit-target="scene"]').getAttribute('href');
  const params = new URL(href, base).searchParams;
  assert.deepEqual([params.get('buch'), params.get('abend'), params.get('szene'), params.get('scene')], [scene.storyId, sessionId, scene.id, null]);
  pass('"Vorbereitung bearbeiten" carries book, evening and scene');

  // Reaktionspult: the prepared pager sits in the ready list; its preview opens the pager tool over the middle,
  // the narration card on the left stays readable.
  const readyPager = page.locator('[data-ready-pager="' + pager.id + '"]');
  await readyPager.waitFor();
  await readyPager.getByRole('button', { name: /: Vorschau und Test$/ }).click();
  const drawer = page.locator('[data-area="pager"]');
  await drawer.waitFor();
  assert.ok(await page.locator('[data-area="narration"]').isVisible(), 'narration stays beside the pager tool');
  const play = drawer.locator('[data-pager-play="' + pager.id + '"]');
  assert.match(await play.innerText(), /Ausspielen · an /, 'the audience is named before the click');
  assert.ok(await drawer.getByRole('button', { name: /Test · nur bei mir/ }).first().isVisible(), 'test is labelled as local only');
  await drawer.getByText('Der Test sendet nichts an den Tisch.').first().waitFor();
  await page.screenshot({ path: output + '/regie-pager-neben-text.png' });
  await page.getByRole('button', { name: 'Werkzeug schließen' }).click();
  pass('narration: prepared pager reachable from the ready list, audience on the button, test clearly local');

  // Atmosphere: the Führung card holds the atmosphere text; mood and effects are always in the play column.
  await page.getByRole('navigation', { name: 'Wechselkarten' }).getByRole('button', { name: /Führung/ }).click();
  await page.locator('[data-area="atmosphere"]').waitFor();
  const playZone = page.getByRole('region', { name: 'Ausspielen' });
  await playZone.getByRole('group', { name: 'Effekte' }).getByRole('button', { name: 'Regen', exact: true }).waitFor();
  await page.screenshot({ path: output + '/regie-atmosphaere.png' });
  pass('atmosphere: text on the Führung card, effects beside it in the play column, no tool switch needed');

  // Werkbank: the link opens the scene; the old `scene` link still works; a missing scene explains itself.
  const wb = await gm.newPage(); wb.setDefaultTimeout(20000); wb.on('pageerror', e => errors.push(e.message));
  await wb.goto(base + href);
  await wb.locator('#sb-scene').waitFor();
  assert.equal(await wb.locator('#sb-scene').inputValue(), scene.title, 'the right scene opens');
  await wb.reload(); await wb.locator('#sb-scene').waitFor();
  assert.equal(await wb.locator('#sb-scene').inputValue(), scene.title, 'still the right scene after reload');
  await wb.getByRole('navigation', { name: 'Gliederung der Szene' }).getByRole('button', { name: /Überblick/ }).click();
  const preview = wb.locator('[data-regie-preview]');
  await preview.locator('summary').click();
  await preview.locator('[data-readiness="pager"][data-state="ready"]').waitFor();
  await wb.screenshot({ path: output + '/werkbank-in-der-regie.png', fullPage: false });
  pass('Werkbank: Regie link opens the scene (also after reload); "In der Regie" preview lists the pager as ready');
  await wb.goto(base + '/sl/command-center?bereich=sitzung&scene=' + encodeURIComponent(scene.id));
  await wb.locator('#sb-scene').waitFor();
  assert.equal(await wb.locator('#sb-scene').inputValue(), scene.title, 'old link keeps working');
  await wb.goto(base + '/sl/command-center?bereich=sitzung&abend=' + encodeURIComponent(sessionId) + '&szene=scene-' + randomUUID());
  await wb.getByText(/Diese Szene ist in der Werkbank nicht verfügbar/).waitFor();
  assert.equal(await wb.locator('#sb-scene').count(), 0, 'no scene opened');
  pass('old "scene" link still works; a missing scene stays on the evening with an explanation');

  // Table: the player pager is large enough on a narrower window; the GM mirror shows no text banner above the device.
  const player = await a.newPage(); player.setDefaultTimeout(20000); player.on('pageerror', e => errors.push(e.message));
  await player.goto(base + '/spielbereich?bereich=sitzung');
  await player.locator('[data-stage-root], main').first().waitFor();
  const table = await gm.newPage(); table.setDefaultTimeout(20000);
  await table.goto(base + '/spielbereich?bereich=sitzung');
  await table.locator('main').first().waitFor();
  await stage({ action: 'pager', id: pager.id, origin: 'vorbereitet', text: pager.text, recipients: pager.recipientIds, ...(pager.title ? { title: pager.title } : {}), ...(pager.sender ? { sender: pager.sender } : {}) });
  const broadcast = 'Mirror ' + randomUUID().slice(0, 8);
  const all = randomUUID();
  await stage({ action: 'pager', id: all, origin: 'regie', text: broadcast, recipients: null });
  const device = player.locator('section[aria-label="Pager"] [aria-roledescription="Pager"]');
  if (pager.recipientIds[0] === 'command-a') {
    await device.waitFor();
    const box = await device.boundingBox();
    assert.ok(box.width >= 560, 'player pager is at least 560 px wide in a 900 px window (' + Math.round(box.width) + ')');
    await player.screenshot({ path: output + '/spieler-pager-900.png' });
  }
  const mirror = table.locator('[data-mirror-pager]');
  await mirror.waitFor();
  const line = await mirror.innerText();
  assert.ok(!line.includes(broadcast), 'the mirror status line carries no message text');
  assert.match(line, /an alle/);
  const lineBox = await mirror.boundingBox();
  assert.ok(lineBox.height < 40, 'status line does not wrap (' + Math.round(lineBox.height) + ' px)');
  await table.screenshot({ path: output + '/sl-tisch-pager-spiegel.png' });
  pass('table: player pager large on a narrower window, GM mirror without duplicate text and without line break');
  await stage({ action: 'pagerWithdraw', id: pager.id });
  await stage({ action: 'pagerWithdraw', id: all });

  assert.deepEqual(errors, [], 'no page errors');
  console.log('All CP-001/CP-002 browser checks passed.');
} finally { await browser.close(); }
