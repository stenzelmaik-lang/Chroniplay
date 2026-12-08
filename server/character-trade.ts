import type {D1Database} from '@cloudflare/workers-types';
import type {Actor} from '@/domain/types';
import {prepareTradePackage,assertTradePackageSize} from '@/domain/character-trade';
import {HttpError} from './access';
import {inventoryInputSchema,inventoryWriteContext,ownCharacters,recordBody,type InventoryRecord} from './inventory';
import {catalogAsset} from './item-catalog';
import {offerPlan,closeOfferPlan,type OfferedEntry} from './character-trade-plan';
import {acceptTradePlan,allowedSourceKeys,type AccountSnapshot} from './character-trade-accept-plan';
export {tradeInputSchema as tradeInput} from '@/domain/character-trade-intent';
import type {TradeInput} from '@/domain/character-trade-intent';
type TradeRow={id:string;campaign_id:string;seller_id:string;recipient_id:string;seller_character_id:string;root_item_id:string;client_request_id:string;request_hash:string;price_minor:number;status:'offered'|'accepted'|'cancelled'|'rejected';version:number;expires_at:string;created_at:string;updated_at:string;accepted_character_id:string|null};
type TradeItemRow={item_id:string;expected_revision:number;quantity:number;source_quantity:number;source_body:string;preview:string};
const personal=(a:Actor):Actor=>({...a,gm:false,role:'player'});
async function hashInput(input:TradeInput){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(input)))),b=>b.toString(16).padStart(2,'0')).join('');}
const memberSql="SELECT m.id,m.name FROM members m LEFT JOIN campaign_memberships cm ON cm.user_id=m.id AND cm.campaign_id=? WHERE ((cm.status='active' AND cm.role IN ('player','campaign_owner','campaign_gm')) OR (cm.user_id IS NULL AND m.campaign_id=? AND m.status='active'))";
export async function tradeMembers(db:D1Database,a:Actor){
 return (await db.prepare(memberSql+' AND m.id<>? ORDER BY m.name,m.id LIMIT 200').bind(a.campaignId,a.campaignId,a.id).all<{id:string;name:string}>()).results;
}
async function ownTrade(db:D1Database,a:Actor,id:string){
 const row=await db.prepare('SELECT * FROM commerce_trades WHERE id=? AND campaign_id=? AND (seller_id=? OR recipient_id=?)').bind(id,a.campaignId,a.id,a.id).first<TradeRow>();
 if(!row)throw new HttpError(404,'Eigenes Handelsangebot nicht gefunden.');return row;
}
async function entriesFor(db:D1Database,campaignId:string,id:string){return (await db.prepare('SELECT item_id,expected_revision,quantity,source_quantity,source_body,preview FROM commerce_trade_items WHERE campaign_id=? AND trade_id=? ORDER BY item_id').bind(campaignId,id).all<TradeItemRow>()).results;}
function publicPreview(row:TradeItemRow){
 const preview=JSON.parse(row.preview) as Record<string,unknown>;
 const {imageFileId}=preview;
 const visible=Object.fromEntries(['name','category','description','unitWeightGrams','slotCost','tags','catalogItemId','container','parentContainerId','weaponProfile','armorProfile'].filter(key=>key in preview).map(key=>[key,preview[key]]));
 return {...visible,quantity:row.quantity,sourceItemId:row.item_id,hasImage:typeof imageFileId==='string',asset:catalogAsset(typeof preview.catalogItemId==='string'?preview.catalogItemId:undefined)};
}
export async function tradesView(db:D1Database,a:Actor,offset=0){
 const rows=(await db.prepare("SELECT t.*,s.name seller_name,r.name recipient_name FROM commerce_trades t JOIN members s ON s.id=t.seller_id JOIN members r ON r.id=t.recipient_id WHERE t.campaign_id=? AND (t.seller_id=? OR t.recipient_id=?) ORDER BY CASE WHEN t.status='offered' AND t.expires_at>? THEN 0 ELSE 1 END,t.created_at DESC,t.id LIMIT 25 OFFSET ?").bind(a.campaignId,a.id,a.id,new Date().toISOString(),offset).all<TradeRow&{seller_name:string;recipient_name:string}>()).results;
 const count=await db.prepare('SELECT count(*) total FROM commerce_trades WHERE campaign_id=? AND (seller_id=? OR recipient_id=?)').bind(a.campaignId,a.id,a.id).first<{total:number}>();
 const trades=await Promise.all(rows.map(async row=>({id:row.id,revision:row.version,status:row.status==='offered'&&row.expires_at<=new Date().toISOString()?'expired':row.status,role:row.seller_id===a.id?'seller':'recipient',other:{id:row.seller_id===a.id?row.recipient_id:row.seller_id,name:row.seller_id===a.id?row.recipient_name:row.seller_name},priceMinor:row.price_minor,expiresAt:row.expires_at,createdAt:row.created_at,ownCharacterId:row.seller_id===a.id?row.seller_character_id:row.accepted_character_id,items:(await entriesFor(db,a.campaignId,row.id)).map(publicPreview)})));
 return {scope:a.campaignId+':'+a.id,characters:(await ownCharacters(db,personal(a))).filter(c=>c.own),members:await tradeMembers(db,a),trades,total:count?.total??0,offset,limit:25};
}
async function canOfferImage(db:D1Database,a:Actor,itemId:string,fileId:string){
 return !!await db.prepare("SELECT 1 ok FROM files f JOIN records r ON r.id=? AND r.campaign_id=f.campaign_id AND r.owner_id=? WHERE f.id=? AND f.campaign_id=? AND f.mime IN ('image/png','image/jpeg','image/webp') AND (f.owner_id=? OR EXISTS(SELECT 1 FROM inventory_media_grants g WHERE g.campaign_id=f.campaign_id AND g.item_id=r.id AND g.file_id=f.id AND g.owner_id=r.owner_id))").bind(itemId,a.id,fileId,a.campaignId,a.id).first();
}
function validateTransferSource(row:InventoryRecord){
 const body=recordBody(row),unknown=Object.keys(body).filter(key=>!(allowedSourceKeys as readonly string[]).includes(key));
 if(unknown.length)throw new HttpError(409,'Vor diesem Handel müssen alte Zusatzfelder geprüft werden: '+unknown.sort().join(', ')+'.');
 const {acquisition:_origin,lifecycleStatus:_lifecycle,...fields}=body;void _origin;void _lifecycle;
 if(!inventoryInputSchema.safeParse({...fields,name:row.title,visibility:row.visibility}).success)throw new HttpError(409,'Der angebotene Eintrag enthält ungeprüfte Inventarangaben. Bitte zuerst prüfen und speichern.');
 if(body.lifecycleStatus!=='ACTIVE'||!['STORED','BODY','BACKPACK'].includes(String(body.location)))throw new HttpError(409,'Den alten Gegenstand vor dem Anbieten einmal prüfen und speichern.');
 if(row.gm_body)throw new HttpError(409,'Ein Gegenstand mit Spielleitungsnotizen muss vor der Übertragung geprüft werden.');
 return body;
}
export async function tradePreview(db:D1Database,a:Actor,characterId:string,itemId:string,quantity:number,includeImages:boolean){
 const context=await inventoryWriteContext(db,personal(a),characterId);
 const byId=new Map(context.rows.map(row=>[row.id,row]));
 let parcel:ReturnType<typeof prepareTradePackage>;
 try{parcel=prepareTradePackage(context.items,itemId,quantity);}catch(e){throw new HttpError(409,(e as Error).message);}
 const sourceIds=JSON.stringify(parcel.entries.map(entry=>entry.id));
 if(await db.prepare("SELECT 1 ok FROM entities WHERE campaign_id=? AND id IN (SELECT value FROM json_each(?)) AND gm_body<>'' LIMIT 1").bind(a.campaignId,sourceIds).first())throw new HttpError(409,'Ein Gegenstand mit Spielleitungsnotizen muss vor der Übertragung geprüft werden.');
 const permittedImages=includeImages?new Set((await db.prepare("SELECT r.id FROM records r JOIN files f ON f.id=json_extract(r.body,'$.imageFileId') AND f.campaign_id=r.campaign_id WHERE r.campaign_id=? AND r.owner_id=? AND r.id IN (SELECT value FROM json_each(?)) AND f.mime IN ('image/png','image/jpeg','image/webp') AND (f.owner_id=? OR EXISTS(SELECT 1 FROM inventory_media_grants g WHERE g.campaign_id=r.campaign_id AND g.item_id=r.id AND g.file_id=f.id AND g.owner_id=r.owner_id))").bind(a.campaignId,a.id,sourceIds,a.id).all<{id:string}>()).results.map(row=>row.id)):new Set<string>();
 const entries:OfferedEntry[]=[];
 for(const entry of parcel.entries){
  const row=byId.get(entry.id);if(!row||row.owner_id!==a.id)throw new HttpError(404,'Eigener Paketeintrag nicht gefunden.');
  const body=validateTransferSource(row);
  const imageFileId=includeImages&&typeof body.imageFileId==='string'?body.imageFileId:undefined;
  if(imageFileId&&!permittedImages.has(row.id))throw new HttpError(409,'Das angebotene Bild besitzt keine übertragbare Freigabe. Biete den Gegenstand ohne persönliches Bild an.');
  const preview={sourceItemId:row.id,name:row.title,category:body.category,description:body.description??'',quantity:entry.quantity,unitWeightGrams:body.unitWeightGrams,slotCost:body.slotCost??1,tags:body.tags??[],catalogItemId:body.catalogItemId,container:body.container,parentContainerId:body.parentContainerId,weaponProfile:body.weaponProfile,armorProfile:body.armorProfile,imageFileId};
  entries.push({...entry,sourceBody:row.body,preview:JSON.stringify(preview)});
 }
 try{assertTradePackageSize(entries.map(entry=>({id:entry.id,title:byId.get(entry.id)!.title,body:entry.sourceBody,revision:entry.revision,quantity:entry.quantity,sourceQuantity:entry.sourceQuantity,preview:entry.preview})));}catch(e){throw new HttpError(409,(e as Error).message);}
 return {context,parcel,entries,items:entries.map(entry=>publicPreview({item_id:entry.id,expected_revision:entry.revision,quantity:entry.quantity,source_quantity:entry.sourceQuantity,source_body:entry.sourceBody,preview:entry.preview}))};
}
async function actorReceipt(db:D1Database,a:Actor,requestId:string,hash:string){
 const row=await db.withSession('first-primary').prepare("SELECT kind,request_hash,body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?").bind(a.campaignId,a.id,requestId).first<{kind:string;request_hash:string;body:string}>();
 if(row&&(row.kind!=='trade'||row.request_hash!==hash))throw new HttpError(409,'Diese Anfragekennung gehört zu einem anderen Auftrag.');return row?JSON.parse(row.body):null;
}
async function accountFor(db:D1Database,campaignId:string,characterId:string,ownerId:string):Promise<AccountSnapshot|undefined>{
 const row=await db.prepare('SELECT id,owner_id,currency,version,balance_minor FROM commerce_accounts WHERE campaign_id=? AND character_id=?').bind(campaignId,characterId).first<{id:string;owner_id:string;currency:string;version:number;balance_minor:number}>();
 if(row&&(row.owner_id!==ownerId||row.currency!=='EUR'))throw new HttpError(409,'Die Kontozuordnung muss nach einem Besitzerwechsel zuerst geprüft werden.');
 return row?{id:row.id,version:row.version,balanceMinor:row.balance_minor}:undefined;
}
export async function changeTrade(db:D1Database,a:Actor,input:TradeInput){
 if(a.status!=='active')throw new HttpError(403,'Aktive Mitgliedschaft erforderlich.');
 const hash=await hashInput(input),now=new Date().toISOString();
 if(input.action==='offer'){
  const replay=await db.prepare('SELECT id,request_hash FROM commerce_trades WHERE campaign_id=? AND seller_id=? AND client_request_id=?').bind(a.campaignId,a.id,input.clientRequestId).first<{id:string;request_hash:string}>();
  if(replay){if(replay.request_hash!==hash)throw new HttpError(409,'Diese Anfragekennung gehört zu einem anderen Angebot.');return {id:replay.id,replayed:true};}
  if(!(await tradeMembers(db,a)).some(m=>m.id===input.recipientId))throw new HttpError(404,'Aktiver Empfänger dieser Kampagne nicht gefunden.');
  const prepared=await tradePreview(db,a,input.characterId,input.itemId,input.quantity,input.includeImages),root=prepared.entries.find(entry=>entry.id===input.itemId)!;
  if(root.revision!==input.expectedRevision||prepared.context.carry.revision!==input.expectedCarryRevision)throw new HttpError(409,'Das Inventar wurde seit deiner Vorschau geändert. Bitte erneut prüfen.');
  const count=await db.prepare("SELECT count(*) n FROM commerce_trades WHERE campaign_id=? AND seller_id=? AND status='offered' AND expires_at>?").bind(a.campaignId,a.id,now).first<{n:number}>();if((count?.n??0)>=20)throw new HttpError(409,'Beende zuerst ein offenes Angebot. Gleichzeitig sind höchstens 20 möglich.');
  const id='trade.'+crypto.randomUUID(),plan=offerPlan({campaignId:a.campaignId,actorId:a.id,recipientId:input.recipientId,characterId:input.characterId,characterRevision:prepared.context.character.version,carryRevision:input.expectedCarryRevision,id,rootItemId:input.itemId,priceMinor:input.priceMinor,expiresAt:new Date(Date.parse(now)+input.expiresInHours*3600000).toISOString(),clientRequestId:input.clientRequestId,requestHash:hash,entries:prepared.entries,now});
  const result=await db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
  if(!result[0].meta.changes){const retry=await db.prepare('SELECT id,request_hash FROM commerce_trades WHERE campaign_id=? AND seller_id=? AND client_request_id=?').bind(a.campaignId,a.id,input.clientRequestId).first<{id:string;request_hash:string}>();if(retry&&retry.request_hash===hash)return {id:retry.id,replayed:true};throw new HttpError(409,'Inventar, Empfänger oder Reservierung wurde geändert. Es wurde kein Angebot angelegt.');}
  return {id,replayed:false};
 }
 if(input.action==='accept'){
  const replay=await actorReceipt(db,a,input.clientRequestId,hash);if(replay)return {id:input.tradeId,receipt:replay,replayed:true};
  const trade=await ownTrade(db,a,input.tradeId);if(trade.recipient_id!==a.id)throw new HttpError(403,'Nur der benannte Empfänger nimmt dieses Angebot an.');
  if(trade.status!=='offered'||trade.version!==input.expectedRevision||trade.expires_at<=now)throw new HttpError(409,'Dieses Angebot ist nicht mehr in diesem Stand offen. Bitte neu laden.');
  const buyer=await inventoryWriteContext(db,personal(a),input.characterId);
  const source=await db.prepare("SELECT r.* FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=? AND r.campaign_id=? AND r.owner_id=? AND r.kind='charaktere' AND e.type='CHARACTER' AND e.canon_status<>'GM_SECRET'").bind(trade.seller_character_id,a.campaignId,trade.seller_id).first<InventoryRecord>();
  if(!source)throw new HttpError(409,'Der anbietende Charakter ist nicht mehr verfügbar.');
  const sourceCarry=await db.prepare("SELECT version FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry'").bind('carry.'+trade.seller_character_id,a.campaignId,trade.seller_id).first<{version:number}>();
  const entries=await entriesFor(db,a.campaignId,trade.id),sourceRows=(await db.prepare("SELECT * FROM records WHERE campaign_id=? AND id IN (SELECT value FROM json_each(?))").bind(a.campaignId,JSON.stringify(entries.map(e=>e.item_id))).all<InventoryRecord>()).results,sourceById=new Map(sourceRows.map(row=>[row.id,row]));
  for(const entry of entries){const row=sourceById.get(entry.item_id);if(!row||row.title!==JSON.parse(entry.preview).name)throw new HttpError(409,'Das angebotene Paket hat sich geändert.');validateTransferSource(row);}
  const buyerAccount=trade.price_minor?await accountFor(db,a.campaignId,input.characterId,a.id):undefined;
  if(trade.price_minor&&!buyerAccount)throw new HttpError(409,'Für diesen bezahlten Handel benötigt dein Charakter zuerst ein zugeordnetes Eurokonto.');
  const sellerAccount=trade.price_minor?await accountFor(db,a.campaignId,trade.seller_character_id,trade.seller_id):undefined;
  let plan:ReturnType<typeof acceptTradePlan>;
  try{plan=acceptTradePlan({campaignId:a.campaignId,actorId:a.id,now,trade:{id:trade.id,expectedRevision:trade.version,sellerId:trade.seller_id,sellerCharacterId:trade.seller_character_id,recipientId:trade.recipient_id,rootItemId:trade.root_item_id,priceMinor:trade.price_minor,createdAt:trade.created_at,expiresAt:trade.expires_at},seller:{characterRevision:source.version,carryRevision:sourceCarry?.version??0},buyer:{characterId:input.characterId,characterRevision:buyer.character.version,carryRevision:buyer.carry.revision},entries:entries.map(entry=>({id:entry.item_id,title:sourceById.get(entry.item_id)!.title,body:entry.source_body,revision:entry.expected_revision,quantity:entry.quantity,sourceQuantity:entry.source_quantity,preview:entry.preview})),...(entries.some(entry=>entry.quantity<entry.source_quantity)?{splitItemId:'item.'+crypto.randomUUID()}:{}),...(trade.price_minor?{buyerAccount,sellerAccount:sellerAccount??{initialize:true as const,id:'account.'+trade.seller_character_id}}:{}),clientRequestId:input.clientRequestId,requestHash:hash,buyerReceiptId:'trade-receipt.'+crypto.randomUUID(),sellerReceiptId:'trade-receipt.'+crypto.randomUUID()});}catch{throw new HttpError(409,'Das Angebot kann in diesem Stand nicht abgeschlossen werden. Prüfe Guthaben, Paket und offene Freigaben mit dem Anbieter.');}
  const result=await db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params))),receipt=await actorReceipt(db,a,input.clientRequestId,hash);
  if(!receipt)throw new HttpError(409,'Das Angebot oder eines der Inventare wurde gleichzeitig geändert. Es wurde nichts übertragen. Bitte neu laden.');
  return {id:trade.id,receipt,replayed:result[0].meta.changes===0};
 }
 const trade=await ownTrade(db,a,input.tradeId),status=input.action==='cancel'?'cancelled':'rejected';
 if((input.action==='cancel'?trade.seller_id:trade.recipient_id)!==a.id)throw new HttpError(403,'Für diese Entscheidung bist du nicht der richtige Beteiligte.');
 if(trade.status===status)return {id:trade.id,replayed:true};
 const plan=closeOfferPlan({campaignId:a.campaignId,actorId:a.id,id:trade.id,expectedRevision:input.expectedRevision,action:status,now}),result=await db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
 if(!result[0].meta.changes)throw new HttpError(409,'Dieses Angebot wurde inzwischen geändert. Bitte neu laden.');return {id:trade.id,replayed:false};
}

