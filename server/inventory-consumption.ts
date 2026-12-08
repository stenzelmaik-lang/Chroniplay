import type {D1Database} from '@cloudflare/workers-types';
import type {Actor} from '@/domain/types';
import {HttpError} from './access';
import {inventoryWriteContext,ownItem,parseItem,recordBody} from './inventory';
import {findCatalogItem} from './item-catalog';
import {catalogConsumable} from '@/domain/inventory-consumption';
import {consumptionPlan} from './inventory-consumption-plan';
export type ConsumeInput={itemId:string;amount:number;reason:string;expectedRevision:number;expectedCarryRevision:number;clientRequestId:string};
export async function consumptionReceipt(db:D1Database,a:Actor,requestId:string,hash?:string){
 const row=await db.withSession('first-primary').prepare('SELECT request_hash,body FROM inventory_operations WHERE campaign_id=? AND actor_id=? AND client_request_id=? AND kind=\'consumption\'').bind(a.campaignId,a.id,requestId).first<{request_hash:string;body:string}>();
 if(row&&hash&&row.request_hash!==hash)throw new HttpError(409,'Diese Anfragekennung gehört zu einem anderen Verbrauch.');
 return row?JSON.parse(row.body):null;
}
export async function consumeInventory(db:D1Database,actor:Actor,data:ConsumeInput){
 const a:Actor={...actor,gm:false,role:'player'};
 if(a.status!=='active')throw new HttpError(403,'Aktive Mitgliedschaft erforderlich.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)))),b=>b.toString(16).padStart(2,'0')).join('');
 const existing=await consumptionReceipt(db,a,data.clientRequestId,hash);if(existing)return {receipt:existing,replayed:true};
 const row=await ownItem(db,a,data.itemId),item=parseItem(row),body=recordBody(row);
 if(!item||item.lifecycleStatus!=='ACTIVE'||!catalogConsumable(findCatalogItem(item.catalogItemId??''))||item.container)throw new HttpError(409,'Dieser Gegenstand ist kein aktiver verbrauchbarer Katalogeintrag. Eigene Gegenstände kannst du archivieren.');
 if(row.version!==data.expectedRevision)throw new HttpError(409,'Der Gegenstand wurde inzwischen geändert. Bitte neu laden.');
 if(data.amount>item.quantity)throw new HttpError(400,'Die Verbrauchsmenge überschreitet den Bestand.');
 if(body.lifecycleStatus===undefined)throw new HttpError(409,'Den alten Gegenstand vor dem Verbrauch einmal prüfen und speichern.');
 const context=await inventoryWriteContext(db,a,item.characterId);
 const plan=consumptionPlan({campaignId:a.campaignId,actorId:a.id,characterId:item.characterId,characterRevision:context.character.version,carryRevision:data.expectedCarryRevision,item:{id:row.id,title:row.title,body:row.body,version:row.version},quantityBefore:item.quantity,amount:data.amount,reason:data.reason,clientRequestId:data.clientRequestId,requestHash:hash,receiptId:'consumption.'+crypto.randomUUID(),now:new Date().toISOString()});
 const result=await db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
 const receipt=await consumptionReceipt(db,a,data.clientRequestId,hash);
 if(!receipt)throw new HttpError(409,'Inventar oder Handelsreservierung wurde geändert. Es wurde nichts verbraucht. Bitte neu laden.');
 return {receipt,replayed:result[0].meta.changes===0};
}
