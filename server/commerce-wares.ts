import type { D1Database } from '@cloudflare/workers-types';
import { inventoryCategories, type InventoryCategory } from '@/domain/inventory';
import { gmOnly, HttpError, type Actor } from './access';
import { catalogAsset, catalogTradable, findCatalogItem } from './item-catalog';

/** Eigene Handelsware der Spielleitung (commerce_custom_wares). */
export type CustomWare = { id: string; name: string; category: InventoryCategory; description: string; unitWeightGrams: number; slotCost: number;
  stackLimit: number; suggestedPriceMinor: number | null; hasImage: boolean; status: 'active' | 'archived'; version: number };
type Row = { id: string; name: string; category: string; description: string; unit_weight_grams: number; slot_cost: number; stack_limit: number;
  suggested_price_minor: number | null; image_key: string | null; status: 'active' | 'archived'; version: number };

/** Gemeinsame Sicht auf eine Ware, egal ob aus dem Katalog oder von der Spielleitung. */
export type WareTemplate = { id: string; name: string; category: InventoryCategory; description: string; unitWeightGrams: number; stackLimit: number;
  slotCost: number; tags: string[]; custom: boolean; asset?: { path: string; thumbnailPath: string; detailPath: string; status: 'ready' } };

export const customWareId = /^custom\.[0-9a-f-]{36}$/;
const view = (row: Row): CustomWare => ({ id: row.id, name: row.name, category: (inventoryCategories as readonly string[]).includes(row.category) ? row.category as InventoryCategory : 'Sonstiges',
  description: row.description, unitWeightGrams: row.unit_weight_grams, slotCost: row.slot_cost, stackLimit: row.stack_limit, suggestedPriceMinor: row.suggested_price_minor,
  hasImage: !!row.image_key, status: row.status, version: row.version });

export function customWareImagePath(id: string, version: number) { return `/api/commerce/wares?image=${encodeURIComponent(id)}&v=${version}`; }

export async function listCustomWares(db: D1Database, campaignId: string, includeArchived = false) {
  const rows = (await db.prepare(`SELECT id,name,category,description,unit_weight_grams,slot_cost,stack_limit,suggested_price_minor,image_key,status,version
    FROM commerce_custom_wares WHERE campaign_id=? ${includeArchived ? '' : "AND status='active'"} ORDER BY name,id LIMIT 1000`).bind(campaignId).all<Row>()).results;
  return rows.map(view);
}

/** Löst Katalog- und eigene Waren einheitlich auf. Archivierte eigene Waren bleiben für bestehende Angebote lesbar. */
export async function wareResolver(db: D1Database, campaignId: string) {
  const custom = new Map((await listCustomWares(db, campaignId, true)).map(ware => [ware.id, ware]));
  return (id: string, forSale = true): WareTemplate | undefined => {
    if (id.startsWith('custom.')) {
      const ware = custom.get(id);
      if (!ware || (forSale && ware.status !== 'active')) return undefined;
      const path = ware.hasImage ? customWareImagePath(ware.id, ware.version) : undefined;
      return { id: ware.id, name: ware.name, category: ware.category, description: ware.description, unitWeightGrams: ware.unitWeightGrams, stackLimit: ware.stackLimit,
        slotCost: ware.slotCost, tags: ['Händlerware'], custom: true, ...(path ? { asset: { path, thumbnailPath: path, detailPath: path, status: 'ready' as const } } : {}) };
    }
    const item = findCatalogItem(id);
    if (!item || (forSale && !catalogTradable(id))) return undefined;
    return { id: item.id, name: item.name, category: item.category, description: item.description, unitWeightGrams: item.unitWeightGrams, stackLimit: item.stackLimit,
      slotCost: item.slotCost, tags: item.tags, custom: false, asset: catalogAsset(item.id) };
  };
}

/** Inventar-Entwurf für eine gekaufte eigene Ware (Katalogwaren nutzen catalogDraftInventory). */
export function customWareDraftInventory(ware: WareTemplate, characterId: string) {
  return { characterId, merchantItemId: ware.id, name: ware.name, category: ware.category, description: ware.description, quantity: 1, status: 'Gelagert' as const,
    visibility: 'private' as const, tags: ware.tags, slotCost: ware.slotCost, unitWeightGrams: ware.unitWeightGrams, location: 'STORED' as const, testData: false };
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
async function checkedImage(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) return null;
  if (!IMAGE_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) throw new HttpError(400, 'Erlaubt sind PNG, JPG und WebP bis 5 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer()), sig = String.fromCharCode(...bytes.slice(0, 12));
  const valid = file.type === 'image/png' ? bytes[0] === 137 && sig.slice(1, 4) === 'PNG' : file.type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : sig.startsWith('RIFF') && sig.slice(8) === 'WEBP';
  if (!valid) throw new HttpError(400, 'Bildinhalt und Dateityp stimmen nicht überein.');
  return { bytes, mime: file.type };
}
const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? '').trim().slice(0, max);
const int = (form: FormData, key: string, min: number, max: number, fallback: number) => {
  const raw = String(form.get(key) ?? '').trim(); if (!raw) return fallback;
  const value = Number(raw); if (!Number.isInteger(value) || value < min || value > max) throw new HttpError(400, 'Ungültiger Wert: ' + key + '.');
  return value;
};

