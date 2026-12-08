// Prüft catalog/*.json, asset-manifest.json und merchants.json gegen BRIEF.md und reference/.
// Aufruf: node validate.mjs   (Exit-Code 1 bei Fehlern; Warnungen brechen nicht ab)
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);
const read = (p) => readFileSync(join(root, p), "utf8");
const json = (p) => JSON.parse(read(p));

// --- Referenzwerte aus reference/ lesen (keine eigenen Kopien pflegen)
const inv = read("reference/inventory.ts");
const arr = (name) => {
  const m = inv.match(new RegExp(`export const ${name} = \\[([^\\]]*)\\]`));
  if (!m) throw Error(`reference/inventory.ts: ${name} nicht gefunden`);
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
};
const CATEGORIES = arr("inventoryCategories");
const BODY_SLOTS = arr("bodySlots");
const traits = read("reference/trait-ids.ts");
const objVals = (name) => {
  const m = traits.match(new RegExp(`${name} = Object\\.freeze\\(\\{([\\s\\S]*?)\\}`));
  if (!m) throw Error(`reference/trait-ids.ts: ${name} nicht gefunden`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
};
const ATTRIBUTES = new Set(objVals("W10_ATTRIBUTE_KEYS"));
const ABILITIES = new Set(objVals("W10_ABILITY_KEYS"));
// slotCategoryIssue aus reference/inventory-rules.ts nachgebildet
const WEARABLE = ["HEAD", "EYES", "TORSO", "OUTERWEAR", "GLOVES", "LEGS", "FEET", "ACCESSORY"];
const slotIssue = (cat, slot) => {
  if (!WEARABLE.includes(slot) || slot === "ACCESSORY") return false;
  if (["Kleidung", "Schutz / Rüstung"].includes(cat)) return false;
  if (slot === "EYES" && ["Werkzeug", "Elektronik", "Sonstiges"].includes(cat)) return false;
  return true;
};

const ITEM_KEYS = ["id", "name", "category", "subcategory", "description", "unitWeightGrams", "stackLimit", "slotCost", "price", "availability", "assetId", "equipmentSlots", "combat", "actions", "container", "tags"].sort().join();
const AVAIL = new Set(["common", "specialist", "restricted", "unique"]);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (v, min = 1) => typeof v === "string" && v.trim().length >= min;
const norm = (s) => s.toLocaleLowerCase("de").normalize("NFKD").replace(/[^a-z0-9äöüß]/g, "");

// --- Katalog
const items = [];
const files = readdirSync(join(root, "catalog")).filter((f) => f.endsWith(".json")).sort();
for (const f of files) {
  const data = json(`catalog/${f}`);
  if (!Array.isArray(data)) { err(`${f}: kein Array`); continue; }
  data.forEach((it) => items.push({ ...it, __file: f }));
}
const ids = new Map(), names = new Map(), descs = new Map();
for (const it of items) {
  const at = `${it.__file}:${it.id ?? "?"}`;
  const keys = Object.keys(it).filter((k) => k !== "__file").sort().join();
  if (keys !== ITEM_KEYS) err(`${at}: Felder weichen ab (${keys})`);
  if (!/^item\.[a-z0-9]+(-[a-z0-9]+)*$/.test(it.id ?? "")) err(`${at}: ungültige id`);
  if (ids.has(it.id)) err(`${at}: doppelte id`); ids.set(it.id, it);
  const n = norm(it.name ?? "");
  if (!str(it.name, 3)) err(`${at}: name fehlt`);
  else if (names.has(n)) err(`${at}: doppelter Name wie ${names.get(n)}`); else names.set(n, it.id);
  if (!CATEGORIES.includes(it.category)) err(`${at}: unbekannte Kategorie ${it.category}`);
  if (!str(it.subcategory, 3)) err(`${at}: subcategory fehlt`);
  if (!str(it.description, 80)) err(`${at}: description fehlt oder unter 80 Zeichen`);
  else { const d = norm(it.description); if (descs.has(d)) err(`${at}: identische Beschreibung wie ${descs.get(d)}`); descs.set(d, it.id); }
  if (!isInt(it.unitWeightGrams, 0, 100000000)) err(`${at}: unitWeightGrams ungültig`);
  if (!isInt(it.stackLimit, 1, 100000)) err(`${at}: stackLimit ungültig`);
  if (!isInt(it.slotCost, 1, 20)) err(`${at}: slotCost ungültig`);
  const p = it.price;
  if (!p || p.currency !== "EUR" || !isInt(p.minorUnits, 0, Number.MAX_SAFE_INTEGER) || p.status !== "draft" || !str(p.basis, 4) || Object.keys(p).length !== 4) err(`${at}: price ungültig`);
  if (!AVAIL.has(it.availability)) err(`${at}: availability ungültig`);
  if (it.assetId !== it.id) err(`${at}: assetId != id`);
  if (!Array.isArray(it.equipmentSlots)) err(`${at}: equipmentSlots kein Array`);
  else {
    if (new Set(it.equipmentSlots).size !== it.equipmentSlots.length) err(`${at}: doppelte equipmentSlots`);
    for (const s of it.equipmentSlots) {
      if (!BODY_SLOTS.includes(s)) err(`${at}: unbekannter BodySlot ${s}`);
      else if (slotIssue(it.category, s)) err(`${at}: ${s} laut slotCategoryIssue für ${it.category} unzulässig`);
    }
  }
  const c = it.combat;
  if (!c || typeof c !== "object") err(`${at}: combat fehlt`);
  else if (c.applicability === "not-applicable") { if (!str(c.reason, 10) || Object.keys(c).length !== 2) err(`${at}: combat not-applicable ungültig`); }
  else if (c.applicability === "draft") {
    if (!str(c.note, 5)) err(`${at}: combat.note fehlt`);
    if (c.attack || c.damage) {
      if (c.armor) err(`${at}: Waffe und Rüstung zugleich`);
      if (!ATTRIBUTES.has(c.attack?.attribute)) err(`${at}: Angriffsattribut ungültig`);
      if (!ABILITIES.has(c.attack?.ability)) err(`${at}: Angriffsfähigkeit ungültig`);
      if (!["bashing", "lethal", "aggravated"].includes(c.damage?.kind)) err(`${at}: damage.kind ungültig`);
      if (!["fixed", "strength"].includes(c.damage?.base)) err(`${at}: damage.base ungültig`);
      if (!isInt(c.damage?.dice, 0, 15)) err(`${at}: damage.dice ungültig`);
      if (c.damage?.base === "fixed" && c.damage.dice < 1) err(`${at}: feste Würfelzahl < 1`);
      if (c.damage?.kind === "aggravated") warn(`${at}: schwerer Schaden – SL-Entscheidung nötig`);
      if (it.category !== "Waffe") warn(`${at}: Angriffswerte außerhalb Kategorie Waffe`);
    } else if (c.armor) {
      if (!isInt(c.armor.value, 0, 10) || !isInt(c.armor.dexterityPenalty, -10, 0)) err(`${at}: armor-Werte ungültig`);
      if (it.category !== "Schutz / Rüstung") warn(`${at}: Rüstungswert außerhalb Schutz / Rüstung`);
    } else err(`${at}: combat draft ohne attack/armor`);
  } else err(`${at}: combat.applicability ungültig`);
  if (!Array.isArray(it.actions) || it.actions.length < 1) err(`${at}: actions leer`);
  else {
    const aid = new Set();
    for (const a of it.actions) {
      if (!/^[a-z0-9-]+$/.test(a.id ?? "") || aid.has(a.id)) err(`${at}: Aktions-id ungültig/doppelt ${a.id}`); aid.add(a.id);
      if (!str(a.label, 3) || !str(a.note, 5)) err(`${at}: Aktion ${a.id} ohne label/note`);
      if (a.kind === "check-draft") {
        if (!ATTRIBUTES.has(a.attribute)) err(`${at}: Aktion ${a.id} Attribut ${a.attribute} ungültig`);
        if (!ABILITIES.has(a.ability)) err(`${at}: Aktion ${a.id} Fähigkeit ${a.ability} ungültig`);
      } else if (a.kind === "narrative") {
        if (a.attribute !== undefined && !ATTRIBUTES.has(a.attribute)) err(`${at}: Aktion ${a.id} Attribut ungültig`);
        if (a.ability !== undefined && !ABILITIES.has(a.ability)) err(`${at}: Aktion ${a.id} Fähigkeit ungültig`);
      } else err(`${at}: Aktion ${a.id} kind ungültig`);
    }
  }
  if (it.container !== null) {
    const k = it.container;
    if (!k || !isInt(k.maxContentWeightGrams, 1, 100000000) || k.capacityStatus !== "draft" || !str(k.note, 5)) err(`${at}: container ungültig`);
    // Behälter sind in allen Kategorien zulässig (Codex-Entscheidung 2026-11-18); befüllbar => nie stapelbar.
    if (it.stackLimit !== 1) err(`${at}: befüllbarer Behälter braucht stackLimit 1 (ist ${it.stackLimit})`);
    if (/Trageprofil/.test(k?.note ?? "") && !/ändert keine bestätigten Slotprofile/.test(k.note)) err(`${at}: Behälternotiz darf kein Trageprofil gleichsetzen`);
  }
  if (it.subcategory === "Taschen & Behälter" && it.category !== "Sonstiges") err(`${at}: Taschen müssen Kategorie Sonstiges haben`);
  if (!Array.isArray(it.tags) || it.tags.length < 1 || it.tags.length > 20 || it.tags.some((t) => !str(t, 2)) || new Set(it.tags).size !== it.tags.length) err(`${at}: tags ungültig`);
  if (it.unitWeightGrams === 0) warn(`${at}: Gewicht 0 g`);
  if (it.slotCost > 4 && it.unitWeightGrams < 3000) warn(`${at}: hoher slotCost bei geringem Gewicht`);
}
if (items.length < 520) err(`Nur ${items.length} Items (mindestens 520 gefordert)`);

// --- Bildmanifest
const manifest = json("asset-manifest.json");
const MAN_KEYS = ["assetId", "itemId", "subject", "artDirection", "status", "source", "license", "path"].sort().join();
const perItem = new Map(), subjects = new Map();
if (!Array.isArray(manifest)) err("asset-manifest.json: kein Array");
else for (const a of manifest) {
  const at = `manifest:${a.assetId}`;
  if (Object.keys(a).sort().join() !== MAN_KEYS) err(`${at}: Felder weichen ab`);
  if (a.assetId !== a.itemId) err(`${at}: assetId != itemId`);
  if (!ids.has(a.itemId)) err(`${at}: kein passendes Item`);
  perItem.set(a.itemId, (perItem.get(a.itemId) ?? 0) + 1);
  if (a.status !== "planned" || a.source !== null || a.license !== null || a.path !== null) err(`${at}: muss planned mit source/license/path null sein`);
  if (!str(a.subject, 15) || !str(a.artDirection, 40)) err(`${at}: subject/artDirection fehlt`);
  const s = norm(a.subject ?? "");
  if (subjects.has(s)) err(`${at}: identisches Motiv wie ${subjects.get(s)}`); subjects.set(s, a.itemId);
}
for (const id of ids.keys()) if (perItem.get(id) !== 1) err(`manifest: ${id} hat ${perItem.get(id) ?? 0} Einträge statt genau 1`);

// --- Verbindlicher Bildstil (Nutzerentscheidung 2026-11-18) und stabile IDs
const art = json("art-direction.json");
if (art.status !== "confirmed-by-user" || !str(art.styleId)) err("art-direction.json: Stilentscheidung fehlt oder nicht bestätigt");
for (const a of Array.isArray(manifest) ? manifest : []) {
  const d = a.artDirection ?? "";
  if (!d.includes(`[Stil ${art.styleId}, verbindlich]`) || !/Plastisches/.test(d) || !/freigestellt/i.test(d) || !/Kein Icon/.test(d) || !/keine Icon-Sammlung/.test(d))
    err(`manifest:${a.assetId}: artDirection bestätigt den verbindlichen Stil (plastisches freigestelltes Einzelbild, keine Icons) nicht`);
}
const stable = json("stable-item-ids.json");
const stableIds = new Set();
for (const e of stable.ids ?? []) {
  if (stableIds.has(e.id)) err(`stable-item-ids: doppelt ${e.id}`); stableIds.add(e.id);
  if (!ids.has(e.id)) err(`stable-item-ids: eingefrorene ID ${e.id} fehlt im Katalog (nicht umbenennen/löschen)`);
  if (e.assetId !== e.id) err(`stable-item-ids: assetId != id bei ${e.id}`);
}
for (const id of ids.keys()) if (!stableIds.has(id)) err(`stable-item-ids: ${id} fehlt in der stabilen Liste (python build.py ausführen)`);
const prio = stable.imagePriority?.ids ?? [];
const bagIds = items.filter((i) => i.subcategory === "Taschen & Behälter").map((i) => i.id);
if (prio.length !== bagIds.length || bagIds.some((id) => !prio.includes(id))) err("stable-item-ids: imagePriority deckt nicht genau alle Taschen & Behälter ab");
if (stable.artStyle !== art.styleId) err("stable-item-ids: artStyle passt nicht zu art-direction.json");

// --- Händler
const merchants = json("merchants.json");
const MER_KEYS = ["id", "name", "role", "description", "status", "currency", "catalogItemIds", "buybackBasisPoints", "notes"].sort().join();
const covered = new Set(), mids = new Set();
if (!Array.isArray(merchants) || merchants.length < 8) err("merchants.json: mindestens 8 Händler gefordert");
for (const m of merchants ?? []) {
  const at = `merchant:${m.id}`;
  if (Object.keys(m).sort().join() !== MER_KEYS) err(`${at}: Felder weichen ab`);
  if (!/^merchant\.[a-z0-9-]+$/.test(m.id ?? "") || mids.has(m.id)) err(`${at}: id ungültig/doppelt`); mids.add(m.id);
  if (m.status !== "draft" || m.currency !== "EUR") err(`${at}: status/currency`);
  if (!isInt(m.buybackBasisPoints, 0, 10000)) err(`${at}: buybackBasisPoints ungültig`);
  if (!str(m.name) || !str(m.role) || !str(m.description, 30) || !str(m.notes, 10)) err(`${at}: Texte unvollständig`);
  if (!Array.isArray(m.catalogItemIds) || !m.catalogItemIds.length) err(`${at}: leeres Sortiment`);
  else {
    if (new Set(m.catalogItemIds).size !== m.catalogItemIds.length) err(`${at}: doppelte Item-IDs`);
    for (const id of m.catalogItemIds) { const it = ids.get(id); if (!it) err(`${at}: unbekannte Item-ID ${id}`); else covered.add(`${it.category}|${it.subcategory}`); }
  }
}
for (const required of ["Rost", "Kurator"]) if (!merchants.some((m) => m.name.includes(required))) err(`merchants: bestehender Name ${required} fehlt`);
const allSubs = new Set(items.map((i) => `${i.category}|${i.subcategory}`));
// Abdeckung nur für Untergruppen mit handelbaren Items; Erzählvorlagen und Zahlungsmittel sind keine Ladenware.
const enrichment = new Map(json("catalog-enrichment.json").map((e) => [e.itemId, e]));
const tradableSubs = new Set(items.filter((i) => enrichment.get(i.id)?.acquisition === "tradable").map((i) => `${i.category}|${i.subcategory}`));
for (const s of tradableSubs) if (!covered.has(s)) err(`merchants: Untergruppe ${s} mit handelbaren Items von keinem Händler abgedeckt`);
const narrativeOnlySubs = [...allSubs].filter((s) => !tradableSubs.has(s));
for (const m of merchants) for (const id of m.catalogItemIds) if (enrichment.get(id)?.acquisition !== "tradable") err(`merchant:${m.id}: ${id} ist nicht handelbar (${enrichment.get(id)?.acquisition})`);

// --- Bericht
const count = (key) => items.reduce((acc, i) => ((acc[i[key]] = (acc[i[key]] ?? 0) + 1), acc), {});
const summary = {
  items: items.length, files: files.length, categories: count("category"), subcategories: allSubs.size, subcategoriesWithoutTradableItems: narrativeOnlySubs,
  availability: count("availability"),
  combatDraftWeapons: items.filter((i) => i.combat?.attack).length,
  combatDraftArmor: items.filter((i) => i.combat?.armor).length,
  containers: items.filter((i) => i.container).length,
  manifestEntries: Array.isArray(manifest) ? manifest.length : 0,
  merchants: merchants.length,
  stableIds: stable.ids?.length ?? 0, imagePriorityBags: prio.length, artStyle: art.styleId,
  itemsWithoutMerchant: items.filter((i) => !merchants.some((m) => m.catalogItemIds.includes(i.id))).length,
  errors: errors.length, warnings: warnings.length,
};
console.log(JSON.stringify(summary, null, 2));
if (warnings.length) console.log("\nWarnungen:\n- " + warnings.join("\n- "));
if (errors.length) { console.error("\nFehler:\n- " + errors.join("\n- ")); process.exit(1); }
console.log("\nOK: keine Fehler.");
