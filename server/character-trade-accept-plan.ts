/** Internal transaction plan: atomic acceptance of an existing character trade
 * offer by its named recipient. Callers derive EVERY value from server-owned
 * database state (trade row, saved commerce_trade_items, records, accounts,
 * carries, memberships); nothing in AcceptTradeState may come from HTTP except
 * the recipient's choice of their own character and their request UUID/hash.
 *
 * Batch contract (one D1 batch = one transaction):
 *  - statement 0 is the trade status CAS offered -> accepted with a FRESH
 *    operation UUID and all preconditions. results[0].meta.changes===1 means
 *    applied; 0 means nothing was written (stale/cancelled/rejected/expired/
 *    foreign/duplicate). On 0 the caller reloads, and for a retry looks up the
 *    buyer receipt by (campaign_id, actor_id, client_request_id).
 *  - every later statement is guarded by "this trade is accepted with this
 *    operation UUID"; the last statement recomputes the complete end state and
 *    sets commerce_trades.integrity=0 on ANY deviation, so CHECK(integrity=1)
 *    rolls the whole batch back (also for writes silently ignored by triggers).
 *  - never re-send a plan object; rebuild with a fresh operation on retry. */
import type { CommerceStatement } from "./commerce-purchase-plan.ts";

type Param = CommerceStatement["params"][number];
export type AcceptEntry = {
  /** records.id of the seller's source item, exactly as saved in commerce_trade_items. */
  id: string;
  /** Current records.title / records.body / records.version of the source (must equal the saved snapshot). */
  title: string; body: string; revision: number;
  /** Offered quantity and source quantity, exactly as saved. */
  quantity: number; sourceQuantity: number;
  /** Saved preview JSON string, byte-identical to commerce_trade_items.preview. Its optional
   * imageFileId is the seller's explicit image consent for this entry. */
  preview: string;
};
export type AccountSnapshot = { id: string; version: number; balanceMinor: number };
export type AcceptTradeState = {
  campaignId: string;
  /** The accepting player = trade.recipientId. */
  actorId: string;
  /** Canonical ISO-8601 (Date#toISOString) server time. */
  now: string;
  trade: {
    id: string; expectedRevision: number; sellerId: string; sellerCharacterId: string; recipientId: string;
    rootItemId: string; priceMinor: number; createdAt: string; expiresAt: string;
  };
  seller: { characterRevision: number; carryRevision: number };
  /** Recipient's own active character, chosen at acceptance. */
  buyer: { characterId: string; characterRevision: number; carryRevision: number };
  entries: AcceptEntry[];
  /** Required exactly for a partial stack: fresh records id for the buyer's new item. */
  splitItemId?: string;
  /** Required exactly when priceMinor>0; must be omitted for gifts. */
  buyerAccount?: AccountSnapshot;
  /** Existing seller account, or {initialize:true,id} when the seller character has none yet (created at 0). */
  sellerAccount?: AccountSnapshot | { initialize: true; id: string };
  clientRequestId: string; requestHash: string;
  /** Two distinct receipt ids derived by the caller. */
  buyerReceiptId: string; sellerReceiptId: string;
};

const MONEY_MAX = 9_000_000_000_000, MAX_ENTRIES = 32, MAX_QUANTITY = 100000, HORIZON_MS = 7 * 24 * 3600 * 1000;
/** Mirrors domain/inventory.ts (checked by the test suite). */
export const tradeCategories = ["Waffe", "Schutz / Rüstung", "Werkzeug", "Medizin", "Elektronik", "Kleidung", "Schlüssel", "Dokument", "Verbrauchsgegenstand", "Sonstiges"] as const;
export const tradeStatuses = ["Mitgeführt", "Ausgerüstet", "Gelagert"] as const;
/** T3: the only source keys that may exist. weightKg (ambiguous legacy) and anything else is rejected. */
export const allowedSourceKeys = ["characterId", "category", "description", "quantity", "status", "imageFileId", "tags", "weaponProfile", "armorProfile", "slotCost", "unitWeightGrams", "catalogItemId", "container", "parentContainerId", "location", "bodySlot", "lifecycleStatus", "testData", "acquisition"] as const;
const IMAGE_MIME = ["image/jpeg", "image/png", "image/webp"];
/** D1 limits (developers.cloudflare.com/d1/platform/limits, per Codex brief 2026-11-19):
 * 100 bound parameters and 100000 SQL bytes per statement, 2 MB per bound string/row.
 * Every statement here has a FIXED parameter count independent of the package size;
 * per-entry data travels only inside a few bound JSON strings. */
export const D1_MAX_PARAMS = 100, D1_MAX_SQL_BYTES = 100000, D1_MAX_BOUND_BYTES = 2_000_000;
export const MAX_PACKAGE_BYTES = 750000;
const utf8Bytes = (text: string) => new TextEncoder().encode(text).length;