type Bucket = { put(key: string, value: Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>; delete(key: string): Promise<unknown> };

/** Legt eine eigene Ware an oder ändert sie (nur Spielleitung). Bild optional; ohne neues Bild bleibt das alte. */
export async function saveCustomWare(db: D1Database, bucket: Bucket | undefined, a: Actor, form: FormData) {
  gmOnly(a);
  const id = text(form, 'id', 80), expected = int(form, 'expectedRevision', 0, 1_000_000, 0);
  if (id && !customWareId.test(id)) throw new HttpError(400, 'Unbekannte Ware.');
  if (!!id !== expected > 0) throw new HttpError(400, 'Warenkennung und Stand passen nicht zusammen.');
  const name = text(form, 'name', 200), category = text(form, 'category', 60), description = text(form, 'description', 4000);
  if (!name) throw new HttpError(400, 'Bitte einen Namen eingeben.');
  if (!(inventoryCategories as readonly string[]).includes(category)) throw new HttpError(400, 'Bitte eine Kategorie wählen.');
  const weight = int(form, 'unitWeightGrams', 0, 100_000_000, 0), slots = int(form, 'slotCost', 1, 20, 1), stack = int(form, 'stackLimit', 1, 100_000, 10);
  const priceRaw = text(form, 'suggestedPrice', 20), price = priceRaw ? Math.round(Number(priceRaw.replace(',', '.')) * 100) : null;
  if (price !== null && (!Number.isSafeInteger(price) || price < 1 || price > 9_000_000_000_000)) throw new HttpError(400, 'Bitte einen gültigen Preis eingeben.');
  const status = text(form, 'status', 20) === 'archived' ? 'archived' : 'active';
  const image = await checkedImage(form.get('image'));
  const wareId = id || 'custom.' + crypto.randomUUID(), now = new Date().toISOString();
  let key: string | null = null;
  if (image) {
    if (!bucket) throw new HttpError(503, 'Bildspeicher momentan nicht erreichbar.');
    key = `commerce/${a.campaignId}/${wareId}/${crypto.randomUUID()}`;
    await bucket.put(key, image.bytes, { httpMetadata: { contentType: image.mime } });
  }
  try {
    const result = id
      ? await db.prepare(`UPDATE commerce_custom_wares SET name=?,category=?,description=?,unit_weight_grams=?,slot_cost=?,stack_limit=?,suggested_price_minor=?,status=?,
          image_key=coalesce(?,image_key),image_mime=coalesce(?,image_mime),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=?`)
        .bind(name, category, description, weight, slots, stack, price, status, key, image?.mime ?? null, now, id, a.campaignId, expected).run()
      : await db.prepare(`INSERT INTO commerce_custom_wares(id,campaign_id,created_by,name,category,description,unit_weight_grams,slot_cost,stack_limit,suggested_price_minor,image_key,image_mime,status,version,created_at,updated_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)`).bind(wareId, a.campaignId, a.id, name, category, description, weight, slots, stack, price, key, image?.mime ?? null, status, now, now).run();
    if (!result.meta.changes) throw new HttpError(409, 'Diese Ware wurde zwischenzeitlich geändert. Bitte den aktuellen Stand laden.');
  } catch (error) { if (key) await bucket?.delete(key); throw error; }
  return { id: wareId, revision: id ? expected + 1 : 1 };
}

/** Bild einer eigenen Ware für alle aktiven Mitglieder der Chronik (Händlerware ist öffentlich im Laden). */
export async function customWareImage(db: D1Database, a: Actor, id: string) {
  if (!customWareId.test(id)) throw new HttpError(404, 'Bild nicht gefunden.');
  const row = await db.prepare('SELECT image_key,image_mime FROM commerce_custom_wares WHERE id=? AND campaign_id=?').bind(id, a.campaignId).first<{ image_key: string | null; image_mime: string | null }>();
  if (!row?.image_key || !row.image_mime) throw new HttpError(404, 'Bild nicht gefunden.');
  return { key: row.image_key, mime: row.image_mime };
}
