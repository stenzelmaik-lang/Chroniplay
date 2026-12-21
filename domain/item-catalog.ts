import { z } from 'zod';
import { bodySlots, inventoryCategories, type InventoryItem } from './inventory.ts';
import { slotCategoryIssue } from './inventory-rules.ts';
import { W10_ATTRIBUTE_KEYS, W10_ABILITY_KEYS } from './trait-ids.ts';

const text = z.string().trim().min(1).max(10000);
const attribute = z.string().refine(v => Object.values(W10_ATTRIBUTE_KEYS).some(k => k === v), 'Unbekanntes Attribut.');
const ability = z.string().refine(v => Object.values(W10_ABILITY_KEYS).some(k => k === v), 'Unbekannte Fähigkeit.');
const actionBase = { id: z.string().regex(/^[a-z0-9-]+$/), label: text, note: text };
const action = z.discriminatedUnion('kind', [
  z.object({ ...actionBase, kind: z.literal('narrative') }).strict(),
  z.object({ ...actionBase, kind: z.literal('check-draft'), attribute, ability }).strict(),
]);
const combat = z.union([
  z.object({ applicability: z.literal('not-applicable'), reason: text }).strict(),
  z.object({ applicability: z.literal('draft'), attack: z.object({ attribute, ability }).strict(), damage: z.object({ kind: z.enum(['bashing','lethal','aggravated']), base: z.enum(['fixed','strength']), dice: z.number().int().min(0).max(30) }).strict(), note: text }).strict(),
  z.object({ applicability: z.literal('draft'), armor: z.object({ value: z.number().int().min(0).max(100), dexterityPenalty: z.number().int().min(-20).max(0) }).strict(), note: text }).strict(),
]);

