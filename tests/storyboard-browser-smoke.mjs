/**
 * Browser tour of the SL preparation (Storyboard) against the isolated --spieltisch-release fixture.
 * Replaces story-browser-smoke.mjs and preparation-guide-browser.mjs, which drove the classic preparation view that was
 * retired on 29.11.2026. Synthetic data only; this script must never point at production or an external hostname.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const { chromium } = await import(process.env.CVK_PLAYWRIGHT_MODULE || "playwright");

const base = process.env.CVK_TEST_URL || "http://127.0.0.1:8820";
const parsedBase = new URL(base);
assert.equal(parsedBase.hostname, "127.0.0.1", "Browser tour must stay on 127.0.0.1");
assert.ok(["8820", "8822", "8824"].includes(parsedBase.port), "Browser tour uses only the isolated SL/player fixture");
const dir = "artifacts/storyboard-browser-smoke";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CVK_BROWSER_CHANNEL ? { channel: process.env.CVK_BROWSER_CHANNEL } : {}) });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "de-DE" });
const page = await context.newPage();
page.setDefaultTimeout(20000);
const tag = crypto.randomUUID().slice(0, 8);
const bookTitle = "SYNTHETISCH – Buch " + tag, eveningTitle = "SYNTHETISCH – Abend " + tag;
const sceneA = "SYNTHETISCH – Kaserne " + tag, sceneB = "SYNTHETISCH – Taberna " + tag, sceneC = "SYNTHETISCH – Netzknoten " + tag;
let phase = "login";
const screenshot = async name => page.screenshot({ path: dir + "/" + name + ".png", fullPage: true });
const api = async (path, method = "GET", data) => {
  const response = await context.request.fetch(base + path, { method, ...(data ? { data } : {}), headers: { Origin: base } });
  let body = {};
  try { body = await response.json(); } catch { /* not every answer is JSON */ }
  return { status: response.status(), body };
};
async function until(label, read, predicate) {
  const end = Date.now() + 20000;
  let last;
  while (Date.now() < end) { last = await read(); if (predicate(last)) return last; await page.waitForTimeout(250); }
  throw new Error("Not stored in time: " + label + " · last " + JSON.stringify(last).slice(0, 600));
}
const param = name => new URL(page.url()).searchParams.get(name);
const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const confirm = async () => { const dialog = page.getByRole("alertdialog"); await dialog.getByRole("button", { name: "Bestätigen" }).click(); await dialog.waitFor({ state: "hidden" }); };

