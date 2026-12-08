import type {D1Database} from '@cloudflare/workers-types';
import type {Actor} from '@/domain/types';
import {HttpError} from './access';
import {inventoryWriteContext,ownItem,parseItem} from './inventory';
import {acquisitionValueProof} from './inventory-value-chain';
import {salePlan} from './commerce-sale-plan';
import {buybackValue} from '@/domain/commerce-buyback';
export type SaleInput={itemId:string;stockId:string;quantity:number;expectedRevision:number;expectedCarryRevision:number;expectedStockRevision:number;expectedMerchantRevision:number;clientRequestId:string};
export async function saleReceipt(db:D1Database,a:Actor,id:string,hash?:string){
 const row=await db.withSession('first-primary').prepare("SELECT request_hash,body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=? AND kind='sale'").bind(a.campaignId,a.id,id).first<{request_hash:string;body:string}>();
 if(row&&hash&&row.request_hash!==hash)throw new HttpError(409,'Diese Kennung gehört zu einem anderen Verkauf.');
 return row?JSON.parse(row.body):null;
}
export async function saleOffers(db:D1Database,actor:Actor,itemId:string){
 const a={...actor,gm:false,role:'player' as const},row=await ownItem(db,a,itemId),item=parseItem(row);
 if(!item||item.lifecycleStatus!=='ACTIVE'||item.location!=='STORED'||item.parentContainerId)throw new HttpError(409,'Gegenstand zuerst auspacken und einlagern.');
 const proof=await acquisitionValueProof(db,a.campaignId,a.id,item.id);
 if(!proof)throw new HttpError(409,'Für diesen Bestand fehlt ein passender bewerteter Erwerbsnachweis.');
 const offers=(await db.prepare("SELECT st.id stockId,st.version stockRevision,st.unit_price_minor price,m.id merchantId,m.name merchantName,m.version merchantRevision,m.buyback_basis_points basisPoints FROM commerce_stock st JOIN commerce_merchants m ON m.id=st.merchant_id AND m.campaign_id=st.campaign_id WHERE st.campaign_id=? AND st.catalog_item_id=? AND st.status='active' AND m.status='active' AND st.unit_price_minor>0 AND m.buyback_basis_points>0 ORDER BY m.name,st.id LIMIT 100").bind(a.campaignId,item.catalogItemId??item.merchantItemId??'').all<{stockId:string;stockRevision:number;price:number;merchantId:string;merchantName:string;merchantRevision:number;basisPoints:number}>()).results.map(o=>({...o,...buybackValue({originalUnitPriceMinor:proof.unitPriceMinor,currentUnitPriceMinor:o.price,basisPoints:o.basisPoints,quantity:1})})).filter(o=>o.unitPriceMinor>0);
 return {scope:a.campaignId+':'+a.id,itemId:item.id,itemName:item.name,quantity:item.quantity,revision:item.revision,offers};
}
export async function sellInventory(db:D1Database,actor:Actor,data:SaleInput){
 const a={...actor,gm:false,role:'player' as const};if(a.status!=='active')throw new HttpError(403,'Aktive Mitgliedschaft erforderlich.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)))),b=>b.toString(16).padStart(2,'0')).join('');
 const prior=await saleReceipt(db,a,data.clientRequestId,hash);if(prior)return {receipt:prior,replayed:true};
 const row=await ownItem(db,a,data.itemId),item=parseItem(row),offers=await saleOffers(db,a,data.itemId),offer=offers.offers.find(o=>o.stockId===data.stockId);
 if(!item||row.version!==data.expectedRevision||!offer||offer.stockRevision!==data.expectedStockRevision||offer.merchantRevision!==data.expectedMerchantRevision)throw new HttpError(409,'Bestand oder Rückkaufangebot wurde geändert. Bitte erneut prüfen.');
 if(data.quantity>item.quantity)throw new HttpError(400,'Die Verkaufsmenge überschreitet deinen Bestand.');
 const proof=await acquisitionValueProof(db,a.campaignId,a.id,item.id);if(!proof)throw new HttpError(409,'Erwerbsnachweis fehlt.');
 const context=await inventoryWriteContext(db,a,item.characterId);
 const account=await db.prepare("SELECT id,version,balance_minor balanceMinor FROM commerce_accounts WHERE campaign_id=? AND owner_id=? AND character_id=? AND currency='EUR'").bind(a.campaignId,a.id,item.characterId).first<{id:string;version:number;balanceMinor:number}>();
 const stock=await db.prepare('SELECT quantity FROM commerce_stock WHERE id=? AND campaign_id=?').bind(data.stockId,a.campaignId).first<{quantity:number}>();
 if(!account||!stock)throw new HttpError(409,'Geprüftes Eurokonto und Händlerbestand erforderlich.');
 const plan=salePlan({campaignId:a.campaignId,actorId:a.id,characterId:item.characterId,characterRevision:context.character.version,carryRevision:data.expectedCarryRevision,item:{id:row.id,title:row.title,body:row.body,version:row.version},quantityBefore:item.quantity,amount:data.quantity,reason:'Händlerrückkauf',account,stock:{id:data.stockId,version:offer.stockRevision,quantity:stock.quantity,unitPriceMinor:offer.price,merchantId:offer.merchantId,merchantRevision:offer.merchantRevision,basisPoints:offer.basisPoints},purchaseReceiptId:proof.receiptId,originalUnitPriceMinor:proof.unitPriceMinor,clientRequestId:data.clientRequestId,requestHash:hash,receiptId:'sale.'+crypto.randomUUID(),now:new Date().toISOString()});
 await db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
 const receipt=await saleReceipt(db,a,data.clientRequestId,hash);if(!receipt)throw new HttpError(409,'Inventar, Reservierung, Konto oder Angebot wurde gleichzeitig geändert. Es wurde nichts verkauft.');
 return {receipt,replayed:false};
}
