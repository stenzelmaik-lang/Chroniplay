// Browser-Rundgang der Visual-Novel-Vorschau „Lukas Weber“ mit Bildschirmfotos für die drei Abnahmeblöcke.
// Voraussetzung: laufende Vorschau (pnpm run preview:lukas-weber). Aufruf:
//   node tests/novel-lukas-weber-browser.mjs <ausgabeordner> [basis-url] [block]
// Prüft nebenbei bei jedem Schritt, dass kein Overlay das obere Viertel (Gesicht) einer Bühnenfigur verdeckt.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.local-test/lukas-weber-novel/shots', base = process.argv[3] ?? 'http://127.0.0.1:5200', only = process.argv[4];
mkdirSync(out, { recursive: true });
const problems = [];
const browser = await chromium.launch();

async function session(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: opts.scale ?? 1, reducedMotion: opts.reduced ? 'reduce' : 'no-preference', hasTouch: !!opts.touch });
  const p = await ctx.newPage();
  p.on('pageerror', e => problems.push('Seitenfehler: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/WebGL|GPU|Würfel|404/.test(m.text())) problems.push('Konsole: ' + m.text()); });
  await p.goto(base); await p.evaluate(() => localStorage.clear()); await p.goto(base);
  await p.getByRole('button', { name: 'Neues Spiel' }).click();
  await p.waitForSelector('[data-mode]');
  return p;
}
const view = p => p.evaluate(async () => { const id = localStorage.getItem('cp.novel.letzter-spielstand'); return (await fetch('/novel-api/save/' + id)).json(); });
async function facesFree(p, label) {
  const bad = await p.evaluate(() => {
    const overlays = [...document.querySelectorAll('[class*=closeup],[class*=caption],[class*=akte],[class*=keys],[class*=zoom],[class*=chapterCard],[class*=bowl]')].map(e => e.getBoundingClientRect());
    const res = [];
    for (const f of document.querySelectorAll('[class*=figure] img')) {
      const r = f.getBoundingClientRect(), stage = document.querySelector('[class*=stage]').getBoundingClientRect();
      // Gesicht ~ oberes Viertel der sichtbaren Figur, mittleres Drittel der Breite
      const face = { l: r.left + r.width / 3, r: r.right - r.width / 3, t: Math.max(r.top, stage.top), b: Math.max(r.top, stage.top) + r.height / 4 };
      if (face.t < stage.top - 1 || face.b > stage.bottom + 1) res.push(f.alt + ': Gesicht außerhalb der Bühne');
      for (const o of overlays) if (o.width && o.left < face.r && o.right > face.l && o.top < face.b && o.bottom > face.t) res.push(f.alt + ': von Einblendung überdeckt');
    }
    return res;
  });
  for (const b of bad) problems.push(`${label}: ${b}`);
}
async function shot(p, name) { await p.waitForTimeout(450); await facesFree(p, name); await p.screenshot({ path: `${out}/${name}.png` }); }
/** Weiter klicken, bis eine Bedingung auf der Ansicht gilt. */
async function until(p, test, label, max = 80) {
  for (let i = 0; i < max; i++) {
    const v = await view(p);
    if (test(v)) return v;
    if (['line', 'chapter', 'closeup', 'reveal'].includes(v.mode)) { await p.keyboard.press('Space'); await p.waitForTimeout(90); await facesFree(p, label + ' ' + v.at); continue; }
    throw new Error(`${label}: hängt bei ${v.at} (${v.mode})`);
  }
  throw new Error(label + ': nicht erreicht');
}
const choose = async (p, id) => { const v = await view(p); const i = v.options.findIndex(o => o.id === id); if (i < 0) throw new Error(`Option ${id} fehlt bei ${v.at}`); await p.keyboard.press(String(i + 1)); await p.waitForTimeout(250); };
const at = prefix => v => v.at.startsWith(prefix);
const desk = { width: 1440, height: 900 };

// ---------- Block 1: drei Einstiege und sichtbare Folgen ----------
if (!only || only === '1') {
  let p = await session(desk, { scale: 2 });
  await until(p, v => v.line?.includes('Er weiß, dass drei'), 'I01'); await shot(p, '1-01-intro-hardenberg');
  await until(p, v => v.mode === 'choice' && v.at.startsWith('I03'), 'I03'); await shot(p, '1-02-auswahl-drei-heldinnen');
  await choose(p, 'held-mara'); await until(p, v => v.line?.includes('Hast du mich gesucht'), 'K01'); await shot(p, '1-03-mara-alaric');
  await until(p, v => v.mode === 'closeup', 'K01 Brief'); await shot(p, '1-04-mara-vorladung-betrachten');
  await until(p, v => v.mode === 'choice', 'K01 Wahl'); await shot(p, '1-05-mara-wahl');
  await choose(p, 'frage'); await until(p, v => v.line?.includes('Lieferwagen'), 'K04 Folge'); await shot(p, '1-06-mara-folge-umschlag-neben-ihr');
  await until(p, v => v.at.startsWith('K04') && v.stage.cast.length === 3, 'K04'); await shot(p, '1-07-vorplatz-drei-heldinnen');
  await p.context().close();

  p = await session(desk, { scale: 2 });
  await until(p, v => v.mode === 'choice', 'I03'); await choose(p, 'held-toreador');
  await until(p, v => v.mode === 'choice' && v.at.startsWith('K02'), 'K02 Wahl'); await shot(p, '1-08-romy-vivienne-wahl');
  await choose(p, 'bild'); await until(p, v => v.line?.includes('Leinwand'), 'K02 Folge'); await shot(p, '1-09-romy-folge-leinwand');
  await p.context().close();

  p = await session(desk, { scale: 2 });
  await until(p, v => v.mode === 'choice', 'I03'); await choose(p, 'held-elisa');
  await until(p, v => v.mode === 'choice' && v.at.startsWith('K03'), 'K03 Wahl'); await shot(p, '1-10-elisa-stahl-wahl');
  await choose(p, 'ultio'); await until(p, v => v.at.startsWith('K04') && v.stage.bg === 'bg-reise-nachtzug', 'K04 Zug'); await shot(p, '1-11-elisa-nachtzug');
  await until(p, v => v.mode === 'choice' && v.options.some(o => o.id === 'warten'), 'K05 Pforte'); await shot(p, '1-12-pforte-nele');
  await choose(p, 'warten'); await until(p, v => v.mode === 'choice' && v.options.some(o => o.id === 'zuhoeren'), 'K05'); await choose(p, 'zuhoeren');
  await until(p, v => v.mode === 'choice' && v.options.some(o => o.id === 'absender'), 'K05 Absender'); await shot(p, '1-13-elisa-folge-absender-nachfrage');
  await p.context().close();
}

// ---------- Block 2: Betrachtung, Karte, K11, Speichern ----------
if (!only || only === '2') {
  // Mara: keine Lupe, kein Auspex. Grundspur ohne Werkzeug, Detailwurf mit Karte.
  let p = await session(desk, { scale: 2 });
  await until(p, v => v.mode === 'choice', 'I03'); await choose(p, 'held-mara');
  await until(p, v => v.mode === 'choice', 'K01'); await choose(p, 'weigern');
  await until(p, v => v.mode === 'choice' && v.options.some(o => o.id === 'warten'), 'K05'); await choose(p, 'ausgang');
  await until(p, v => v.mode === 'choice' && v.options.some(o => o.id === 'nachfragen'), 'K05 Audienz'); await choose(p, 'nachfragen');
  await until(p, v => v.mode === 'choice' && v.options.some(o => o.id === 'still'), 'K05 Nachhaken'); await shot(p, '2-01-mara-folge-ausgang-nachhaken'); await choose(p, 'ausgang');
  await until(p, v => v.mode === 'choice' && v.at.startsWith('K07'), 'K07'); await shot(p, '2-02-schaefer-schluessel');
  await p.locator('[class*=hotspot]').first().click(); await p.waitForTimeout(300);
  if ((await view(p)).at.startsWith('K07') && (await view(p)).mode === 'choice') problems.push('Schlüsselbund-Klick ohne Wirkung');
  await until(p, v => v.mode === 'examine', 'K08'); await shot(p, '2-03-betrachtung-ohne-werkzeug');
  await p.keyboard.press('1'); await p.waitForTimeout(300); await shot(p, '2-04-hocker-nahansicht');
  await p.keyboard.press('2'); await p.waitForTimeout(300);
  await p.getByLabel(/Notizstreifen/).check(); await shot(p, '2-05-grundspur-und-karte-vor-dem-wurf');
  const before = await view(p);
  await p.getByRole('button', { name: 'Würfeln' }).click(); await p.waitForTimeout(400); await shot(p, '2-06-wurf-mit-karte');
  await p.waitForTimeout(4000);
  const afterRoll = await view(p);
  if (afterRoll.inventory.find(i => i.id === 'notizstreifen')?.charges !== 0) problems.push('Karte nach dem Wurf nicht verbraucht');
  // Doppelklick/zweiter Tab: dieselbe Aktion noch einmal schicken darf nichts ändern.
  const replay = await p.evaluate(async ({ id, at }) => (await fetch(`/novel-api/save/${id}/act`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: { type: 'roll', at, check: 'detail', cards: ['notizstreifen'] } }) })).json(), { id: before.saveId, at: before.at });
  if (!replay.stale) problems.push('Wiederholter Wurf wurde nicht abgewiesen');
  await shot(p, '2-07-nach-dem-wurf');
  await until(p, v => v.mode === 'examine' || v.at.startsWith('K09'), 'K08 zurück');
  let v = await view(p); if (v.mode === 'examine') { await p.getByRole('button', { name: 'Silas den Befund nennen' }).click(); await p.waitForTimeout(300); }
  await until(p, v => v.mode === 'choice' && v.options.some(o => o.id === 'ausweichen'), 'K09'); await choose(p, 'ausweichen');
  await until(p, v => v.mode === 'check', 'K09 Probe'); await shot(p, '2-08-k09-probe-risiko');
  await p.getByRole('button', { name: 'Würfeln' }).click(); await p.waitForTimeout(4500);
  await until(p, v => v.mode === 'choice' && v.at.startsWith('K09'), 'K09 Wahl'); await shot(p, '2-09-k09-nach-probe');
  v = await view(p); if (v.options.some(o => o.id === 'blut')) { await choose(p, 'blut'); }
  await until(p, v => v.mode === 'choice' && v.options.some(o => o.id === 'ruhe'), 'K09 Begleitung'); await shot(p, '2-10-k09-begleitung'); await choose(p, 'elisa');
  await until(p, v => v.mode === 'choice', 'K09 Elisa'); await choose(p, 'nein');
  await until(p, v => v.at.startsWith('K11') && v.line?.includes('Forstgarten'), 'K11'); await shot(p, '2-11-k11-foto-verdeckt');
  const leak = await p.evaluate(async () => { const html = document.documentElement.outerHTML; const r = await fetch('/novel-asset/lukas-steckbrief'); return { name: html.includes('Lukas'), img: html.includes('lukas-steckbrief'), status: r.status }; });
  if (leak.name || leak.img || leak.status !== 404) problems.push('Reveal vorab sichtbar: ' + JSON.stringify(leak));
  await until(p, v => v.mode === 'reveal', 'K11 Reveal'); await shot(p, '2-12a-k11-foto-zum-umdrehen');
  const leak2 = await p.evaluate(async () => (await fetch('/novel-asset/lukas-steckbrief?save=' + localStorage.getItem('cp.novel.letzter-spielstand'))).status);
  if (leak2 !== 404) problems.push('Steckbrief vor dem Umdrehen auslieferbar: ' + leak2);
  // Umdrehen per Klick auf das Foto in der Szene (dieselbe Aktion wie der Knopf)
  await p.getByRole('button', { name: 'Foto umdrehen' }).first().click(); await p.waitForTimeout(1100); await shot(p, '2-12-k11-reveal');
  if (!(await view(p)).revealed.length) problems.push('Klick aufs Foto hat nicht umgedreht');
  await until(p, v => v.mode === 'choice', 'K11 Wahl'); await shot(p, '2-13-k11-drei-vorhaben');
  await choose(p, 'contact');
  await until(p, v => v.mode === 'end', 'Ende'); await shot(p, '2-14-kapitelende-ep');
  const endView = await view(p);
  await p.reload(); await p.waitForTimeout(800); const reloaded = await view(p);
  if (reloaded.xp !== 1 || endView.xp !== 1) problems.push(`EP nach Neuladen ${reloaded.xp}, erwartet 1`);
  await p.keyboard.press('s'); await p.waitForTimeout(300); await shot(p, '2-15-spielstaende-nach-neuladen');
  await p.keyboard.press('Escape'); await p.keyboard.press('b'); await p.waitForTimeout(300); await shot(p, '2-16-novel-bogen');
  await p.context().close();

  // Elisa: Lupe schaltet die Detailansicht frei (kein Wurf nötig).
  p = await session(desk, { scale: 2 });
  await until(p, v => v.mode === 'choice', 'I03'); await choose(p, 'held-elisa');
  for (let i = 0; i < 12; i++) { v = await view(p); if (v.mode === 'examine') break; if (v.mode === 'choice') await choose(p, v.options[v.options.length - 1].id); else await until(p, v => v.mode !== 'line' && v.mode !== 'chapter' && v.mode !== 'closeup', 'Elisa bis K08'); }
  await p.keyboard.press('2'); await p.waitForTimeout(300); await shot(p, '2-17-elisa-grundspur-lupe-verfuegbar');
  const lupe = (await view(p)).examine.spots.findIndex(s => s.id === 'lupe'); await p.keyboard.press(String(lupe + 1)); await p.waitForTimeout(300);
  await shot(p, '2-18-elisa-lupe-zusatzdetail');
  await p.context().close();
}