const fail = (message: string): never => { throw Error(message); };
function int(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) fail(`Ungültiger ganzzahliger Wert: ${label}.`);
  return value as number;
}
function id(value: unknown, label: string, prefix = ""): string {
  if (typeof value !== "string" || !value || value.length > 200 || !value.startsWith(prefix)) fail(`Ungültige Kennung: ${label}.`);
  return value as string;
}
function iso(value: unknown, label: string): number {
  const t = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(t) || new Date(t).toISOString() !== value) fail(`Kein kanonischer Zeitpunkt: ${label}.`);
  return t;
}
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
function parseObject(text: string, label: string) {
  let v: unknown; try { v = JSON.parse(text); } catch { fail(`Unlesbares JSON: ${label}.`); }
  if (!isObject(v)) fail(`Kein JSON-Objekt: ${label}.`);
  return v as Record<string, unknown>;
}

type Source = Record<string, unknown> & { quantity: number; parentContainerId?: string; container?: { maxContentWeightGrams: number }; imageFileId?: string };
/** Structural basics only (detailed zod validation stays in the service). */
function validateSource(entry: AcceptEntry, sellerCharacterId: string): Source {
  const b = parseObject(entry.body, "Quellgegenstand " + entry.id);
  const unknown = Object.keys(b).filter((k) => !(allowedSourceKeys as readonly string[]).includes(k));
  if (unknown.length) fail(`Nicht übertragbare Felder müssen vorher geprüft werden: ${unknown.sort().join(", ")}.`);
  if (b.characterId !== sellerCharacterId || b.lifecycleStatus !== "ACTIVE") fail("Quellgegenstand gehört nicht aktiv zum anbietenden Charakter.");
  if (b.quantity !== entry.sourceQuantity) fail("Quellmenge passt nicht zum Angebot.");
  if (!(tradeCategories as readonly unknown[]).includes(b.category) || !(tradeStatuses as readonly unknown[]).includes(b.status)) fail("Unbekannte Kategorie oder unbekannter Status.");
  if (b.location !== undefined && !["STORED", "BACKPACK", "BODY"].includes(b.location as string)) fail("Unbekannter Lagerort.");
  int(b.unitWeightGrams, 0, 100000000, "Stückgewicht");
  if (b.slotCost !== undefined) int(b.slotCost, 1, 20, "Platzbedarf");
  if (b.description !== undefined && (typeof b.description !== "string" || b.description.length > 10000)) fail("Ungültige Beschreibung.");
  if (b.tags !== undefined && (!Array.isArray(b.tags) || b.tags.length > 20 || b.tags.some((t) => typeof t !== "string" || t.length > 60))) fail("Ungültige Schlagworte.");
  for (const k of ["imageFileId", "catalogItemId", "parentContainerId", "bodySlot"] as const) if (b[k] !== undefined && (typeof b[k] !== "string" || !(b[k] as string) || (b[k] as string).length > 160)) fail(`Ungültiges Feld ${k}.`);
  for (const k of ["weaponProfile", "armorProfile", "acquisition"] as const) if (b[k] !== undefined && !isObject(b[k])) fail(`Ungültiges Feld ${k}.`);
  if (b.testData !== undefined && typeof b.testData !== "boolean") fail("Ungültiges Testkennzeichen.");
  if (b.container !== undefined) {
    if (!isObject(b.container) || Object.keys(b.container).join() !== "maxContentWeightGrams") fail("Ungültiges Behälterprofil.");
    int((b.container as Record<string, unknown>).maxContentWeightGrams, 1, 100000000, "Behältergrenze");
    if (b.quantity !== 1) fail("Behälter werden einzeln geführt.");
  }
  return b as Source;
}

/** Explicit field rebuild for the recipient. Never copies acquisition, unknown keys, gm data or source placement. */
function destinationBody(src: Source, o: { characterId: string; quantity: number; tradeId: string; sourceItemId: string; imageFileId?: string; parentContainerId?: string; root: boolean }) {
  const out: Record<string, unknown> = { characterId: o.characterId, category: src.category };
  if (src.description !== undefined) out.description = src.description;
  out.quantity = o.quantity;
  out.status = o.root ? "Gelagert" : "Mitgeführt";
  if (o.imageFileId) out.imageFileId = o.imageFileId;
  if (src.tags !== undefined) out.tags = src.tags;
  if (src.weaponProfile !== undefined) out.weaponProfile = src.weaponProfile;
  if (src.armorProfile !== undefined) out.armorProfile = src.armorProfile;
  if (src.slotCost !== undefined) out.slotCost = src.slotCost;
  out.unitWeightGrams = src.unitWeightGrams;
  if (src.catalogItemId !== undefined) out.catalogItemId = src.catalogItemId;
  if (src.container !== undefined) out.container = { maxContentWeightGrams: src.container.maxContentWeightGrams };
  if (!o.root) out.parentContainerId = o.parentContainerId;
  out.location = o.root ? "STORED" : "BACKPACK";
  out.lifecycleStatus = "ACTIVE";
  if (src.testData !== undefined) out.testData = src.testData;
  out.acquisition = { kind: "trade", tradeId: o.tradeId, sourceItemId: o.sourceItemId };
  return JSON.stringify(out);
}

