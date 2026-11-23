import type {InventoryItem} from './inventory.ts';
import {inventoryLogistics} from './inventory-logistics.ts';

export type TradePackageEntry={id:string;revision:number;quantity:number;sourceQuantity:number};
export const MAX_TRADE_PACKAGE_BYTES=750000;
export function assertTradePackageSize(entries:unknown){
 if(new TextEncoder().encode(JSON.stringify(entries)).byteLength>MAX_TRADE_PACKAGE_BYTES)throw Error('Dieses Paket enthält zu viel Text. Bitte teile es auf mehrere Angebote auf.');
}
/** Identities/revisions/quantities only. Descriptions, media and other terms are
 * projected separately from validated records, never from arbitrary legacy JSON. */
export function prepareTradePackage(items:readonly InventoryItem[],rootId:string,quantity:number){
  const root=items.find(item=>item.id===rootId);
  if(!root||root.lifecycleStatus!=='ACTIVE')throw Error('Aktiver Gegenstand nicht gefunden.');
  if(root.parentContainerId)throw Error('Den Gegenstand vor einem eigenen Angebot bitte zuerst auspacken.');
  if(root.location!=='STORED'||root.status!=='Gelagert')throw Error('Den Gegenstand vor dem Anbieten bitte ins Lager legen.');
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>root.quantity)throw Error('Ungültige Angebotsmenge.');
  const state=inventoryLogistics(items);
  if(state.issues.length)throw Error(state.issues[0]);
  const selected:InventoryItem[]=[root],ids=new Set([root.id]);
  for(let index=0;index<selected.length;index++){
    for(const item of items){
      if(item.lifecycleStatus!=='ACTIVE'||item.parentContainerId!==selected[index].id)continue;
      if(ids.has(item.id))throw Error('Doppelte oder kreisförmige Paketzuordnung.');
      if(item.characterId!==root.characterId)throw Error('Paketinhalt gehört zu einem anderen Charakter.');
      ids.add(item.id);selected.push(item);
    }
    if(selected.length>32)throw Error('Ein Angebot umfasst höchstens 32 Einträge. Bitte größere Pakete vorher aufteilen.');
  }
  if((root.container||selected.length>1)&&quantity!==root.quantity)throw Error('Taschen werden mit ihrem vollständigen Inhalt angeboten.');
  for(const item of items.filter(item=>item.lifecycleStatus==='ARCHIVED')){
    const seen=new Set<string>();let parent=item.parentContainerId;
    while(parent&&!seen.has(parent)){
      if(ids.has(parent))throw Error('Ein archivierter Eintrag verweist noch auf diese Tasche. Bitte die Archivzuordnung zuerst prüfen.');
      seen.add(parent);parent=items.find(entry=>entry.id===parent)?.parentContainerId;
    }
  }
  for(const item of selected){
    if(!Number.isSafeInteger(item.unitWeightGrams)||item.unitWeightGrams!<0)throw Error('Vor dem Handel bitte das Stückgewicht der angebotenen Gegenstände erfassen.');
    if(item.container){
      const mass=state.items[item.id].contents;
      if(mass.unknownEntries)throw Error('Der Inhalt benötigt vollständige Stückgewichte.');
      if(mass.knownGrams>item.container.maxContentWeightGrams)throw Error('Die Gewichtsgrenze einer angebotenen Tasche ist überschritten.');
    }
  }
  return {rootId,split:quantity<root.quantity,entries:selected.map(item=>({id:item.id,revision:item.revision,quantity:item.id===rootId?quantity:item.quantity,sourceQuantity:item.quantity}))};
}

/** A prospective write also touches its ancestors: adding a fresh item to a
 * reserved bag cannot bypass a lock merely because the new item has no ID yet. */
export function tradeInventoryLocks(items:readonly InventoryItem[],id:string|undefined,candidate:{parentContainerId?:string}){
  const locked:string[]=id?[id]:[];
  let parent=candidate.parentContainerId;
  while(parent&&!locked.includes(parent)&&locked.length<14){locked.push(parent);parent=items.find(item=>item.id===parent)?.parentContainerId;}
  return locked;
}