export const catalogItemSchema = z.object({
  id: z.string().regex(/^item\.[a-z0-9-]+$/), name: z.string().trim().min(1).max(200), category: z.enum(inventoryCategories), subcategory: text,
  description: text, unitWeightGrams: z.number().int().min(0).max(100000000), stackLimit: z.number().int().min(1).max(100000), slotCost: z.number().int().min(1).max(20),
  price: z.object({ currency: z.literal('EUR'), minorUnits: z.number().int().min(0).max(1_000_000_000_000), status: z.literal('draft'), basis: text }).strict(),
  availability: z.enum(['common','specialist','restricted','unique']), assetId: z.string(), equipmentSlots: z.array(z.enum(bodySlots)).max(bodySlots.length), combat, actions: z.array(action).min(1).max(20),
  container: z.object({ maxContentWeightGrams: z.number().int().min(1).max(100000000), capacityStatus: z.literal('draft'), note: text }).strict().nullable(),
  tags: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
}).strict().superRefine((item, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (item.id !== item.assetId) issue('Bildmotiv und Item benötigen dieselbe Kennung.');
  if (item.equipmentSlots.some(slot => slotCategoryIssue(item.category, slot))) issue('Unpassender Körperplatz.');
  if (new Set(item.actions.map(a => a.id)).size !== item.actions.length) issue('Doppelte Aktionskennung.');
  if (item.container && item.stackLimit !== 1) issue('Behälter dürfen nicht gestapelt werden.');
});
export type CatalogItem = z.infer<typeof catalogItemSchema>;
export const catalogEnrichmentSchema = z.object({
  itemId: z.string().regex(/^item[.][a-z0-9-]+$/),
  acquisition: z.enum(['tradable','narrative-only','currency']),
  valuation: z.enum(['priced','unpriced','no-market']),
  distinctUseKey: z.string().regex(/^[a-z0-9-]+$/), distinctUseNote: text,
  weaponTemplate: z.object({
    status:z.literal('draft'),sourceStatus:z.literal('editorial-unverified'),
    weaponType:z.enum(['FIREARM','MELEE','OTHER']),concealmentClass:z.enum(['T','J','M','N']),
    rangeMeters:z.number().int().min(1).max(10000).nullable(),ratePerTurn:z.number().int().min(1).max(100).nullable(),
    capacity:z.number().int().min(1).max(1000).nullable(),ammoGroup:z.enum(['handgun','revolver','rifle','shotgun','assault','arrow','blank','signal','crossbow']).nullable(),note:text,
  }).strict().nullable(),
}).strict();
export type CatalogEnrichment = z.infer<typeof catalogEnrichmentSchema>;
export function parseCatalogEnrichment(raw:unknown[],items:readonly CatalogItem[]) {
  const entries=raw.map(value=>catalogEnrichmentSchema.parse(value));
  const byId=new Map(entries.map(entry=>[entry.itemId,entry]));
  if(entries.length!==items.length||byId.size!==entries.length||items.some(item=>!byId.has(item.id)))throw Error('Katalogergänzungen müssen jede Kennung genau einmal abdecken.');
  for(const item of items){
    const entry=byId.get(item.id)!;
    if((entry.valuation==='priced')!==(item.price.minorUnits>0))throw Error('Preisbewertung widerspricht dem Katalog.');
    if(entry.acquisition==='tradable'&&entry.valuation==='no-market')throw Error('Erzählgegenstände sind keine Handelsware.');
    const weapon=entry.weaponTemplate;
    if(weapon&&item.category!=='Waffe')throw Error('Waffenentwurf in falscher Kategorie.');
    if(weapon?.weaponType==='MELEE'&&[weapon.rangeMeters,weapon.ratePerTurn,weapon.capacity,weapon.ammoGroup].some(value=>value!==null))throw Error('Nahkampf hat keine Magazin- oder Schusswerte.');
    if(weapon?.weaponType==='FIREARM'&&[weapon.rangeMeters,weapon.ratePerTurn,weapon.capacity,weapon.ammoGroup].some(value=>value===null))throw Error('Unvollständiger Schusswaffenentwurf.');
    if(item.combat.applicability==='draft'&&'attack' in item.combat&&!weapon)throw Error('Angriffswaffe ohne gekennzeichneten Entwurf.');
  }
  return entries;
}
export function parseItemCatalog(raw: unknown[]): CatalogItem[] {
  const items = raw.map(value => catalogItemSchema.parse(value));
  if (new Set(items.map(i => i.id)).size !== items.length) throw Error('Doppelte Katalogkennung.');
  return items;
}
const searchKey = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g,'ss').toLocaleLowerCase('de-DE');
export function searchItemCatalog(items: readonly CatalogItem[], options: { query?: string; category?: string; offset?: number; limit?: number } = {}) {
  const { query = '', category = '', offset = 0, limit = 24 } = options;
  if (!Number.isInteger(limit) || limit < 1 || limit > 48 || !Number.isInteger(offset) || offset < 0 || query.length > 200) throw Error('Ungültiger Katalogausschnitt.');
  const terms = searchKey(query.trim()).split(/\s+/).filter(Boolean);
  const found = items.filter(i => (!category || i.category === category) && terms.every(term => searchKey([i.name,i.description,i.subcategory,...i.tags].join(' ')).includes(term))).sort((a,b) => a.name.localeCompare(b.name,'de') || a.id.localeCompare(b.id));
  return { items: found.slice(offset,offset+limit), total: found.length, offset, limit };
}

/** An authoring template, never a purchase or a grant of confirmed combat rules. */
export function catalogDraftInventory(item: CatalogItem, characterId: string, visibility: InventoryItem['visibility']) {
  return { characterId, catalogItemId: item.id, name: item.name, category: item.category, description: item.description, quantity: 1, status: 'Gelagert' as const, visibility, tags: item.tags,
    slotCost: item.slotCost, unitWeightGrams: item.unitWeightGrams, location: 'STORED' as const, testData: false,
    ...(item.container ? { container: { maxContentWeightGrams: item.container.maxContentWeightGrams } } : {}),
  };
}
