import {itemFacts} from './item-facts';
import {z} from 'zod';
import type {D1Database} from '@cloudflare/workers-types';
import {gmOnly,HttpError,type Actor} from './access';
import {characterRecord,selectCharacter} from './inventory';
import {catalogTradable,findCatalogItem} from './item-catalog';
import templates from '@/data/item-catalog/merchants.json';
import {merchantPlan,stockPlan,adjustmentPlan} from './commerce-management-plan';
import {managementInput} from '../domain/commerce-management-intent';
import {listCustomWares,wareResolver} from './commerce-wares';
export {managementInput};

type Receipt={id:string;request_hash:string;body:string};
/** Merchant templates with the tradable catalog offers the SL can take over as draft stock (prices are catalog suggestions). */
let templateCache:ReturnType<typeof buildTemplates>|undefined;
function buildTemplates(){
  return templates.map(t=>({...t,offers:t.catalogItemIds.flatMap(id=>{const item=findCatalogItem(id);if(!item||!catalogTradable(id))return [];return [{id,name:item.name,priceMinor:item.price.minorUnits>0?item.price.minorUnits:null,availability:item.availability,stackLimit:item.stackLimit}];})}));
}
function templateView(){return templateCache??=buildTemplates();}
async function existing(db:D1Database,a:Actor,requestId:string,hash:string){
  const row=await db.prepare('SELECT id,request_hash,body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?').bind(a.campaignId,a.id,requestId).first<Receipt>();
  if(row&&row.request_hash!==hash)throw new HttpError(409,'Diese Anfragekennung gehört bereits zu einem anderen Auftrag.');
  return row?JSON.parse(row.body):null;
}
export async function manageCommerce(db:D1Database,a:Actor,input:z.infer<typeof managementInput>){
  gmOnly(a);
  const requestHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(input)))),byte=>byte.toString(16).padStart(2,'0')).join('');
  const replay=await existing(db,a,input.clientRequestId,requestHash);if(replay)return {receipt:replay,replayed:true};
  const base={campaignId:a.campaignId,actorId:a.id,clientRequestId:input.clientRequestId,requestHash,receiptId:'commerce.'+crypto.randomUUID(),now:new Date().toISOString()};
  let plan;
  if(input.action==='merchant'){
    if((input.expectedRevision>0)!==!!input.id)throw new HttpError(400,'Händlerkennung und Stand passen nicht zusammen.');
    const twin=input.id?null:await db.prepare("SELECT id FROM commerce_merchants WHERE campaign_id=? AND lower(trim(name))=lower(trim(?)) AND status<>'archived'").bind(a.campaignId,input.name).first<{id:string}>();
    if(twin)throw new HttpError(409,'Einen Händler mit diesem Namen gibt es bereits. Bearbeite den vorhandenen oder archiviere ihn zuerst.');
    plan=merchantPlan({...base,...input,id:input.id??'merchant.'+crypto.randomUUID()});
  }else if(input.action==='stock'){
    if((input.expectedRevision>0)!==!!input.id)throw new HttpError(400,'Angebotskennung und Stand passen nicht zusammen.');
    if(!(await wareResolver(db,a.campaignId))(input.catalogItemId))throw new HttpError(400,'Dieser Katalogeintrag ist keine reguläre Handelsware.');
    if(input.status==='active'&&input.unitPriceMinor===null)throw new HttpError(400,'Ein freigegebenes Angebot benötigt einen bewusst festgelegten Preis.');
    plan=stockPlan({...base,...input,id:input.id??'stock.'+crypto.randomUUID()});
  }else{
    const character=await characterRecord(db,a,input.characterId);
    const account=await db.prepare('SELECT id,owner_id,balance_minor,version FROM commerce_accounts WHERE campaign_id=? AND character_id=?').bind(a.campaignId,input.characterId).first<{id:string;owner_id:string;balance_minor:number;version:number}>();
    if(account&&account.owner_id!==character.owner_id)throw new HttpError(409,'Die Kontozuordnung muss nach dem Besitzerwechsel zuerst geprüft werden.');
    const next=(account?.balance_minor??0)+input.deltaMinor;
    if(!Number.isSafeInteger(next)||next<0||next>9_000_000_000_000)throw new HttpError(409,'Diese Buchung überschreitet den zulässigen Kontostand.');
    plan=adjustmentPlan({...base,...input,characterRevision:character.version,ownerId:character.owner_id,accountId:account?.id??'account.'+input.characterId,accountRevision:account?.version??0,balanceMinor:account?.balance_minor??0});
  }
  const results=await db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
  const receipt=await existing(db,a,input.clientRequestId,requestHash);
  if(!receipt)throw new HttpError(409,'Der Eintrag wurde gleichzeitig geändert oder ist nicht mehr verfügbar. Bitte den aktuellen Stand laden.');
  return {receipt,replayed:results[0].meta.changes===0};
}
export async function commerceManagementView(db:D1Database,a:Actor,merchantId:string|null){
  gmOnly(a);
  const [merchants,selection]=await Promise.all([
    db.prepare('SELECT id,name,role,description,gm_notes,status,buyback_basis_points,version FROM commerce_merchants WHERE campaign_id=? ORDER BY name,id').bind(a.campaignId).all(),
    selectCharacter(db,a,null),
  ]);
  const selected=merchants.results.find(row=>row.id===merchantId);
  const resolve=await wareResolver(db,a.campaignId);
  const stock=selected?(await db.prepare('SELECT id,catalog_item_id,unit_price_minor,quantity,status,version FROM commerce_stock WHERE campaign_id=? AND merchant_id=? ORDER BY catalog_item_id').bind(a.campaignId,merchantId).all<{id:string;catalog_item_id:string;unit_price_minor:number|null;quantity:number;status:string;version:number}>()).results.map(row=>{const ware=resolve(row.catalog_item_id,false);return {...row,rules:itemFacts(row.catalog_item_id),name:ware?.name??row.catalog_item_id,category:ware?.category??'Sonstiges',custom:!!ware?.custom,asset:ware?.asset};}):[];
  return {scope:a.campaignId+':'+a.id,merchants:merchants.results,selectedMerchant:selected??null,stock,characters:selection.characters,templates:templateView(),customWares:await listCustomWares(db,a.campaignId)};
}

export async function managementReceipt(db:D1Database,a:Actor,requestId:string){
 gmOnly(a);
 const row=await db.prepare("SELECT body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=? AND kind IN ('merchant','stock','adjustment')").bind(a.campaignId,a.id,requestId).first<{body:string}>();
 return row?JSON.parse(row.body):null;
}
