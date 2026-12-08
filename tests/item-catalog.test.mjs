import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {catalogItemSchema,parseItemCatalog,parseCatalogEnrichment,searchItemCatalog,catalogDraftInventory} from '../domain/item-catalog.ts';
const dir=new URL('../data/item-catalog/catalog/',import.meta.url);
const raw=readdirSync(dir).flatMap(file=>JSON.parse(readFileSync(new URL(file,dir),'utf8')));

test('all 570 actual definitions validate against current category, slot, trait and safe action contracts',()=>{
 const items=parseItemCatalog(raw);assert.equal(items.length,570);assert.equal(new Set(items.map(i=>i.id)).size,570);
 assert.equal(items.filter(i=>i.container).length,62);
});
test('search normalizes accents, searches descriptions and tags, and returns bounded independent pages',()=>{
 const items=parseItemCatalog(raw);
 const all=searchItemCatalog(items,{query:'rucksack',limit:3,offset:0});assert.ok(all.total>3);assert.equal(all.items.length,3);
 const next=searchItemCatalog(items,{query:'rucksack',limit:3,offset:3});assert.ok(next.items.every(i=>!all.items.some(a=>a.id===i.id)));
 assert.ok(searchItemCatalog(items,{query:'Kuhltasche'}).items.some(i=>i.id==='item.thermobox-picknick'));
 assert.throws(()=>searchItemCatalog(items,{limit:500}));assert.throws(()=>searchItemCatalog(items,{offset:-1}));
});
test('category filters do not discard matching metadata and zero price is unvalued, not a free offer',()=>{
 const items=parseItemCatalog(raw),result=searchItemCatalog(items,{category:'Medizin',limit:48});
 assert.ok(result.items.every(i=>i.category==='Medizin'));assert.equal(result.total,46);
 assert.equal(items.find(i=>i.price.minorUnits===0).price.status,'draft');
});
test('catalog copies carry identity and explicit mass, while unconfirmed combat and prices never become active item rules',()=>{
 const items=parseItemCatalog(raw),weapon=items.find(i=>i.combat.applicability==='draft'&&i.combat.attack);
 const draft=catalogDraftInventory(weapon,'character.test','private');
 assert.equal(draft.catalogItemId,weapon.id);assert.equal(draft.unitWeightGrams,weapon.unitWeightGrams);
 assert.equal(draft.location,'STORED');assert.equal(draft.quantity,1);
 assert.equal(draft.weaponProfile,undefined);assert.equal(draft.armorProfile,undefined);assert.equal(draft.price,undefined);assert.equal(draft.actions,undefined);
 const bag=items.find(i=>i.container);assert.deepEqual(catalogDraftInventory(bag,'c','sl').container,{maxContentWeightGrams:bag.container.maxContentWeightGrams});
});
test('untrusted formulas, unknown slots, fake traits, duplicate IDs and invalid mass fail closed',()=>{
 const item=parseItemCatalog(raw)[0];
 for(const changes of [{unitWeightGrams:-1},{unitWeightGrams:0.5},{equipmentSlots:['NOT_A_SLOT']},{actions:[{id:'x',label:'x',kind:'check-draft',attribute:'eval(1)',ability:'Medizin',note:''}]},{formula:'eval(1)'}])assert.equal(catalogItemSchema.safeParse({...item,...changes}).success,false);
 assert.throws(()=>parseItemCatalog([item,item]),/Doppelte/);
});

test('corrected enrichment covers every item, separates currency and narrative props, and keeps weapon assumptions inactive',()=>{
 const items=parseItemCatalog(raw),source=JSON.parse(readFileSync(new URL('../data/item-catalog/catalog-enrichment.json',import.meta.url),'utf8'));
 const entries=parseCatalogEnrichment(source,items);
 assert.equal(new Set(entries.map(e=>e.distinctUseKey)).size,527);
 assert.equal(entries.filter(e=>e.acquisition==='tradable').length,505);
 assert.equal(entries.filter(e=>e.weaponTemplate).length,45);
 assert.equal(entries.find(e=>e.itemId==='item.bargeld-buendel').acquisition,'currency');
 assert.equal(entries.find(e=>e.itemId==='item.fuehrerschein').acquisition,'narrative-only');
 assert.throws(()=>parseCatalogEnrichment(source.slice(1),items));
 const mutated=structuredClone(source),gun=mutated.find(e=>e.weaponTemplate?.weaponType==='FIREARM');gun.weaponTemplate.capacity=null;
 assert.throws(()=>parseCatalogEnrichment(mutated,items),/Unvollständig/);
 const melee=structuredClone(source),knife=melee.find(e=>e.weaponTemplate?.weaponType==='MELEE');knife.weaponTemplate.capacity=3;
 assert.throws(()=>parseCatalogEnrichment(melee,items),/Nahkampf/);
});
