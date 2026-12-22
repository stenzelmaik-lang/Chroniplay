import {itemFacts} from './item-facts';
import type { D1Database } from '@cloudflare/workers-types';
import type { Actor } from '@/domain/types';
import { catalogDraftInventory } from '@/domain/item-catalog';
import { HttpError } from './database';
import { characterRecord, inventoryWriteContext, inventoryInputSchema, itemBody, selectCharacter } from './inventory';
import { findCatalogItem, catalogTradable } from './item-catalog';
import { purchasePlan } from './commerce-purchase-plan';
import {cancelPurchasePlan} from './commerce-cancel-plan';
import { customWareDraftInventory, wareResolver } from './commerce-wares';
import { salaryInfo } from './commerce-salary';

export type PurchaseInput={characterId:string;stockId:string;quantity:number;expectedStockRevision:number;clientRequestId:string};
type StoredReceipt={id:string;request_hash:string;body:string};
async function purchaseHash(data:PurchaseInput){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({kind:'purchase',characterId:data.characterId,stockId:data.stockId,expectedStockRevision:data.expectedStockRevision,quantity:data.quantity})))),byte=>byte.toString(16).padStart(2,'0')).join('');
}
async function cancelledPurchase(db:D1Database,a:Actor,requestId:string,hash:string){
 const row=await db.withSession('first-primary').prepare('SELECT request_hash FROM commerce_purchase_cancellations WHERE campaign_id=? AND actor_id=? AND client_request_id=?').bind(a.campaignId,a.id,requestId).first<{request_hash:string}>();
 if(row&&row.request_hash!==hash)throw new HttpError(409,'Diese Anfragekennung gehört zu einem anderen Kauf.');
 return !!row;
}
const personal=(a:Actor):Actor=>({...a,gm:false,role:'player'});
async function receiptFor(db:D1Database,a:Actor,requestId:string,hash:string){
  const row=await db.withSession('first-primary').prepare('SELECT id,request_hash,body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?').bind(a.campaignId,a.id,requestId).first<StoredReceipt>();
  if(row&&row.request_hash!==hash)throw new HttpError(409,'Diese Anfragekennung wurde bereits für einen anderen Auftrag verwendet.');
  return row?JSON.parse(row.body):null;
}
async function characterBody(db:D1Database,campaignId:string,id:string){
  const row=await db.prepare("SELECT body FROM records WHERE id=? AND campaign_id=? AND kind='charaktere'").bind(id,campaignId).first<{body:string}>();
  try{return row?JSON.parse(row.body) as Record<string,unknown>:{};}catch{return {};}
}
export async function commerceView(db:D1Database,a:Actor,characterId:string|null,merchantId:string|null){
  const selection=await selectCharacter(db,personal(a),characterId);
  const merchants=(await db.prepare("SELECT id,name,role,description,buyback_basis_points,version FROM commerce_merchants WHERE campaign_id=? AND status='active' ORDER BY name,id").bind(a.campaignId).all()).results;
  const chosen=merchants.find(m=>m.id===merchantId);
  const resolve=chosen?await wareResolver(db,a.campaignId):null;
  const stock=chosen&&resolve?(await db.prepare("SELECT id,catalog_item_id,unit_price_minor,quantity,version FROM commerce_stock WHERE campaign_id=? AND merchant_id=? AND status='active' AND unit_price_minor>0 ORDER BY catalog_item_id LIMIT 1000").bind(a.campaignId,chosen.id).all<{id:string;catalog_item_id:string;unit_price_minor:number;quantity:number;version:number}>()).results.flatMap(row=>{
    const item=resolve(row.catalog_item_id);return item?[{id:row.id,catalogItemId:item.id,name:item.name,category:item.category,description:item.description,unitWeightGrams:item.unitWeightGrams,stackLimit:item.stackLimit,unitPriceMinor:row.unit_price_minor,quantity:row.quantity,revision:row.version,asset:item.asset,rules:itemFacts(item.id)}]:[];
  }):[];
  const wallet=selection.selected?await db.prepare("SELECT id,balance_minor,currency,version FROM commerce_accounts WHERE campaign_id=? AND character_id=? AND owner_id=?").bind(a.campaignId,selection.selected.id,a.id).first<{id:string;balance_minor:number;currency:string;version:number}>():null;
  const receipts=selection.selected?(await db.prepare("SELECT id,kind,body,created_at FROM commerce_receipts WHERE campaign_id=? AND kind IN ('purchase','sale','trade','adjustment') AND json_extract(body,'$.characterId')=? AND (actor_id=? OR (?=1 AND kind='adjustment')) ORDER BY created_at DESC,id DESC LIMIT 100").bind(a.campaignId,selection.selected.id,a.id,wallet?1:0).all<{id:string;kind:string;body:string;created_at:string}>()).results.map(row=>({id:row.id,kind:row.kind,body:JSON.parse(row.body),createdAt:row.created_at})):[];
  const salary=selection.selected?await salaryInfo(db,a.campaignId,selection.selected.id,await characterBody(db,a.campaignId,selection.selected.id)):null;
  let estateListings=0;try{estateListings=(await db.prepare("SELECT count(*) n FROM estate_offers WHERE campaign_id=? AND status='active'").bind(a.campaignId).first<{n:number}>())?.n??0;}catch{estateListings=0;}
  return {estateListings,salary,scope:a.campaignId+':'+a.id,characters:selection.characters,selectedCharacter:selection.selected,requiresCharacterSelection:selection.characters.length>1&&!selection.selected,wallet:wallet?{id:wallet.id,balanceMinor:wallet.balance_minor,currency:wallet.currency,revision:wallet.version}:null,merchants,selectedMerchant:chosen??null,stock,receipts};
}
export async function purchase(db:D1Database,a:Actor,data:PurchaseInput){
  const character=await characterRecord(db,personal(a),data.characterId);
  if(a.status!=='active'||character.owner_id!==a.id)throw new HttpError(404,'Eigener aktiver Charakter nicht gefunden.');
  const requestHash=await purchaseHash(data);
  const existing=await receiptFor(db,a,data.clientRequestId,requestHash);
  if(existing)return {receipt:existing,replayed:true};
  if(await cancelledPurchase(db,a,data.clientRequestId,requestHash))throw new HttpError(409,'Diese Kaufanfrage wurde beendet. Dafür wird nichts mehr gebucht.');
  const context=await inventoryWriteContext(db,personal(a),data.characterId);
  const account=await db.prepare("SELECT id,balance_minor,version FROM commerce_accounts WHERE campaign_id=? AND character_id=? AND owner_id=? AND currency='EUR'").bind(a.campaignId,data.characterId,a.id).first<{id:string;balance_minor:number;version:number}>();
  if(!account)throw new HttpError(409,'Für diesen Charakter wurde noch kein geprüftes Eurokonto eingerichtet. Alte Finanzprofile bleiben erhalten.');
  const stock=await db.prepare("SELECT s.id,s.catalog_item_id,s.unit_price_minor,s.quantity,s.version FROM commerce_stock s JOIN commerce_merchants m ON m.id=s.merchant_id AND m.campaign_id=s.campaign_id WHERE s.id=? AND s.campaign_id=? AND s.status='active' AND m.status='active' AND s.unit_price_minor>0").bind(data.stockId,a.campaignId).first<{id:string;catalog_item_id:string;unit_price_minor:number;quantity:number;version:number}>();
  const template=stock?(await wareResolver(db,a.campaignId))(stock.catalog_item_id):undefined,catalogTemplate=template&&!template.custom?findCatalogItem(template.id):undefined;
  if(!stock||!template||(!template.custom&&(!catalogTemplate||!catalogTradable(template.id))))throw new HttpError(404,'Aktives bewertetes Angebot nicht gefunden.');
  if(data.expectedStockRevision!==stock.version)throw new HttpError(409,'Dieses Angebot wurde geändert. Bitte den aktuellen Preis und Bestand prüfen.');
  if(data.quantity>stock.quantity)throw new HttpError(409,'So viele Gegenstände sind nicht mehr verfügbar.');
  if(data.quantity>template.stackLimit)throw new HttpError(400,`Für diesen Gegenstand sind höchstens ${template.stackLimit} Stück pro Kauf möglich.`);
  const total=stock.unit_price_minor*data.quantity;
  if(!Number.isSafeInteger(total)||total>9_000_000_000_000)throw new HttpError(400,'Der Gesamtpreis ist zu groß.');
  if(total>account.balance_minor)throw new HttpError(409,'Das Guthaben dieses Charakters reicht nicht.');
  const item=inventoryInputSchema.parse({...(catalogTemplate?catalogDraftInventory(catalogTemplate,data.characterId,'private'):customWareDraftInventory(template,data.characterId)),quantity:data.quantity});
  const plan=purchasePlan({campaignId:a.campaignId,actorId:a.id,characterId:data.characterId,characterRevision:context.character.version,carryRevision:context.carry.revision,
    account:{id:account.id,version:account.version,balanceMinor:account.balance_minor},stock:{id:stock.id,version:stock.version,quantity:stock.quantity,unitPriceMinor:stock.unit_price_minor,catalogItemId:template.id},
    quantity:data.quantity,itemId:'item.'+crypto.randomUUID(),itemName:template.name,itemBody:itemBody(item),clientRequestId:data.clientRequestId,requestHash,receiptId:'purchase.'+crypto.randomUUID(),now:new Date().toISOString()});
  const result=await db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
  const committed=await receiptFor(db,a,data.clientRequestId,requestHash);
  if(!committed)throw new HttpError(409,'Konto, Bestand oder Inventar wurde gleichzeitig geändert. Bitte erneut versuchen.');
  return {receipt:committed,replayed:result[1].meta.changes===0};
}

export async function purchaseReceipt(db:D1Database,a:Actor,requestId:string){
  const row=await db.withSession('first-primary').prepare("SELECT body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=? AND kind='purchase'").bind(a.campaignId,a.id,requestId).first<{body:string}>();
  return row?JSON.parse(row.body):null;
}

export async function cancelPurchase(db:D1Database,a:Actor,data:PurchaseInput){
 if(a.status!=='active')throw new HttpError(403,'Aktive Mitgliedschaft erforderlich.');
 const hash=await purchaseHash(data),statement=cancelPurchasePlan({campaignId:a.campaignId,actorId:a.id,clientRequestId:data.clientRequestId,requestHash:hash,now:new Date().toISOString()});
 await db.prepare(statement.sql).bind(...statement.params).run();
 const receipt=await receiptFor(db,a,data.clientRequestId,hash);
 if(receipt)return {receipt,cancelled:false};
 if(await cancelledPurchase(db,a,data.clientRequestId,hash))return {receipt:null,cancelled:true};
 throw new HttpError(503,'Der Kaufstatus konnte nicht sicher abgeschlossen werden. Die ursprüngliche Anfrage bleibt offen.');
}
