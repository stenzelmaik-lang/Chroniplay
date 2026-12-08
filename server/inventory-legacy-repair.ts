import type {D1Database} from '@cloudflare/workers-types';
import type {Actor} from './access';
import {HttpError} from './access';
import {characterRecord,itemRows,parseItem,recordBody,inventoryInputSchema,validateImage} from './inventory';
import type {LegacyRepairInput} from '../domain/inventory-legacy-repair';
import {legacyRepairPlan} from './inventory-legacy-repair-plan';
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
async function operationId(a:Actor,requestId:string){return 'inventory-repair.'+await hash(a.campaignId+':'+a.id+':'+requestId);}
async function source(db:D1Database,a:Actor,characterId:string,itemId:string){
 const character=await characterRecord(db,{...a,gm:false,role:'player'},characterId);
 const row=(await itemRows(db,a,characterId)).find(r=>r.id===itemId&&r.owner_id===a.id);
 if(!row)throw new HttpError(404,'Eigener Altgegenstand nicht gefunden.');
 if(row.visibility!=='private')throw new HttpError(409,'Diese gezielte Reparatur schützt zunächst private Altbestände. Geteilte Inhalte benötigen eine gesonderte Prüfung ihrer Freigaben.');
 if(parseItem(row))throw new HttpError(409,'Der Gegenstand ist lesbar. Bitte den normalen Editor verwenden.');
 const previous=recordBody(row);
 if(previous.slotCost!==undefined&&(!Number.isInteger(previous.slotCost)||Number(previous.slotCost)<1||Number(previous.slotCost)>20))throw new HttpError(409,'Die alte Trageplatzangabe benötigt eine gesonderte Prüfung. Sie wird hier nicht geraten.');
 if(previous.parentContainerId||previous.container||previous.lifecycleStatus==='ARCHIVED'||previous.acquisition&&typeof previous.acquisition==='object'&&['purchase','trade'].includes(String((previous.acquisition as {kind?:string}).kind)))throw new HttpError(409,'Taschenbeziehungen, archivierte oder nachgewiesene Erwerbsbestände müssen gesondert geprüft werden. Keine freie Umdeutung.');
 return {row,character,previous};
}
export async function legacyRepairStatus(db:D1Database,a:Actor,requestId:string){
 const row=await db.withSession('first-primary').prepare("SELECT payload FROM world_events WHERE id=? AND campaign_id=? AND actor_id=? AND type='inventory.legacy-repair'").bind(await operationId(a,requestId),a.campaignId,a.id).first<{payload:string}>();
 return row?JSON.parse(row.payload) as {receipt:unknown;requestHash:string}:null;
}
export async function legacyRepairSource(db:D1Database,a:Actor,characterId:string,itemId:string){
 const {row}=await source(db,a,characterId,itemId);
 return {itemId:row.id,name:row.title,originalBody:row.body,sourceHash:await hash(row.body),revision:row.version};
}
export async function repairLegacyItem(db:D1Database,a:Actor,input:LegacyRepairInput){
 if(a.status!=='active')throw new HttpError(403,'Aktive Mitgliedschaft erforderlich.');
 const requestHash=await hash(JSON.stringify(input)),prior=await legacyRepairStatus(db,a,input.clientRequestId);
 if(prior){if(prior.requestHash!==requestHash)throw new HttpError(409,'Diese Kennung gehört zu einer anderen Korrektur.');return {receipt:prior.receipt,replayed:true};}
 const {row,character,previous}=await source(db,a,input.characterId,input.itemId);
 if(row.version!==input.expectedRevision||await hash(row.body)!==input.sourceHash)throw new HttpError(409,'Der Originalbestand wurde geändert. Bitte erneut prüfen.');
 const image=typeof previous.imageFileId==='string'?previous.imageFileId:undefined;
 await validateImage(db,a,image,row.visibility,image);
 const body={...previous,characterId:input.characterId,category:input.category,description:input.description,quantity:input.quantity,status:'Gelagert',location:'STORED',lifecycleStatus:'ACTIVE',slotCost:previous.slotCost??1,unitWeightGrams:input.unitWeightGrams??undefined,weightKg:typeof previous.weightKg==='number'&&Number.isFinite(previous.weightKg)&&previous.weightKg>=0&&previous.weightKg<=100000?previous.weightKg:undefined,imageFileId:image,tags:Array.isArray(previous.tags)&&previous.tags.every(v=>typeof v==='string'&&v.trim().length>0&&v.length<=60)&&previous.tags.length<=20?previous.tags:[],acquisition:{kind:'legacy'},weaponProfile:undefined,armorProfile:undefined,bodySlot:undefined,parentContainerId:undefined,container:undefined,catalogItemId:undefined,testData:previous.testData===true};
 // Validate only known fields; original extension fields remain in the body and
 // the complete original bytes remain in the private repair audit receipt.
 const {acquisition:_acquisition,lifecycleStatus:_lifecycle,...known}=body;void _acquisition;void _lifecycle;
 const data=inventoryInputSchema.safeParse(Object.fromEntries(Object.entries({...known,name:input.name,visibility:row.visibility}).filter(([key])=>['characterId','name','visibility','category','description','quantity','status','location','slotCost','unitWeightGrams','weightKg','imageFileId','tags','weaponProfile','armorProfile','bodySlot','parentContainerId','container','catalogItemId','testData'].includes(key))));
 if(!data.success)throw new HttpError(400,data.error.issues[0].message);
 const plan=legacyRepairPlan({campaignId:a.campaignId,actorId:a.id,characterId:character.id,characterRevision:character.version,carryRevision:input.expectedCarryRevision,item:{id:row.id,title:row.title,body:row.body,version:row.version,visibility:row.visibility},nextTitle:input.name,nextBody:JSON.stringify(body),sourceHash:input.sourceHash,requestHash,clientRequestId:input.clientRequestId,receiptId:await operationId(a,input.clientRequestId),reason:input.reason,now:new Date().toISOString()});
 await db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
 const result=await legacyRepairStatus(db,a,input.clientRequestId);
 if(!result)throw new HttpError(409,'Quelle, Trageprofil, Besitz oder Abhängigkeiten wurden geändert. Es wurde nichts repariert.');
 if(result.requestHash!==requestHash)throw new HttpError(409,'Diese Kennung gehört zu einer anderen Korrektur.');
 return {receipt:result.receipt,replayed:false};
}