export async function tradeRequestStatus(db:D1Database,a:Actor,requestId:string){
 const receipt=await db.withSession('first-primary').prepare("SELECT json_extract(body,'$.tradeId') trade_id FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=? AND kind='trade'").bind(a.campaignId,a.id,requestId).first<{trade_id:string}>();
 if(receipt)return {applied:true,id:receipt.trade_id};
 const offer=await db.withSession('first-primary').prepare('SELECT id FROM commerce_trades WHERE campaign_id=? AND seller_id=? AND client_request_id=?').bind(a.campaignId,a.id,requestId).first<{id:string}>();
 return offer?{applied:true,id:offer.id}:{applied:false};
}
export async function tradePhoto(db:D1Database,a:Actor,tradeId:string,itemId:string){
 const trade=await ownTrade(db,a,tradeId);
 if(trade.status!=='offered'||trade.expires_at<=new Date().toISOString())throw new HttpError(404,'Das Angebotsbild ist nicht mehr freigegeben. Bilder übertragener Gegenstände findest du im eigenen Inventar.');
 const item=await db.prepare("SELECT i.preview FROM commerce_trade_items i JOIN records r ON r.id=i.item_id AND r.campaign_id=i.campaign_id AND r.owner_id=? WHERE i.campaign_id=? AND i.trade_id=? AND i.item_id=? AND r.body=i.source_body AND r.version=i.expected_revision").bind(trade.seller_id,a.campaignId,trade.id,itemId).first<{preview:string}>();
 const fileId=item?JSON.parse(item.preview).imageFileId:undefined;
 if(typeof fileId!=='string')throw new HttpError(404,'Kein persönliches Bild freigegeben.');
 // Consent grants only this named offer preview, never the raw file endpoint.
 if(!await canOfferImage(db,{...a,id:trade.seller_id},itemId,fileId))throw new HttpError(404,'Das Angebotsbild ist nicht mehr verfügbar.');
 const file=await db.prepare("SELECT key,mime FROM files WHERE campaign_id=? AND id=? AND mime IN ('image/jpeg','image/png','image/webp')").bind(a.campaignId,fileId).first<{key:string;mime:string}>();
 if(!file)throw new HttpError(404,'Das Angebotsbild ist nicht mehr verfügbar.');return file;
}