try {
  assert.equal((await api("/api/auth/login", "POST", { email: "command-gm@example.invalid", password: "ChroniPlay-Demo-2036!" })).status, 200, "Synthetic GM login must work");
  phase = "location fixture";
  const taberna = await api("/api/locations/migrate", "POST", { placeId: "place.electric-taberna" });
  assert.equal(taberna.status, 200, JSON.stringify(taberna.body));

  phase = "module navigation to the Storyboard";
  await page.goto(base + "/sl/command-center", { waitUntil: "domcontentloaded" });
  const modules = page.getByRole("navigation", { name: "Verwaltungsbereiche" });
  await modules.getByRole("button", { name: /Spieler & Charaktere/ }).waitFor({ timeout: 15000 });
  await modules.getByRole("button", { name: /Spielabende & Szenen/ }).click();
  await page.getByRole("heading", { name: "Bücher und Kampagnen", exact: true }).waitFor();
  assert.equal(await page.getByText(/Klassische (Ansicht|Vorbereitungsansicht)/).count(), 0, "The classic view is gone");

  phase = "EP-Abrechnung is its own module, not on the Chronik";
  assert.equal(await page.getByRole("region", { name: "Erfahrungspunkte nach Spielabenden" }).count(), 0, "No EP block on the Chronik");
  await page.getByRole("navigation", { name: "Modul" }).getByRole("button", { name: "Übersicht" }).click();
  await modules.getByRole("button", { name: /EP-Abrechnung/ }).click();
  await page.getByRole("heading", { name: "Erfahrungspunkte abrechnen" }).waitFor();

  phase = "old classic link opens the Storyboard";
  await page.goto(base + "/sl/command-center?bereich=sitzung&ansicht=klassisch", { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Bücher und Kampagnen", exact: true }).waitFor();

  phase = "new book opens the Buch-Akte dialog with the title";
  await page.getByRole("button", { name: "Neues Buch", exact: true }).click();
  await page.waitForFunction(() => new URLSearchParams(location.search).has("buch"));
  const bookId = param("buch");
  const bookDialog = page.getByRole("dialog", { name: "Buch bearbeiten" });
  await bookDialog.waitFor();
  const bookTitleField = bookDialog.getByRole("textbox", { name: "Titel des Buchs" });
  await bookTitleField.fill(bookTitle); await bookTitleField.press("Enter");
  await until("book title", () => api("/api/command-center/story?id=" + bookId), r => r.body.story?.title === bookTitle);

  phase = "Buch-Akte: summary and secrets";
  const summary = bookDialog.getByRole("region", { name: "Kurzbeschreibung" });
  await summary.getByRole("button", { name: "Ergänzen" }).click();
  await summary.getByLabel("Kurzbeschreibung").fill("Kurzbeschreibung " + tag);
  await summary.getByRole("button", { name: "Speichern" }).click();
  const secrets = bookDialog.getByRole("region", { name: "Geheimnisse" });
  await secrets.getByRole("button", { name: "Schreiben" }).click();
  await secrets.getByRole("button", { name: "HTML-Quelltext", exact: true }).click();
  await secrets.getByRole("textbox", { name: "Geheimnisse HTML" }).fill("<p>PRIVATE_BOOK_SECRET " + tag + "</p>");
  await secrets.getByRole("button", { name: "Speichern" }).click();
  const story = await until("Buch-Akte", () => api("/api/command-center/story?id=" + bookId), r => r.body.story?.summary === "Kurzbeschreibung " + tag && r.body.story.sections.secrets.includes("PRIVATE_BOOK_SECRET"));
  assert.equal(story.body.story.status, "draft");
  await screenshot("buch-akte-desktop");
  await bookDialog.getByRole("button", { name: "Fertig" }).click();
  await bookDialog.waitFor({ state: "hidden" });
  await page.locator("header").filter({ has: page.locator("#sb-book") }).getByText("Kurzbeschreibung " + tag).waitFor();
  await page.getByRole("button", { name: "Buch bearbeiten" }).waitFor();

  phase = "book level: no timeline, explained list, no threads";
  const views = page.getByRole("tablist", { name: /Ansicht wählen/ });
  assert.equal(await views.getByRole("tab", { name: "Zeitlinie" }).count(), 0, "The timeline is gone");
  await views.getByRole("tab", { name: "Liste" }).click();
  await page.getByRole("heading", { name: "Alle Szenen auf einen Blick" }).waitFor();
  await views.getByRole("tab", { name: "Spielabende" }).click();
  assert.equal(await page.getByRole("heading", { name: /Handlungsstränge in diesem Buch/ }).count(), 0, "Threads moved to the evening");

  phase = "Chronik: book card with summary, next evening, card tools";
  await page.getByRole("navigation", { name: "Gliederung der Geschichte" }).getByRole("button", { name: "Chronik" }).click();
  const card = page.getByRole("button", { name: "Buch öffnen: " + bookTitle });
  await card.getByText("Kurzbeschreibung " + tag).waitFor();
  await page.getByRole("button", { name: "Archivieren: " + bookTitle }).waitFor();
  await page.getByRole("button", { name: "Löschen: " + bookTitle }).waitFor();
  assert.equal(await page.locator("ol[aria-label^='Geführte Vorbereitung']").count(), 0, "The guide is folded by default");
  const workRow = page.getByRole("region", { name: "Arbeitsebene" });
  await workRow.getByRole("button", { name: "Neuer Handlungsstrang" }).waitFor();
  assert.equal(await page.locator("summary").filter({ hasText: /^Archiv/ }).count(), 0, "The archive sits behind the menu");
  await card.click();
  await page.waitForFunction(id => new URLSearchParams(location.search).get("buch") === id, bookId);

  phase = "new evening, plan, status and central places";
  await page.getByRole("button", { name: "Neuer Spielabend", exact: true }).click();
  await page.waitForFunction(() => new URLSearchParams(location.search).has("abend"));
  const eveningId = param("abend");
  const eveningTitleField = page.getByRole("textbox", { name: "Titel des Spielabends" });
  // Every change is saved version-protected; like a person, the tour waits for the confirmation before the next change.
  const saved = text => page.getByRole("status").filter({ hasText: text }).first().waitFor();
  await eveningTitleField.fill(eveningTitle); await eveningTitleField.press("Enter");
  await saved("Titel des Spielabends gespeichert.");
  const threadShelf = page.getByRole("region", { name: /Handlungsstränge in diesem Buch/ });
  await threadShelf.getByRole("button", { name: "Hauptstrang" }).waitFor();
  await threadShelf.getByRole("button", { name: "Nebenstrang" }).waitFor();

  phase = "thread page: profile, strand menu and creation form";
  await threadShelf.getByRole("button", { name: "Nebenstrang" }).click();
  await page.waitForFunction(() => new URLSearchParams(location.search).has("strang"));
  const threadId = param("strang");
  const profile = page.getByRole("region", { name: "Steckbrief des Strangs" });
  await profile.getByText("Eine Nebenquest für Abwechslung").waitFor();
  await page.getByRole("textbox", { name: "Titel des Handlungsstrangs" }).fill("Strang " + tag);
  await page.getByRole("button", { name: "Faden hinzufügen" }).or(page.locator("summary[aria-label='Faden hinzufügen']")).first().click();
  await page.getByRole("menuitem", { name: /^Hinweis/ }).click();
  const strandForm = page.getByRole("form", { name: "Neu: Hinweis" });
  await strandForm.getByLabel("Titel").fill("Blutspur " + tag);
  await strandForm.getByRole("button", { name: "Anlegen" }).click();
  await until("thread with clue", () => api("/api/command-center/threads?id=" + threadId), r => r.body.thread?.document.title === "Strang " + tag && r.body.thread.document.strands.some(strand => strand.kind === "clue" && strand.title === "Blutspur " + tag));
  await page.goto(base + "/sl/command-center?bereich=sitzung&buch=" + bookId + "&abend=" + eveningId, { waitUntil: "domcontentloaded" });
  await page.getByRole("textbox", { name: "Titel des Spielabends" }).waitFor();
  phase = "Szene 00: welcome at the table";
  await page.getByRole("button", { name: "Szene 00 öffnen: Begrüßung am Tisch" }).click();
  const welcomeDialog = page.getByRole("dialog", { name: "Begrüßung am Tisch" });
  await welcomeDialog.getByText("Erscheint am Tisch für alle Mitspielenden").waitFor();
  await welcomeDialog.getByLabel("Überschrift").fill("Willkommen " + tag);
  await welcomeDialog.getByRole("button", { name: "Speichern" }).click();
  await welcomeDialog.waitFor({ state: "hidden" });
  await until("welcome saved", () => api("/api/command-center/welcome?sessionId=" + eveningId), r => r.body.welcome?.document.title === "Willkommen " + tag);
  await page.getByRole("button", { name: "Szene 00 öffnen: Begrüßung am Tisch" }).getByText("Willkommen " + tag).waitFor();
  const plan = page.getByRole("region", { name: "Für diesen Abend geplant" });
  await plan.getByRole("button", { name: "Ergänzen" }).click();
  await plan.getByLabel("Für diesen Abend geplant").fill("Ankunft und Gespräch " + tag);
  await plan.getByRole("button", { name: "Speichern" }).click();
  await saved("Kurzüberblick gespeichert.");
  await page.getByLabel("Stand des Abends").selectOption("ready");
  await saved("Stand des Spielabends gespeichert.");
  await page.locator("summary").filter({ hasText: "Zentrale Orte des Abends" }).click();
  await page.getByRole("group", { name: "Zentrale Orte" }).getByRole("checkbox", { name: /Electric Taberna/ }).first().check();
  await saved("Zentrale Orte gespeichert.");
  await until("evening", () => api("/api/command-center/preparation?id=" + eveningId), r => {
    const d = r.body.session?.document;
    return d && d.title === eveningTitle && d.summary === "Ankunft und Gespräch " + tag && d.status === "ready" && d.placeIds.length === 1 && d.storyIds.includes(bookId);
  });

  phase = "two scenes from the idea card";
  for (const title of [sceneA, sceneB]) {
    await page.getByLabel("Titel der neuen Szene").fill(title);
    await page.getByRole("button", { name: "Szene anlegen", exact: true }).click();
    await page.getByRole("button", { name: new RegExp("öffnen: " + title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$") }).waitFor();
  }
  const twoScenes = await until("scenes in evening", () => api("/api/command-center/preparation?id=" + eveningId), r => r.body.session?.document.sceneIds.length === 2);
  const [idA, idB] = twoScenes.body.session.document.sceneIds;
  // Narration added like an older scene; reading and play must stay separate from preparation.
  const stored = (await api("/api/command-center/scenes?id=" + idA)).body.scene;
  assert.equal((await api("/api/command-center/scenes", "POST", { action: "save", id: idA, version: stored.version, document: { ...stored.document, narration: "cvk-html-v1:<p>Versiegelte Order " + tag + "</p>" } })).status, 200);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Szene 1 öffnen: " + sceneA }).waitFor();
  await screenshot("abend-desktop");
  phase = "scene card: Kurzinfo window";
  const firstCard = page.locator("li").filter({ has: page.getByRole("button", { name: "Szene 1 öffnen: " + sceneA }) });
  await firstCard.getByRole("button", { name: "Kurzinfo" }).click();
  const info = page.getByRole("dialog", { name: sceneA });
  await info.getByText("Versiegelte Order").waitFor();
  await info.getByRole("button", { name: "Schließen", exact: true }).click();
  await info.waitFor({ state: "hidden" });

  phase = "thread page: assign a scene by menu";
  await page.goto(base + "/sl/command-center?bereich=sitzung&buch=" + bookId + "&abend=" + eveningId + "&strang=" + threadId, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Szene zuordnen").selectOption({ label: sceneB });
  await until("scene joins thread", () => api("/api/command-center/scenes?id=" + idB), r => !!r.body.scene?.document.board?.threads?.includes(threadId));
  await page.getByRole("region", { name: /Szenen in diesem Strang/ }).getByRole("button", { name: sceneB, exact: true }).waitFor();
  await page.goto(base + "/sl/command-center?bereich=sitzung&buch=" + bookId + "&abend=" + eveningId, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Szene 1 öffnen: " + sceneA }).waitFor();

  phase = "reorder scenes";
  await page.getByRole("button", { name: sceneA + " nach hinten", exact: true }).click();
  await until("order", () => api("/api/command-center/preparation?id=" + eveningId), r => r.body.session?.document.sceneIds[0] === idB);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Szene 1 öffnen: " + sceneB }).waitFor();

  phase = "interactive network: drag, connect, unlink, new node";
  const viewTabs = page.getByRole("tablist", { name: /Ansicht wählen/ });
  await viewTabs.getByRole("tab", { name: "Handlungsnetz" }).click();
  const net = page.getByRole("region", { name: "Handlungsnetz" });
  const nodeA = net.locator(`[data-node="${idA}"]`), nodeB = net.locator(`[data-node="${idB}"]`);
  await nodeA.waitFor();
  await page.waitForTimeout(800);
  const boxA = await nodeA.boundingBox();
  await page.mouse.move(boxA.x + 60, boxA.y + 40); await page.mouse.down();
  await page.mouse.move(boxA.x + 60, boxA.y + 260, { steps: 10 }); await page.mouse.up();
  await until("Netzplan saved", () => api("/api/command-center/layout?scope=" + eveningId), r => (r.body.layout?.nodes?.[idA]?.y || 0) >= 150);
  // The mouse does not scroll while dragging: bring the whole net into view first, like a person would.
  await net.locator("[aria-label='Netz – seitlich verschiebbar']").evaluate(el => el.scrollIntoView({ block: "start" }));
  const handle = await nodeB.locator("[data-handle]").boundingBox(), target = await nodeA.boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await page.mouse.down();
  await page.mouse.move(target.x + 90, target.y + 50, { steps: 12 }); await page.mouse.up();
  await until("connection drawn", () => api("/api/command-center/scenes?id=" + idB), r => !!r.body.scene?.document.board?.links?.some(link => link.to === idA));
  await net.locator("path[class*='edgeHit']").first().dispatchEvent("click");
  await net.getByRole("button", { name: "Verbindung lösen" }).click();
  await until("connection removed", () => api("/api/command-center/scenes?id=" + idB), r => !(r.body.scene?.document.board?.links || []).length);
  await net.getByLabel("Neuer Knoten").fill(sceneC);
  await net.getByRole("button", { name: "Knoten anlegen" }).click();
  const withNode = await until("node joins the evening", () => api("/api/command-center/preparation?id=" + eveningId), r => r.body.session?.document.sceneIds.length === 3);
  const idC = withNode.body.session.document.sceneIds[2];
  await until("new node placed", () => api("/api/command-center/layout?scope=" + eveningId), r => !!r.body.layout?.nodes?.[idC]);
  await screenshot("netz-desktop");
  await viewTabs.getByRole("tab", { name: "Karten" }).click();
  await page.getByRole("button", { name: "Szene 1 öffnen: " + sceneB }).waitFor();

  phase = "open scene, step through, back to the evening";
  await page.getByRole("button", { name: "Szene 1 öffnen: " + sceneB }).click();
  // The address changes at once; the scene loads right after. Like a person, act only on what is shown.
  const showing = async (id, title) => {
    await page.waitForFunction(id => new URLSearchParams(location.search).get("szene") === id, id);
    await page.waitForFunction(title => document.querySelector("textarea#sb-scene")?.value === title, title);
  };
  await showing(idB, sceneB);
  await page.getByRole("button", { name: "Nächste Szene" }).click();
  await showing(idA, sceneA);
  await page.goBack(); await showing(idB, sceneB);
  await page.goForward(); await showing(idA, sceneA);
  // Regression (29.11.2026): "back" while the next scene is still loading must not leave another scene open.
  await page.getByRole("button", { name: "Vorherige Szene" }).click();
  await page.goBack();
  await page.waitForTimeout(2500);
  const shown = await page.evaluate(() => ({ id: new URLSearchParams(location.search).get("szene"), title: document.querySelector("textarea#sb-scene")?.value }));
  assert.equal(shown.title, shown.id === idA ? sceneA : sceneB, "Address and open scene agree after a quick back");
  await showing(idA, sceneA);

  phase = "take a scene out of the evening";
  await page.locator("summary[aria-label='Weitere Aktionen']").click();
  await page.getByRole("menuitem", { name: "Aus dem Spielabend nehmen" }).click();
  await confirm();
  const outside = await until("unlinked scene", () => api("/api/command-center/scenes?id=" + idA), r => r.body.scene && !r.body.scene.document.sessionIds.includes(eveningId));
  assert.ok(outside.body.scene.document.narration.includes("Versiegelte Order"), "Taking a scene out keeps its content");
  await until("evening without scene", () => api("/api/command-center/preparation?id=" + eveningId), r => !r.body.session.document.sceneIds.includes(idA));
  await page.getByRole("navigation", { name: "Gliederung der Geschichte" }).getByRole("button", { name: eveningTitle }).click();
  await page.getByRole("region", { name: "Ideenablage" }).getByText(sceneA, { exact: true }).waitFor();
  const scene = (await api("/api/command-center/scenes?id=" + idB)).body.scene;
  assert.deepEqual(scene.state.runs, [], "Preparation may not start a run");
  assert.deepEqual(scene.state.publications, [], "Preparation may not publish player content");

  phase = "responsive desktop, CSS zoom and phone";
  assert.ok(await fits(), "Evening fits at 1440");
  await page.evaluate(() => { document.documentElement.style.zoom = "125%"; });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 20), "Evening fits at approximate CSS zoom 125%");
  await page.evaluate(() => { document.documentElement.style.zoom = ""; });
  await page.setViewportSize({ width: 390, height: 844 });
  const boardFits = () => page.evaluate(() => { const b = document.querySelector("[data-level]"); return !!b && [...b.children].every(c => c.getBoundingClientRect().right <= b.getBoundingClientRect().right + 1); });
  for (const [label, url] of [["Abend", "&buch=" + bookId + "&abend=" + eveningId], ["Buch", "&buch=" + bookId], ["Chronik", ""], ["Szene", "&buch=" + bookId + "&abend=" + eveningId + "&szene=" + idB]]) {
    await page.goto(base + "/sl/command-center?bereich=sitzung" + url, { waitUntil: "domcontentloaded" });
    await page.locator("[data-level]").waitFor();
    await page.waitForTimeout(400);
    assert.ok(await fits(), label + " does not overflow the phone width");
    assert.ok(await boardFits(), label + ": no Storyboard part is wider than the board");
    await screenshot("mobil-390-" + label.toLowerCase());
  }
  await page.setViewportSize({ width: 1440, height: 1000 });

  phase = "privacy for anonymous visitors and players";
  const anonymous = await browser.newContext();
  for (const route of ["preparation?id=" + eveningId, "scenes?id=" + idB, "story?id=" + bookId]) {
    assert.ok([401, 403].includes((await anonymous.request.get(base + "/api/command-center/" + route)).status()), "Not signed in: " + route);
  }
  await anonymous.close();
  const player = await browser.newContext();
  assert.equal((await player.request.post(base + "/api/auth/login", { headers: { Origin: base }, data: { email: "command-a@example.invalid", password: "ChroniPlay-Demo-2036!" } })).status(), 200);
  for (const route of ["preparation?id=" + eveningId, "scenes?id=" + idA, "story?id=" + bookId]) {
    assert.equal((await player.request.get(base + "/api/command-center/" + route)).status(), 403, "Players cannot read SL preparation: " + route);
  }
  const playerScenes = await (await player.request.get(base + "/api/session-scenes")).text();
  assert.ok(!playerScenes.includes("Versiegelte Order") && !playerScenes.includes("PRIVATE_BOOK_SECRET") && !playerScenes.includes(sceneA), "Unpublished preparation stays private");
  await player.close();

  phase = "archive the evening, cancel and confirm deletion";
  await page.goto(base + "/sl/command-center?bereich=sitzung&buch=" + bookId + "&abend=" + eveningId, { waitUntil: "domcontentloaded" });
  await page.locator("summary[aria-label='Weitere Aktionen zum Spielabend']").click();
  await page.getByRole("menuitem", { name: "Spielabend archivieren" }).click();
  await confirm();
  await until("archived evening", () => api("/api/command-center/preparation?id=" + eveningId), r => r.body.session?.document.status === "archived");
  await page.getByRole("navigation", { name: "Gliederung der Geschichte" }).getByRole("button", { name: "Chronik" }).click();
  await page.locator("summary[aria-label='Weitere Aktionen zur Chronik']").click();
  await page.getByRole("menuitem", { name: /Archiv öffnen/ }).click();
  await page.getByRole("dialog", { name: "Archiv" }).waitFor();
  await page.getByRole("tab", { name: /Spielabende/ }).click();
  const archived = page.getByRole("tabpanel", { name: "Archivierte Spielabende" }).getByRole("listitem").filter({ hasText: eveningTitle });
  await archived.waitFor();
  await archived.getByRole("button", { name: "Endgültig löschen" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByText(/endgültig löschen\? Das lässt sich nicht rückgängig machen/).waitFor();
  await page.waitForFunction(() => { const box = document.querySelector('[role="alertdialog"]'); return box && Number(getComputedStyle(box).opacity) >= 0.99; });
  await screenshot("loeschen-bestaetigen");
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  assert.equal((await api("/api/command-center/preparation?id=" + eveningId)).status, 200, "Cancel keeps the evening");
  await archived.getByRole("button", { name: "Wiederherstellen" }).click();
  await until("restored evening", () => api("/api/command-center/preparation?id=" + eveningId), r => r.body.session?.document.status === "draft");
  await page.goto(base + "/sl/command-center?bereich=sitzung&buch=" + bookId + "&abend=" + eveningId, { waitUntil: "domcontentloaded" });
  await page.locator("summary[aria-label='Weitere Aktionen zum Spielabend']").click();
  await page.getByRole("menuitem", { name: "Spielabend archivieren" }).click();
  await confirm();
  await until("archived again", () => api("/api/command-center/preparation?id=" + eveningId), r => r.body.session?.document.status === "archived");
  await page.getByRole("navigation", { name: "Gliederung der Geschichte" }).getByRole("button", { name: "Chronik" }).click();
  await page.locator("summary[aria-label='Weitere Aktionen zur Chronik']").click();
  await page.getByRole("menuitem", { name: /Archiv öffnen/ }).click();
  await page.getByRole("dialog", { name: "Archiv" }).waitFor();
  await page.getByRole("tab", { name: /Spielabende/ }).click();
  await archived.getByRole("button", { name: "Endgültig löschen" }).click();
  await confirm();
  await until("deleted evening", () => api("/api/command-center/preparation?id=" + eveningId), r => r.status === 404);

  console.log("PASS: Storyboard tour → EP module → Buch-Akte → evening plan/status/places → scenes, order, step, take out → responsive (1440, CSS 125%, 390) → privacy → archive/restore/delete.");
  console.log("NOTE: 125% simulated using CSS zoom, not native browser zoom.");
} catch (error) {
  console.error("FAIL storyboard browser tour at phase: " + phase, error);
  try { await screenshot("failure-" + phase.replace(/[^a-z0-9-]/gi, "-").toLowerCase()); } catch { /* screenshot is best effort */ }
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