const activeMember = "EXISTS(SELECT 1 FROM members m LEFT JOIN campaign_memberships cm ON cm.user_id=m.id AND cm.campaign_id=? WHERE m.id=? AND ((cm.status='active' AND cm.role IN ('player','campaign_owner','campaign_gm')) OR (cm.user_id IS NULL AND m.campaign_id=? AND m.status='active')))";
const activeCharacter = "EXISTS(SELECT 1 FROM records c JOIN entities e ON e.id=c.id AND e.campaign_id=c.campaign_id WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='charaktere' AND c.version=? AND coalesce(json_extract(c.body,'$.archived'),0)<>1 AND coalesce(json_extract(c.body,'$.lifecycleStatus'),'ACTIVE')<>'ARCHIVED' AND e.type='CHARACTER' AND e.owner_id=c.owner_id AND e.canon_status<>'GM_SECRET')";
const carryAt = "(EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=?) OR (?=0 AND NOT EXISTS(SELECT 1 FROM records WHERE id=?)))";
const parentOf = (alias: string) => `CASE WHEN json_valid(${alias}.body) THEN json_extract(${alias}.body,'$.parentContainerId') END`;

export function acceptTradePlan(s: AcceptTradeState) {
  // ---- identity, time and bounds ------------------------------------------------
  const t = s.trade;
  for (const [v, label] of [[s.campaignId, "Kampagne"], [s.actorId, "Käufer"], [t.id, "Angebot"], [t.sellerId, "Verkäufer"], [t.recipientId, "Empfänger"], [t.sellerCharacterId, "Verkäufercharakter"], [s.buyer.characterId, "Zielcharakter"], [s.clientRequestId, "Anfragekennung"], [s.requestHash, "Anfrageprüfsumme"], [s.buyerReceiptId, "Käuferbeleg"], [s.sellerReceiptId, "Verkäuferbeleg"]] as const) id(v, label);
  id(t.rootItemId, "Wurzelgegenstand", "item.");
  if (s.actorId !== t.recipientId || t.sellerId === t.recipientId) fail("Nur der benannte Empfänger kann annehmen.");
  if (s.buyer.characterId === t.sellerCharacterId) fail("Zielcharakter muss ein eigener Charakter des Empfängers sein.");
  if (s.buyerReceiptId === s.sellerReceiptId) fail("Zwei unterschiedliche Belegkennungen erforderlich.");
  const now = iso(s.now, "jetzt"), created = iso(t.createdAt, "Angebotsbeginn"), expires = iso(t.expiresAt, "Ablauf");
  if (!(created <= now && now < expires) || expires - created > HORIZON_MS) fail("Angebot ist nicht (mehr) annehmbar.");
  int(t.expectedRevision, 1, Number.MAX_SAFE_INTEGER, "Angebotsrevision");
  int(s.seller.characterRevision, 1, Number.MAX_SAFE_INTEGER, "Verkäufercharakterrevision");
  int(s.buyer.characterRevision, 1, Number.MAX_SAFE_INTEGER, "Käufercharakterrevision");
  int(s.seller.carryRevision, 0, Number.MAX_SAFE_INTEGER, "Verkäufer-Trageprofil");
  int(s.buyer.carryRevision, 0, Number.MAX_SAFE_INTEGER, "Käufer-Trageprofil");
  const price = int(t.priceMinor, 0, MONEY_MAX, "Preis");

  // ---- package shape (T2) -------------------------------------------------------
  if (!Array.isArray(s.entries) || s.entries.length < 1 || s.entries.length > MAX_ENTRIES) fail("Ungültiges Handelspaket.");
  // D1: one bound string must stay below 2 MB. The serialized package is bound (and
  // re-derived bodies/receipts are bounded by it), so cap it well below before any binding.
  if (utf8Bytes(JSON.stringify(s.entries)) > MAX_PACKAGE_BYTES) fail(`Das Handelspaket ist zu umfangreich (höchstens ${MAX_PACKAGE_BYTES} Bytes Gegenstandsdaten). Bitte die Tasche vor dem Angebot in kleinere Pakete aufteilen oder lange Beschreibungen kürzen.`);
  const ids = s.entries.map((e) => id(e.id, "Paketeintrag", "item."));
  if (new Set(ids).size !== ids.length) fail("Doppelter Paketeintrag.");
  const src = new Map<string, Source>(), consent = new Map<string, string | undefined>();
  for (const e of s.entries) {
    id(e.title, "Gegenstandsname"); if (e.title.length > 200) fail("Gegenstandsname zu lang.");
    int(e.revision, 1, Number.MAX_SAFE_INTEGER, "Gegenstandsrevision");
    int(e.sourceQuantity, 1, MAX_QUANTITY, "Quellmenge"); int(e.quantity, 1, e.sourceQuantity, "Angebotsmenge");
    const b = validateSource(e, t.sellerCharacterId), preview = parseObject(e.preview, "Vorschau " + e.id);
    if (preview.imageFileId !== undefined && (typeof preview.imageFileId !== "string" || preview.imageFileId !== b.imageFileId)) fail("Bildfreigabe der Vorschau passt nicht zum Gegenstand.");
    src.set(e.id, b); consent.set(e.id, preview.imageFileId as string | undefined);
  }
  const root = src.get(t.rootItemId) ?? fail("Wurzelgegenstand fehlt im Paket.");
  if (root.parentContainerId !== undefined || root.location !== "STORED" || root.status !== "Gelagert" || root.bodySlot !== undefined) fail("Wurzel muss gelagert und ausgepackt sein.");
  const rootEntry = s.entries.find((e) => e.id === t.rootItemId)!;
  const split = rootEntry.quantity < rootEntry.sourceQuantity;
  if (split) {
    if (s.entries.length !== 1 || root.container !== undefined) fail("Nur ein loser Stapel ohne Inhalt kann geteilt werden.");
    id(s.splitItemId, "neuer Gegenstand", "item.");
    if (ids.includes(s.splitItemId!)) fail("Neue Kennung kollidiert mit dem Paket.");
  } else if (s.splitItemId !== undefined) fail("Neue Kennung nur bei Teilmengen.");
  for (const e of s.entries) {
    if (e.id === t.rootItemId) continue;
    if (e.quantity !== e.sourceQuantity) fail("Tascheninhalt wird vollständig übertragen.");
    // every non-root reaches the root through containers inside the package, without cycles
    const seen = new Set<string>([e.id]); let cur = src.get(e.id)!;
    for (;;) {
      const p = cur.parentContainerId;
      if (p === undefined || !src.has(p)) fail("Paketeintrag hängt nicht an der angebotenen Tasche.");
      if (seen.has(p!)) fail("Kreisförmige Paketzuordnung.");
      if (src.get(p!)!.container === undefined) fail("Elterneintrag ist kein Behälter.");
      if (p === t.rootItemId) break;
      seen.add(p!); cur = src.get(p!)!;
    }
  }

  // ---- money --------------------------------------------------------------------
  let buyerAfter = 0, sellerBefore = 0, sellerVersionBefore = 0;
  const initSeller = !!s.sellerAccount && "initialize" in s.sellerAccount;
  if (price === 0) {
    if (s.buyerAccount || s.sellerAccount) fail("Ein Geschenk berührt keine Konten.");
  } else {
    const ba = s.buyerAccount ?? fail("Käuferkonto erforderlich.");
    id(ba.id, "Käuferkonto"); int(ba.version, 1, Number.MAX_SAFE_INTEGER, "Käuferkontorevision"); int(ba.balanceMinor, 0, MONEY_MAX, "Käufersaldo");
    if (ba.balanceMinor < price) fail("Das Guthaben reicht nicht.");
    buyerAfter = ba.balanceMinor - price;
    const sa = s.sellerAccount ?? fail("Verkäuferkonto oder ausdrückliche Einrichtung erforderlich.");
    id(sa.id, "Verkäuferkonto");
    if (sa.id === ba.id) fail("Käufer- und Verkäuferkonto müssen verschieden sein.");
    if (initSeller) { sellerBefore = 0; sellerVersionBefore = 1; }
    else { const x = sa as AccountSnapshot; sellerBefore = int(x.balanceMinor, 0, MONEY_MAX, "Verkäufersaldo"); sellerVersionBefore = int(x.version, 1, Number.MAX_SAFE_INTEGER, "Verkäuferkontorevision"); }
    int(sellerBefore + price, 0, MONEY_MAX, "Verkäufersaldo nach Gutschrift");
  }

  // ---- destination state --------------------------------------------------------
  const tradeOp = crypto.randomUUID();
  const dest = s.entries.map((e) => {
    const b = src.get(e.id)!, isRoot = e.id === t.rootItemId;
    const destId = split ? s.splitItemId! : e.id;
    return { id: destId, sourceId: e.id, title: e.title, quantity: e.quantity, image: consent.get(e.id) ?? null,
      version: split ? 1 : e.revision + 1,
      body: destinationBody(b, { characterId: s.buyer.characterId, quantity: e.quantity, tradeId: t.id, sourceItemId: e.id, imageFileId: consent.get(e.id), parentContainerId: b.parentContainerId, root: isRoot }) };
  });
  const remainder = split ? JSON.stringify({ ...root, quantity: rootEntry.sourceQuantity - rootEntry.quantity }) : null;
  const entriesJson = JSON.stringify(s.entries), destJson = JSON.stringify(dest), packageIds = JSON.stringify(ids);
  const consented = dest.filter((d) => d.image).map((d) => ({ sourceId: d.sourceId, image: d.image })), consentedJson = JSON.stringify(consented);
  const sellerCarry = "carry." + t.sellerCharacterId, buyerCarry = "carry." + s.buyer.characterId;
  const items = dest.map((d) => ({ itemId: d.id, sourceItemId: d.sourceId, name: d.title, quantity: d.quantity }));
  const money = (before: number, after: number) => (price > 0 ? { balanceBeforeMinor: before, balanceAfterMinor: after } : {});
  const buyerReceipt = { id: s.buyerReceiptId, kind: "trade", direction: "incoming", tradeId: t.id, characterId: s.buyer.characterId, counterpartyId: t.sellerId, items, priceMinor: price, currency: "EUR", ...money(s.buyerAccount?.balanceMinor ?? 0, buyerAfter), createdAt: s.now };
  const sellerReceipt = { id: s.sellerReceiptId, kind: "trade", direction: "outgoing", tradeId: t.id, characterId: t.sellerCharacterId, counterpartyId: s.actorId, items, priceMinor: price, currency: "EUR", ...money(sellerBefore, sellerBefore + price), createdAt: s.now };
  const event = { tradeId: t.id, buyerReceiptId: s.buyerReceiptId, sellerReceiptId: s.sellerReceiptId, quantities: dest.map((d) => ({ sourceItemId: d.sourceId, quantity: d.quantity })) };

  const statements: CommerceStatement[] = [];
  const add = (sql: string, ...params: Param[]) => statements.push({ sql, params });
  const guard = "EXISTS(SELECT 1 FROM commerce_trades WHERE id=? AND campaign_id=? AND status='accepted' AND operation_id=?)";
  const g = [t.id, s.campaignId, tradeOp];
  const C = s.campaignId;

  // ---- 0: status CAS with every precondition --------------------------------------
  const pre: { sql: string; params: Param[] }[] = [
    { sql: activeMember, params: [C, t.sellerId, C] },
    { sql: activeMember, params: [C, s.actorId, C] },
    { sql: activeCharacter, params: [t.sellerCharacterId, C, t.sellerId, s.seller.characterRevision] },
    { sql: activeCharacter, params: [s.buyer.characterId, C, s.actorId, s.buyer.characterRevision] },
    { sql: carryAt, params: [sellerCarry, C, t.sellerId, s.seller.carryRevision, s.seller.carryRevision, sellerCarry] },
    { sql: carryAt, params: [buyerCarry, C, s.actorId, s.buyer.carryRevision, s.buyer.carryRevision, buyerCarry] },
    // the caller's package is exactly the saved package of THIS trade
    { sql: "(SELECT count(*) FROM commerce_trade_items WHERE trade_id=? AND campaign_id=?)=?", params: [t.id, C, s.entries.length] },
    { sql: "NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM commerce_trade_items i WHERE i.trade_id=? AND i.campaign_id=? AND i.item_id=json_extract(j.value,'$.id') AND i.expected_revision=json_extract(j.value,'$.revision') AND i.quantity=json_extract(j.value,'$.quantity') AND i.source_quantity=json_extract(j.value,'$.sourceQuantity') AND i.source_body=json_extract(j.value,'$.body') AND i.preview=json_extract(j.value,'$.preview')))", params: [entriesJson, t.id, C] },
    // current source rows are byte-identical to the snapshots and owned exactly once by the seller character
    { sql: "NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=json_extract(j.value,'$.id') AND r.campaign_id=? AND r.owner_id=? AND r.kind='inventar' AND r.version=json_extract(j.value,'$.revision') AND r.body=json_extract(j.value,'$.body') AND r.title=json_extract(j.value,'$.title') AND r.gm_body='' AND e.type='ITEM' AND e.owner_id=r.owner_id AND e.canon_status<>'GM_SECRET' AND e.gm_body='' AND (SELECT count(*) FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.type='character.owns')=1 AND EXISTS(SELECT 1 FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.source_id=? AND rel.type='character.owns')))", params: [entriesJson, C, t.sellerId, t.sellerCharacterId] },
    // T2: no record anywhere in the campaign (active or archived, any owner) points into the package from outside
    { sql: `NOT EXISTS(SELECT 1 FROM records ch WHERE ch.campaign_id=? AND ch.kind='inventar' AND ${parentOf("ch")} IN (SELECT value FROM json_each(?)) AND ch.id NOT IN (SELECT value FROM json_each(?)))`, params: [C, packageIds, packageIds] },
    // no other open, unexpired offer holds any of these items
    { sql: "NOT EXISTS(SELECT 1 FROM commerce_trade_items i JOIN commerce_trades o ON o.id=i.trade_id AND o.campaign_id=i.campaign_id WHERE i.campaign_id=? AND i.trade_id<>? AND o.status='offered' AND o.expires_at>? AND i.item_id IN (SELECT value FROM json_each(?)))", params: [C, t.id, s.now, packageIds] },
  ];
  if (split) pre.push({ sql: "NOT EXISTS(SELECT 1 FROM records WHERE id=?) AND NOT EXISTS(SELECT 1 FROM entities WHERE id=?)", params: [s.splitItemId!, s.splitItemId!] });
  // Set-based image rights (fixed 7 bindings for up to 32 images): every consented image
  // is an allowed image file of this campaign, owned by the seller or covered by a
  // current grant of the seller for exactly that source item.
  if (consented.length) pre.push({
    sql: "NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM files f WHERE f.id=json_extract(j.value,'$.image') AND f.campaign_id=? AND f.mime IN (?,?,?) AND (f.owner_id=? OR EXISTS(SELECT 1 FROM inventory_media_grants mg WHERE mg.campaign_id=f.campaign_id AND mg.item_id=json_extract(j.value,'$.sourceId') AND mg.file_id=f.id AND mg.owner_id=?))))",
    params: [consentedJson, C, ...IMAGE_MIME, t.sellerId, t.sellerId],
  });
  if (price > 0) {
    pre.push({ sql: "EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? AND campaign_id=? AND character_id=? AND owner_id=? AND currency='EUR' AND version=? AND balance_minor=?)", params: [s.buyerAccount!.id, C, s.buyer.characterId, s.actorId, s.buyerAccount!.version, s.buyerAccount!.balanceMinor] });
    pre.push(initSeller
      ? { sql: "NOT EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? OR (campaign_id=? AND character_id=?))", params: [s.sellerAccount!.id, C, t.sellerCharacterId] }
      : { sql: "EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? AND campaign_id=? AND character_id=? AND owner_id=? AND currency='EUR' AND version=? AND balance_minor=?)", params: [s.sellerAccount!.id, C, t.sellerCharacterId, t.sellerId, sellerVersionBefore, sellerBefore] });
  }
  add(`UPDATE commerce_trades SET status='accepted',accepted_character_id=?,operation_id=?,version=version+1,updated_at=?
    WHERE id=? AND campaign_id=? AND status='offered' AND version=? AND seller_id=? AND recipient_id=? AND seller_character_id=? AND root_item_id=? AND price_minor=? AND created_at=? AND expires_at=? AND expires_at>? AND
    ${pre.map((p) => p.sql).join(" AND\n    ")}`,
    s.buyer.characterId, tradeOp, s.now, t.id, C, t.expectedRevision, t.sellerId, s.actorId, t.sellerCharacterId, t.rootItemId, price, t.createdAt, t.expiresAt, s.now,
    ...pre.flatMap((p) => p.params));

  // ---- carries ---------------------------------------------------------------------
  for (const [carry, owner, character, rev] of [[sellerCarry, t.sellerId, t.sellerCharacterId, s.seller.carryRevision], [buyerCarry, s.actorId, s.buyer.characterId, s.buyer.carryRevision]] as const) {
    add(`INSERT OR IGNORE INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,'inventory_carry','private',?,'{"profile":"BODY_ONLY"}','',0,?,? WHERE ${guard}`, carry, C, owner, character, s.now, s.now, ...g);
    add(`UPDATE records SET body=json_set(body,'$._inventoryMutation',?,'$._inventoryActor',?),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=? AND ${guard}`, tradeOp, s.actorId, s.now, carry, C, owner, rev, ...g);
  }

  // ---- money (only for sales) -----------------------------------------------------
  if (price > 0) {
    if (initSeller) add(`INSERT INTO commerce_accounts(id,campaign_id,character_id,owner_id,currency,balance_minor,version,created_at,updated_at) SELECT ?,?,?,?,'EUR',0,1,?,? WHERE ${guard}`, s.sellerAccount!.id, C, t.sellerCharacterId, t.sellerId, s.now, s.now, ...g);
    add(`UPDATE commerce_accounts SET balance_minor=balance_minor-?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND character_id=? AND owner_id=? AND version=? AND balance_minor=? AND ${guard}`, price, s.now, s.buyerAccount!.id, C, s.buyer.characterId, s.actorId, s.buyerAccount!.version, s.buyerAccount!.balanceMinor, ...g);
    add(`UPDATE commerce_accounts SET balance_minor=balance_minor+?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND character_id=? AND owner_id=? AND version=? AND balance_minor=? AND ${guard}`, price, s.now, s.sellerAccount!.id, C, t.sellerCharacterId, t.sellerId, sellerVersionBefore, sellerBefore, ...g);
  }

  // ---- items, entities, ownership, media ------------------------------------------
  if (split) {
    const d = dest[0];
    add(`UPDATE records SET body=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventar' AND version=? AND body=? AND ${guard}`, remainder, s.now, rootEntry.id, C, t.sellerId, rootEntry.revision, rootEntry.body, ...g);
    add(`UPDATE entities SET content=?,version=?,updated_at=? WHERE id=? AND campaign_id=? AND type='ITEM' AND owner_id=? AND ${guard}`, remainder, rootEntry.revision + 1, s.now, rootEntry.id, C, t.sellerId, ...g);
    add(`INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,'inventar','private',?,?,'',1,?,? WHERE ${guard}`, d.id, C, s.actorId, d.title, d.body, s.now, s.now, ...g);
    add(`UPDATE entities SET type='ITEM',canon_status='WORKING',visibility='private',owner_id=?,title=?,content=?,version=1,updated_at=? WHERE id=? AND campaign_id=? AND ${guard}`, s.actorId, d.title, d.body, s.now, d.id, C, ...g);
    add(`INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) SELECT ?,?,?,?,'character.owns','private',? WHERE ${guard}`, crypto.randomUUID(), C, s.buyer.characterId, d.id, s.now, ...g);
  } else {
    for (const [i, d] of dest.entries()) {
      const e = s.entries[i];
      add(`UPDATE records SET owner_id=?,visibility='private',body=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventar' AND version=? AND body=? AND gm_body='' AND ${guard}`, s.actorId, d.body, s.now, e.id, C, t.sellerId, e.revision, e.body, ...g);
      add(`UPDATE entities SET owner_id=?,visibility='private',title=?,content=?,version=?,updated_at=? WHERE id=? AND campaign_id=? AND type='ITEM' AND owner_id=? AND ${guard}`, s.actorId, d.title, d.body, d.version, s.now, e.id, C, t.sellerId, ...g);
      add(`UPDATE relationships SET source_id=?,visibility='private' WHERE campaign_id=? AND target_id=? AND source_id=? AND type='character.owns' AND ${guard}`, s.buyer.characterId, C, e.id, t.sellerCharacterId, ...g);
      // Rights follow the current owner: every previous grant for a transferred item is removed.
      add(`DELETE FROM inventory_media_grants WHERE campaign_id=? AND item_id=? AND ${guard}`, C, e.id, ...g);
    }
  }
  for (const d of dest) if (d.image)
    add(`INSERT INTO inventory_media_grants(campaign_id,item_id,file_id,owner_id,trade_id,created_at) SELECT ?,?,?,?,?,? WHERE ${guard}`, C, d.id, d.image, s.actorId, t.id, s.now, ...g);

  // ---- receipts and audit ----------------------------------------------------------
  add(`INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,integrity,created_at) SELECT ?,?,?,?,?,?,'trade',?,1,? WHERE ${guard}`, s.buyerReceiptId, C, s.actorId, s.clientRequestId, s.requestHash, tradeOp, JSON.stringify(buyerReceipt), s.now, ...g);
  add(`INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,integrity,created_at) SELECT ?,?,?,?,?,?,'trade',?,1,? WHERE ${guard}`, s.sellerReceiptId, C, t.sellerId, "trade-sale:" + t.id, s.requestHash, tradeOp, JSON.stringify(sellerReceipt), s.now, ...g);
  // Event id = buyer receipt id, so the existing export rule can attribute it; no balances, no notes, no bodies.
  add(`INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,NULL,?,'commerce.trade.accepted',?,? WHERE ${guard}`, s.buyerReceiptId, C, s.actorId, JSON.stringify(event), s.now, ...g);

  // ---- final integrity: recompute the whole end state ------------------------------
  const post: { sql: string; params: Param[] }[] = [
    { sql: "EXISTS(SELECT 1 FROM commerce_trades WHERE id=? AND campaign_id=? AND status='accepted' AND version=? AND accepted_character_id=? AND operation_id=?)", params: [t.id, C, t.expectedRevision + 1, s.buyer.characterId, tradeOp] },
    { sql: "EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=? AND json_extract(body,'$._inventoryMutation')=?)", params: [sellerCarry, C, t.sellerId, s.seller.carryRevision + 1, tradeOp] },
    { sql: "EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=? AND json_extract(body,'$._inventoryMutation')=?)", params: [buyerCarry, C, s.actorId, s.buyer.carryRevision + 1, tradeOp] },
    // every destination item: buyer-owned, private, exact body/version, entity synchronized, exactly one private edge from the target character
    { sql: "NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=json_extract(j.value,'$.id') AND r.campaign_id=? AND r.owner_id=? AND r.kind='inventar' AND r.visibility='private' AND r.version=json_extract(j.value,'$.version') AND r.body=json_extract(j.value,'$.body') AND r.title=json_extract(j.value,'$.title') AND r.gm_body='' AND e.type='ITEM' AND e.owner_id=? AND e.visibility='private' AND e.content=r.body AND e.version=r.version AND e.canon_status<>'GM_SECRET' AND (SELECT count(*) FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.type='character.owns')=1 AND EXISTS(SELECT 1 FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.type='character.owns' AND rel.source_id=? AND rel.visibility='private')))", params: [destJson, C, s.actorId, s.actorId, s.buyer.characterId] },
    // no dangling or foreign child under any destination container
    { sql: `NOT EXISTS(SELECT 1 FROM records ch WHERE ch.campaign_id=? AND ch.kind='inventar' AND ${parentOf("ch")} IN (SELECT json_extract(value,'$.id') FROM json_each(?)) AND (ch.id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?)) OR ch.owner_id<>?))`, params: [C, destJson, destJson, s.actorId] },
    // media: exactly the consented grant for the current owner, no stale owner grants
    { sql: "NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE (SELECT count(*) FROM inventory_media_grants mg WHERE mg.campaign_id=? AND mg.item_id=json_extract(j.value,'$.id'))<>CASE WHEN json_extract(j.value,'$.image') IS NULL THEN 0 ELSE 1 END OR (json_extract(j.value,'$.image') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_media_grants mg WHERE mg.campaign_id=? AND mg.item_id=json_extract(j.value,'$.id') AND mg.file_id=json_extract(j.value,'$.image') AND mg.owner_id=? AND mg.trade_id=? AND mg.created_at=?)))", params: [destJson, C, C, s.actorId, t.id, s.now] },
    { sql: "EXISTS(SELECT 1 FROM commerce_receipts WHERE id=? AND campaign_id=? AND actor_id=? AND client_request_id=? AND operation_id=? AND kind='trade' AND body=?)", params: [s.buyerReceiptId, C, s.actorId, s.clientRequestId, tradeOp, JSON.stringify(buyerReceipt)] },
    { sql: "EXISTS(SELECT 1 FROM commerce_receipts WHERE id=? AND campaign_id=? AND actor_id=? AND client_request_id=? AND operation_id=? AND kind='trade' AND body=?)", params: [s.sellerReceiptId, C, t.sellerId, "trade-sale:" + t.id, tradeOp, JSON.stringify(sellerReceipt)] },
    { sql: "EXISTS(SELECT 1 FROM world_events WHERE id=? AND campaign_id=? AND type='commerce.trade.accepted' AND payload=?)", params: [s.buyerReceiptId, C, JSON.stringify(event)] },
  ];
  if (split) post.push({
    sql: "EXISTS(SELECT 1 FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=? AND r.campaign_id=? AND r.owner_id=? AND r.kind='inventar' AND r.version=? AND r.body=? AND e.owner_id=r.owner_id AND e.content=r.body AND e.version=r.version AND (SELECT count(*) FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.type='character.owns')=1 AND EXISTS(SELECT 1 FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.type='character.owns' AND rel.source_id=?))",
    params: [rootEntry.id, C, t.sellerId, rootEntry.revision + 1, remainder, t.sellerCharacterId],
  });
  if (price > 0) {
    post.push({ sql: "EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? AND campaign_id=? AND character_id=? AND owner_id=? AND balance_minor=? AND version=?)", params: [s.buyerAccount!.id, C, s.buyer.characterId, s.actorId, buyerAfter, s.buyerAccount!.version + 1] });
    post.push({ sql: "EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? AND campaign_id=? AND character_id=? AND owner_id=? AND balance_minor=? AND version=?)", params: [s.sellerAccount!.id, C, t.sellerCharacterId, t.sellerId, sellerBefore + price, sellerVersionBefore + 1] });
  }
  add(`UPDATE commerce_trades SET integrity=CASE WHEN ${post.map((p) => p.sql).join(" AND\n    ")} THEN 1 ELSE 0 END WHERE id=? AND campaign_id=? AND operation_id=?`, ...post.flatMap((p) => p.params), t.id, C, tradeOp);

  return { statements, operationId: tradeOp, buyerReceipt, sellerReceipt, destinations: dest.map(({ id, sourceId, body, version, image }) => ({ id, sourceId, body, version, imageFileId: image })), remainderBody: remainder };
}
