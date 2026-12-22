// Prüft catalog-enrichment.json gegen catalog/*.json und merchants.json.
// Aufruf: node validate-enrichment.mjs   (Exit-Code 1 bei Fehlern)
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const json = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (v, min = 1) => typeof v === "string" && v.trim().length >= min;

const items = readdirSync(join(root, "catalog")).filter((f) => f.endsWith(".json")).flatMap((f) => json(`catalog/${f}`));
const byId = new Map(items.map((i) => [i.id, i]));
const enrichment = json("catalog-enrichment.json");
const merchants = json("merchants.json");

const KEYS = ["itemId", "acquisition", "valuation", "distinctUseKey", "distinctUseNote", "weaponTemplate"].sort().join();
const WT_KEYS = ["status", "weaponType", "concealmentClass", "rangeMeters", "ratePerTurn", "capacity", "ammoGroup", "note", "sourceStatus"].sort().join();
const ACQ = new Set(["tradable", "narrative-only", "currency"]);
const VAL = new Set(["priced", "unpriced", "no-market"]);
const FIREARM_AMMO = new Set(["handgun", "revolver", "rifle", "shotgun", "assault"]);
const OTHER_AMMO = new Set(["blank", "signal", "crossbow", "arrow"]);

if (!Array.isArray(enrichment)) { console.error("catalog-enrichment.json: kein Array"); process.exit(1); }
const seen = new Map();
for (const e of enrichment) {
  const at = `enrichment:${e.itemId}`;
  if (Object.keys(e).sort().join() !== KEYS) err(`${at}: Felder weichen ab`);
  if (seen.has(e.itemId)) err(`${at}: doppelt`); seen.set(e.itemId, e);
  const it = byId.get(e.itemId);
  if (!it) { err(`${at}: kein Katalog-Item`); continue; }
  if (!ACQ.has(e.acquisition)) err(`${at}: acquisition ungültig`);
  if (!VAL.has(e.valuation)) err(`${at}: valuation ungültig`);
  const priced = it.price.minorUnits > 0;
  if ((e.valuation === "priced") !== priced) err(`${at}: valuation ${e.valuation} passt nicht zu minorUnits ${it.price.minorUnits}`);
  if (e.acquisition === "currency" && e.valuation !== "priced") err(`${at}: Zahlungsmittel braucht Nennwert (priced)`);
  if (e.acquisition === "tradable" && e.valuation === "no-market") err(`${at}: handelbar, aber ohne Markt – Widerspruch`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.distinctUseKey ?? "")) err(`${at}: distinctUseKey ungültig`);
  if (!str(e.distinctUseNote, 15)) err(`${at}: distinctUseNote fehlt/zu kurz`);

  const w = e.weaponTemplate, attack = !!it.combat?.attack;
  if (attack && !w) err(`${at}: Angriffswaffe ohne weaponTemplate`);
  if (w === null) continue;
  if (it.category !== "Waffe") err(`${at}: weaponTemplate außerhalb Kategorie Waffe`);
  if (Object.keys(w).sort().join() !== WT_KEYS) { err(`${at}: weaponTemplate-Felder weichen ab`); continue; }
  if (w.status !== "draft" || w.sourceStatus !== "editorial-unverified") err(`${at}: weaponTemplate muss draft/editorial-unverified sein`);
  if (!["T", "J", "M", "N"].includes(w.concealmentClass)) err(`${at}: concealmentClass ungültig`);
  if (!str(w.note, 20)) err(`${at}: note fehlt/zu kurz`);
  if (/\bV20\b|bestätigt|offiziell/i.test(w.note)) err(`${at}: note darf keine bestätigten Regelwerte behaupten`);
  const nul = (v) => v === null;
  if (w.weaponType === "MELEE") {
    if (!attack) err(`${at}: MELEE-Template ohne Angriffsentwurf`);
    if (![w.rangeMeters, w.ratePerTurn, w.capacity, w.ammoGroup].every(nul)) err(`${at}: Nahkampf braucht range/rate/capacity/ammo = null`);
  } else if (w.weaponType === "FIREARM") {
    if (!attack) err(`${at}: FIREARM-Template ohne Angriffsentwurf`);
    if (!isInt(w.rangeMeters, 1, 1000) || !isInt(w.ratePerTurn, 1, 10) || !isInt(w.capacity, 1, 100)) err(`${at}: Schusswaffe braucht ganzzahlige Reichweite 1–1000, Schussfolge 1–10, Kapazität 1–100`);
    if (!FIREARM_AMMO.has(w.ammoGroup)) err(`${at}: Schusswaffe braucht ammoGroup handgun/revolver/rifle/shotgun/assault`);
  } else if (w.weaponType === "OTHER") {
    if (!(nul(w.rangeMeters) || isInt(w.rangeMeters, 0, 1000))) err(`${at}: rangeMeters ungültig`);
    if (!(nul(w.ratePerTurn) || isInt(w.ratePerTurn, 1, 10))) err(`${at}: ratePerTurn ungültig`);
    if (!(nul(w.capacity) || isInt(w.capacity, 1, 100))) err(`${at}: capacity ungültig`);
    if (!(nul(w.ammoGroup) || OTHER_AMMO.has(w.ammoGroup))) err(`${at}: ammoGroup für OTHER ungültig`);
    if (!nul(w.capacity) && nul(w.ammoGroup)) err(`${at}: Kapazität ohne Munitionsgruppe`);
    if (!attack && !["Abwehrmittel", "Signal- & Schreckschusswaffen", "Wurfkörper"].includes(it.subcategory)) warn(`${at}: OTHER-Template ohne Angriff außerhalb Abwehr/Signal`);
  } else err(`${at}: weaponType ungültig`);
}
for (const id of byId.keys()) if (!seen.has(id)) err(`enrichment: ${id} fehlt`);

