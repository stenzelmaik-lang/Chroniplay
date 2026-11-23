import type {InventoryItem} from './inventory.ts';
const purchasedFields=['quantity','catalogItemId','category','unitWeightGrams','slotCost','container','weaponProfile','armorProfile','tags'] as const;
function canonical(value:unknown):string {
  if(value===undefined||value===null)return 'null';
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(typeof value==='object')return '{'+Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
  return JSON.stringify(value);
}
/** Purchase identity and physical properties stay attached to the receipt.
 * Personal description, image and placement are independent authoring fields. */
export function purchasedPropertyChanged(previous:Record<string,unknown>,next:Record<string,unknown>){
  const value=(data:Record<string,unknown>,key:typeof purchasedFields[number])=>data[key]??(key==='tags'?[]:key==='slotCost'?1:undefined);
  return purchasedFields.some(key=>canonical(value(previous,key))!==canonical(value(next,key)));
}
const optionalKeys=['weightKg','unitWeightGrams','catalogItemId','container','parentContainerId','imageFileId','weaponProfile','armorProfile','bodySlot','location'] as const;
/** Missing means retain; explicit undefined (a parsed JSON null) means clear. */
export function preserveInventoryOptionals<T extends {category?:unknown}>(input:T,previous:Record<string,unknown>):T {
  const merged:Record<string,unknown>={...input};
  for(const key of optionalKeys){
    if(key==='bodySlot' && 'location' in input && (input as {location?:unknown}).location !== 'BODY') continue;
    if(key==='weaponProfile'&&input.category!=='Waffe')continue;
    if(key==='armorProfile'&&input.category!=='Schutz / Rüstung')continue;
    if(!(key in input)&&key in previous)merged[key]=previous[key];
  }
  return merged as T;
}
type Placement=Partial<Pick<InventoryItem,'location'|'bodySlot'|'parentContainerId'|'slotCost'|'lifecycleStatus'>>;
export const foreignPlacementMessage='Getragene Ausrüstung platziert der Eigentümer. Die Spielleitung kann Gegenstände im Lager bereitstellen und sichtbare Details bearbeiten.';
/** Shared metadata editing is allowed. Blind carry/slot probes are not. */
export function foreignPlacementIssue(old:Placement|undefined,candidate:Placement):string|null {
  if(candidate.lifecycleStatus==='ARCHIVED')return null;
  if(candidate.location==='STORED'&&!candidate.parentContainerId&&!candidate.bodySlot)return null;
  if(old?.lifecycleStatus==='ACTIVE'&&['location','bodySlot','parentContainerId','slotCost'].every(key=>old[key as keyof Placement]===candidate[key as keyof Placement]))return null;
  return foreignPlacementMessage;
}
