import { parseItemCatalog, parseCatalogEnrichment, searchItemCatalog, type CatalogItem, type CatalogEnrichment } from '@/domain/item-catalog';
import documents from '@/data/item-catalog/catalog/dokument.json';
import electronics from '@/data/item-catalog/catalog/elektronik.json';
import clothes from '@/data/item-catalog/catalog/kleidung.json';
import medicine from '@/data/item-catalog/catalog/medizin.json';
import keys from '@/data/item-catalog/catalog/schluessel.json';
import armor from '@/data/item-catalog/catalog/schutz-ruestung.json';
import bags from '@/data/item-catalog/catalog/sonstiges-taschen-behaelter.json';
import personal from '@/data/item-catalog/catalog/sonstiges-wertsachen-okkultes-persoenliches.json';
import consumables from '@/data/item-catalog/catalog/verbrauchsgegenstand.json';
import melee from '@/data/item-catalog/catalog/waffe-nahkampf.json';
import firearms from '@/data/item-catalog/catalog/waffe-schusswaffen-munition.json';
import tools from '@/data/item-catalog/catalog/werkzeug.json';
import assets from '@/data/item-assets/manifest.json';
import enrichment from '@/data/item-catalog/catalog-enrichment.json';

let catalog: CatalogItem[] | undefined;
export function itemCatalog() { return catalog ??= parseItemCatalog([documents,electronics,clothes,medicine,keys,armor,bags,personal,consumables,melee,firearms,tools].flat()); }
let catalogById:Map<string,CatalogItem>|undefined;
export function findCatalogItem(id: string) { catalogById??=new Map(itemCatalog().map(item=>[item.id,item]));return catalogById.get(id); }
let enrichments: Map<string,CatalogEnrichment>|undefined;
export function catalogEnrichment(id:string) { enrichments??=new Map(parseCatalogEnrichment(enrichment,itemCatalog()).map(entry=>[entry.itemId,entry]));return enrichments.get(id); }
export function catalogTradable(id:string) { return catalogEnrichment(id)?.acquisition==='tradable'; }
export function catalogAsset(id?: string) {
  if (!id) return undefined;
  const entry = assets.assets.find(a => a.itemId === id && a.status === 'ready');
  // Paths originate in the checked-in, hash-verified manifest, never request input.
  return entry ? { path: entry.path, thumbnailPath: entry.thumbnailPath, detailPath: entry.detailPath, status: 'ready' as const } : undefined;
}
export function catalogPage(options: Parameters<typeof searchItemCatalog>[1]) {
  const all = itemCatalog(), result = searchItemCatalog(all, options);
  return { ...result, catalogCount: all.length, distinctUseCount:new Set(all.map(i=>catalogEnrichment(i.id)!.distinctUseKey)).size, readyAssetCount: assets.assets.filter(a=>a.status === "ready").length, readyObjectKindCount:new Set(assets.assets.filter(a=>a.status==='ready').map(a=>catalogEnrichment(a.itemId)!.distinctUseKey)).size, revision: '63b06d6+integration-2', categories: [...new Set(all.map(i => i.category))].sort((a,b) => a.localeCompare(b,'de')),
    items: result.items.map(item => ({ id:item.id,name:item.name,category:item.category,subcategory:item.subcategory,unitWeightGrams:item.unitWeightGrams,price:item.price,hasContainer:!!item.container,asset:catalogAsset(item.id) })),
  };
}