// Munitionsgruppen: jede verwendete Gruppe hat ein Munitions-Item mit Key ammo-<gruppe>
const keys = new Set(enrichment.map((e) => e.distinctUseKey));
for (const g of new Set(enrichment.map((e) => e.weaponTemplate?.ammoGroup).filter(Boolean))) if (!keys.has(`ammo-${g}`)) err(`Munitionsgruppe ${g} ohne Munitions-Item (ammo-${g})`);

// Händler: nur handelbare Items
for (const m of merchants) for (const id of m.catalogItemIds) { const a = seen.get(id)?.acquisition; if (a !== "tradable") err(`merchant:${m.id}: ${id} ist ${a}`); }

// Eigenständige Objektarten: Gruppen müssen eine gemeinsame Begründung tragen
const groups = new Map();
for (const e of enrichment) groups.set(e.distinctUseKey, [...(groups.get(e.distinctUseKey) ?? []), e]);
for (const [k, list] of groups) if (list.length > 1 && new Set(list.map((e) => e.distinctUseNote)).size !== 1) err(`distinctUseKey ${k}: Gruppe ohne einheitliche Begründung`);
const distinct = groups.size;
if (distinct < 500) err(`Nur ${distinct} eigenständige Objektarten (mindestens 500)`);

const count = (f) => enrichment.reduce((a, e) => ((a[f(e)] = (a[f(e)] ?? 0) + 1), a), {});
console.log(JSON.stringify({
  entries: enrichment.length, catalogItems: byId.size, distinctUseKeys: distinct,
  variantGroups: [...groups.values()].filter((l) => l.length > 1).length,
  itemsInVariantGroups: [...groups.values()].filter((l) => l.length > 1).reduce((s, l) => s + l.length, 0),
  acquisition: count((e) => e.acquisition), valuation: count((e) => e.valuation),
  weaponTemplates: count((e) => e.weaponTemplate?.weaponType ?? "none"),
  attackItemsWithTemplate: items.filter((i) => i.combat?.attack && seen.get(i.id)?.weaponTemplate).length,
  attackItems: items.filter((i) => i.combat?.attack).length,
  errors: errors.length, warnings: warnings.length,
}, null, 2));
if (warnings.length) console.log("\nWarnungen:\n- " + warnings.join("\n- "));
if (errors.length) { console.error("\nFehler:\n- " + errors.join("\n- ")); process.exit(1); }
console.log("\nOK: keine Fehler.");