// ---------- Block 3: Desktop/Mobil, Tastatur, reduzierte Bewegung, Gesichter ----------
if (!only || only === '3') {
  for (const [w, h] of [[390, 844], [320, 640]]) {
    const p = await session({ width: w, height: h }, { scale: 2, touch: true });
    await until(p, v => v.mode === 'choice', 'I03'); await shot(p, `3-${w}-01-auswahl`);
    await choose(p, 'held-toreador');
    await until(p, v => v.mode === 'choice' && v.at.startsWith('K02'), 'K02'); await shot(p, `3-${w}-02-romy-wahl`); await choose(p, 'zweck');
    await until(p, v => v.at.startsWith('K04') && v.stage.cast.length === 3 && v.mode === 'line', 'K04'); await shot(p, `3-${w}-03-vorplatz`);
    for (let i = 0; i < 14; i++) { const v = await view(p); if (v.mode === 'examine') break; if (v.mode === 'choice') await choose(p, v.options.find(o => o.id === 'absicht')?.id ?? v.options[0].id); else await until(p, v => !['line', 'chapter', 'closeup'].includes(v.mode), 'bis K08'); }
    await shot(p, `3-${w}-04-betrachtung`);
    await p.context().close();
  }
  // Nur Tastatur und reduzierte Bewegung, ganzer Durchlauf bis zum Kapitelende.
  const p = await session(desk, { reduced: true });
  await p.keyboard.press('Tab');
  for (let i = 0; i < 260; i++) {
    const v = await view(p);
    if (v.mode === 'end') break;
    if (['line', 'chapter', 'closeup', 'reveal'].includes(v.mode)) await p.keyboard.press('Space');
    else if (v.mode === 'choice') await p.keyboard.press('1');
    else if (v.mode === 'examine') { const n = v.examine.spots.findIndex(s => !s.done); if (n >= 0) await p.keyboard.press(String(n + 1)); else { await p.keyboard.press('Tab'); const label = await p.evaluate(() => document.activeElement?.textContent); if (/Befund/.test(label ?? '')) await p.keyboard.press('Enter'); else { for (let k = 0; k < 12; k++) { await p.keyboard.press('Tab'); if (/Befund/.test(await p.evaluate(() => document.activeElement?.textContent ?? ''))) break; } await p.keyboard.press('Enter'); } } }
    else if (v.mode === 'check') await p.keyboard.press('Enter');
    await p.waitForTimeout(120);
    if (v.mode === 'reveal') { await shot(p, '3-desk-05-reveal-reduziert'); }
  }
  const last = await view(p); if (last.mode !== 'end') problems.push('Tastaturdurchlauf endete bei ' + last.at);
  await shot(p, '3-desk-06-ende-nur-tastatur');
  await p.context().close();
}

await browser.close();
console.log(problems.length ? 'BEFUNDE:\n- ' + problems.join('\n- ') : 'Keine Befunde.');
process.exitCode = problems.length ? 1 : 0;
