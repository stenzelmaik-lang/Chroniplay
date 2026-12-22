/** Ausrüstung ausspielen: eine Karte auf dem Tisch wird zum Würfelpool.
 * Regeln stehen in domain/weapon-rules.ts, Werte im Bogen und im Katalog. Der Browser schickt nur die Ansage (Distanz,
 * Feuerart …); Pool, Schwierigkeit, Würfel, Munition und Schaden rechnet allein der Server. Jeder Wurf ist ein normales
 * Würfelereignis des Abends und damit für die ganze Runde sichtbar. */
import {z} from 'zod';
import ruleBook from '@/data/item-catalog/weapon-rules.json';
import {database,gmOnly,HttpError,type Actor} from './access';
import {characterBody} from './character-engine-service';
import {catalogAsset,findCatalogItem} from './item-catalog';
import {figureForCombat} from './live-figures';
import {itemRows,inventoryWriteContext,ownItem,parseItem,recordBody,type InventoryRecord} from './inventory';
import {liveRoomKey,type LiveRoom} from './live-game';
import {prior,rateLimit,replay} from './live-checks';
import {stageRoom,storedStage} from './live-stage';
import {consumptionPlan} from './inventory-consumption-plan';
import {changeCharacterVitals} from './live-vitals';
import {previewCharacter} from './w10-preview';
import {readVitals} from '@/domain/character-vitals';
import type {InventoryItem} from '@/domain/inventory';
import type {LegacyRecordRow} from '@/domain/legacy';
import {liveRoll,type LiveEvent} from '@/domain/live-game';
import {stageVisible} from '@/domain/live-stage';
import {catalogConsumable} from '@/domain/inventory-consumption';
import {W10_ABILITY_KEYS,W10_ATTRIBUTE_KEYS} from '@/domain/trait-ids';
import type {V20Report} from '@/domain/w10';
import {healthOf} from '@/domain/standard-figures';
import {evaluateV20} from '@/domain/w10-core';
import {deriveW10Preview} from '@/domain/w10-selection';
import {armsOf,canCarryWeapon,deriveFigureSoak,figureTraits,hurtAfter,loadFigure} from '@/domain/figure-arms';
import {accessoryFits,attackCovers,attackRanges,attackZones,customWeapon,damageKindLabels,damageLevels,damageText,deriveAttack,deriveDamage,deriveSoak,equipmentBonus,modeLabels,roundsLeft,WEAPON_RULES_VERSION,
 type AccessoryRules,type AmmoRules,type Arsenal,type AttackTraits,type CombatItemAction,type CombatRef,type CombatResolution,type CombatView,type DamageKind,type DamageResult,type RulePart,type WeaponRuleBook,type WeaponRules} from '@/domain/weapon-rules';

const book=ruleBook as unknown as WeaponRuleBook;
const uuid=z.string().uuid(),itemKey=z.string().startsWith('item.').max(160);
const common={sessionId:z.string().min(1).max(160),runId:uuid};
const choice=z.object({mode:z.enum(['single','burst','auto']),range:z.enum(attackRanges),aim:z.number().int().min(0).max(10),cover:z.enum(attackCovers),zone:z.enum(attackZones),dark:z.boolean(),dice:z.number().int().min(-10).max(10),difficulty:z.number().int().min(-4).max(4)}).strict();
export const combatCommandSchema=z.discriminatedUnion('action',[
 z.object({...common,action:z.literal('attack'),eventId:uuid,itemId:itemKey,accessoryIds:z.array(itemKey).max(6).default([]),choice}).strict(),
 z.object({...common,action:z.literal('figureArm'),figureId:uuid,weaponId:itemKey.nullable(),ammoId:itemKey.nullable()}).strict(),
 z.object({...common,action:z.literal('figureAttack'),eventId:uuid,figureId:uuid,weaponId:itemKey,accessoryIds:z.array(itemKey).max(6).default([]),open:z.boolean(),choice}).strict(),
 z.object({...common,action:z.literal('damage'),eventId:uuid,attackId:uuid}).strict(),
 z.object({...common,action:z.literal('reload'),itemId:itemKey,ammoItemId:itemKey}).strict(),
 z.object({...common,action:z.literal('check'),eventId:uuid,itemId:itemKey,actionId:z.string().min(1).max(80),difficulty:z.number().int().min(2).max(10)}).strict(),
 z.object({...common,action:z.literal('soak'),eventId:uuid,damageId:uuid,open:z.boolean(),target:z.discriminatedUnion('kind',[
  z.object({kind:z.literal('character'),characterId:z.string().min(1).max(100)}).strict(),
  z.object({kind:z.literal('figure'),figureId:uuid}).strict(),
  z.object({kind:z.literal('manual'),name:z.string().trim().min(1).max(80),victim:z.enum(['vampire','mortal']),stamina:z.number().int().min(0).max(10),fortitude:z.number().int().min(0).max(10),armor:z.number().int().min(0).max(10)}).strict()])}).strict(),
 z.object({...common,action:z.literal('apply'),damageId:uuid}).strict(),
]);
export type CombatCommand=z.infer<typeof combatCommandSchema>;

type Body=Record<string,unknown>;
type StoredEvent=LiveEvent&{context:string;sessionId:string;request:string;combatRef?:CombatRef};
const eventKey=(id:string)=>'live-event:'+id;
const dots=(source:unknown,key:string)=>{const value=source&&typeof source==='object'?(source as Body)[key]:undefined;return Number.isSafeInteger(value)&&(value as number)>=0?value as number:null;};
const discipline=(body:Body,name:string)=>{const row=Array.isArray(body.disciplines)?(body.disciplines as Body[]).find(d=>d?.name===name):undefined;return Math.min(10,dots(row,'value')??0);};
const idOf=(map:Readonly<Record<string,string>>,label:string)=>Object.keys(map).find(key=>map[key]===label);

function weaponOf(item:InventoryItem):WeaponRules|null{
 if(item.category!=='Waffe')return null;
 return (item.catalogItemId?book.weapons[item.catalogItemId]:undefined)??(item.catalogItemId?null:customWeapon(item.weaponProfile));
}
function armorOf(item:InventoryItem){
 if(item.category!=='Schutz / Rüstung')return null;
 if(item.armorProfile?.armorValue||item.armorProfile?.armorClass)return {value:Math.floor(item.armorProfile.armorValue??item.armorProfile.armorClass??0),dexterityPenalty:item.armorProfile.dexterityPenalty??0};
 const combat=item.catalogItemId?findCatalogItem(item.catalogItemId)?.combat:undefined;
 return combat&&'armor' in combat?combat.armor:null;
}
/** Getragen zählt nur, was am Oberkörper liegt; mehrere Schichten addieren sich nicht, die beste gilt. */
function wornArmor(items:InventoryItem[]){
 return items.filter(i=>i.location==='BODY'&&(i.bodySlot==='TORSO'||i.bodySlot==='OUTERWEAR')).map(armorOf).filter(a=>!!a).sort((x,y)=>y.value-x.value)[0]??{value:0,dexterityPenalty:0};
}
const carried=(item:InventoryItem,all:InventoryItem[])=>{
 if(item.lifecycleStatus!=='ACTIVE'||item.location==='STORED')return false;
 return !item.parentContainerId||all.find(i=>i.id===item.parentContainerId)?.location!=='STORED';
};
type Loaded={rounds:number|null;ammoId:string|null};
/** Ladezustand am Gegenstand. Eine Waffe, die noch nie am Tisch war, gilt als voll geladen mit Standardmunition. */
function loadedOf(body:Body,weapon:WeaponRules):Loaded{
 if(weapon.kind!=='ranged'||!weapon.capacity)return {rounds:null,ammoId:null};
 const state=body.combat as Body|undefined,rounds=dots(state,'rounds'),ammoId=typeof state?.ammoId==='string'&&book.ammo[state.ammoId]?state.ammoId:null;
 return {rounds:Math.min(weapon.capacity,rounds??weapon.capacity),ammoId};
}
const ammoOf=(loaded:Loaded):AmmoRules|null=>loaded.ammoId?book.ammo[loaded.ammoId]:null;
const spentOf=(row:InventoryRecord)=>dots(recordBody(row),'roundsSpent')??0;

function traitsOf(body:Body,weapon:WeaponRules,items:InventoryItem[]):{traits:AttackTraits|null;blocked:string|null}{
 const attribute=dots(body.attributes,weapon.attack.attribute),strength=dots(body.attributes,'Körperkraft'),perception=dots(body.attributes,'Wahrnehmung');
 if(attribute===null||strength===null||perception===null)return {traits:null,blocked:'Im Bogen fehlen Attribute. Ergänze sie zuerst.'};
 const health=readVitals(body).health;
 if(health.status!=='active'||health.penalty===null)return {traits:null,blocked:'Deine Figur ist außer Gefecht und kann nicht handeln.'};
 return {traits:{attribute,ability:dots(body.skills,weapon.attack.ability)??0,strength,perception,potence:discipline(body,'Potenz'),wounds:health.penalty,armorPenalty:wornArmor(items).dexterityPenalty},blocked:null};
}

type Played={row:InventoryRecord;item:InventoryItem;rows:InventoryRecord[];items:InventoryItem[];character:LegacyRecordRow;body:Body};
/** Eigener, mitgeführter Gegenstand, der als Karte auf dem Tisch liegt, samt ausgewählter, spielbereiter Figur. */
async function playedItem(a:Actor,userId:string,sessionId:string,itemId:string,room:LiveRoom):Promise<Played>{
 if(a.gm)throw new HttpError(403,'Ausgespielte Gegenstände führt die Person, der sie gehören.');
 const db=database(),row=await ownItem(db,a,itemId),item=parseItem(row);
 if(row.owner_id!==a.id||!item)throw new HttpError(404,'Eigener Gegenstand nicht gefunden.');
 if(!storedStage(room).objects.some(o=>o.kind!=='note'&&o.item?.itemId===itemId&&o.ownerId===a.id))throw new HttpError(409,'Lege den Gegenstand zuerst als Karte auf den Tisch.');
 const {row:character,body}=await previewCharacter(a,userId,sessionId,item.characterId);
 const rows=await itemRows(db,a,item.characterId),items=rows.map(parseItem).filter((i):i is InventoryItem=>!!i&&i.lifecycleStatus==='ACTIVE');
 if(!carried(item,items))throw new HttpError(409,'Diesen Gegenstand hast du gerade nicht dabei.');
 return {row,item,rows,items,character,body};
}

function itemActions(item:InventoryItem,body:Body,weapon:WeaponRules|null,version:number,difficulty=6):CombatItemAction[]{
 const template=item.catalogItemId?findCatalogItem(item.catalogItemId):undefined,bonus=equipmentBonus(item.category);
 return (template?.actions??[]).flatMap((action):CombatItemAction[]=>{
  if(action.kind!=='check-draft'||weapon&&action.ability===weapon.attack.ability&&action.attribute===weapon.attack.attribute)return [];
  const attributeId=idOf(W10_ATTRIBUTE_KEYS,action.attribute),abilityId=idOf(W10_ABILITY_KEYS,action.ability);
  if(!attributeId||!abilityId)return [];
  const base={id:action.id,label:action.label.replace(/\s*\(Entwurf\)$/,''),attribute:action.attribute,ability:action.ability,note:action.note};
  const preview=deriveW10Preview(body,{attributeId,abilityId},{baseDifficulty:difficulty},version);
  if(preview.status!=='ready')return [{...base,pool:null,difficulty,parts:[],blocked:'message' in preview&&typeof preview.message==='string'?preview.message:'Diese Probe ist mit deinem Bogen nicht möglich.'}];
  const parts:RulePart[]=preview.provenance.filter(p=>p.part!=='difficulty'&&p.amount).map(p=>({id:p.id,label:p.part==='wounds'?'Verletzung':p.label,amount:p.amount,basis:p.part==='wounds'?'v20' as const:'bogen' as const}));
  if(bonus)parts.push({id:'equipment',label:'Passende Ausrüstung',amount:bonus,basis:'haus'});
  return [{...base,pool:Math.min(30,preview.pool.effective+bonus),difficulty:preview.difficulty.effective,parts,blocked:null}];
 });
}

/** Lesen: Waffenwerte sieht jeder, der die Karte sieht. Bogenwerte, Munition und Zubehör nur, wem der Gegenstand gehört. */
export async function combatView(a:Actor,userId:string,sessionId:string,objectId:string):Promise<CombatView>{
 const {room}=await stageRoom(a,sessionId),object=storedStage(room).objects.find(o=>o.id===objectId);
 if(!object||object.kind==='note'||!object.item||!stageVisible(object,a))throw new HttpError(404,'Karte nicht gefunden.');
 const row=await database().prepare("SELECT r.* FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=? AND r.campaign_id=? AND r.kind='inventar' AND e.canon_status<>'GM_SECRET'").bind(object.item.itemId,a.campaignId).first<InventoryRecord>();
 const item=row?parseItem(row):null;
 if(!row||!item)return {itemId:object.item.itemId,name:object.title,category:object.item.category,weightGrams:null,weapon:null,armor:null,own:null};
 const weapon=weaponOf(item),base={itemId:item.id,name:item.name,category:item.category,weightGrams:item.unitWeightGrams??null,weapon,armor:armorOf(item)};
 if(a.gm||row.owner_id!==a.id)return {...base,own:null};
 let played:Played;
 try{played=await playedItem(a,userId,sessionId,item.id,room);}
 catch(error){
  if(!(error instanceof HttpError)||error.status>=500)throw error;
  return {...base,own:{characterId:item.characterId,characterName:object.item.holder,blocked:error.message,traits:null,loaded:null,ammo:null,ammoOptions:[],accessories:[],actions:[]}};
 }
 const {items,rows,body,character}=played,state=weapon?traitsOf(body,weapon,items):{traits:null,blocked:null},loaded=weapon?loadedOf(recordBody(row),weapon):{rounds:null,ammoId:null};
 const usable=items.filter(i=>carried(i,items)&&i.catalogItemId);
 return {...base,own:{characterId:item.characterId,characterName:character.title,blocked:state.blocked,traits:state.traits,loaded:loaded.rounds,ammo:ammoOf(loaded),
  ammoOptions:weapon?.ammoGroup?usable.flatMap(i=>{const rules=book.ammo[i.catalogItemId!];return rules?.group===weapon.ammoGroup?[{itemId:i.id,name:i.name,label:rules.label,left:roundsLeft(i.quantity,rules,spentOf(rows.find(r=>r.id===i.id)!)),damage:damageText(weapon,rules)}]:[];}):[],
  accessories:weapon?usable.flatMap(i=>{const rules=book.accessories[i.catalogItemId!];return rules&&accessoryFits(weapon,rules)?[{itemId:i.id,name:i.name,kind:rules.kind,slot:rules.slot,note:rules.note}]:[];}):[],
  actions:itemActions(item,body,weapon,character.version)}};
}

type Statement=ReturnType<ReturnType<typeof database>['prepare']>;
const now=()=>new Date().toISOString();
/** Bricht den ganzen Stapel ab, wenn ein Schreibschritt nicht gegriffen hat (gleiches Muster wie im Inventar). */
const must=(exists:string,...args:(string|number)[]):Statement=>database().prepare(`SELECT CASE WHEN ${exists} THEN 1 ELSE json('combat write consistency failure') END AS verified`).bind(...args);
const notOffered="NOT EXISTS(SELECT 1 FROM commerce_trade_items ti JOIN commerce_trades t ON t.id=ti.trade_id AND t.campaign_id=ti.campaign_id JOIN json_each(?) j ON j.value=ti.item_id WHERE ti.campaign_id=? AND t.status='offered' AND t.expires_at>?)";
async function assertNotOffered(a:Actor,items:InventoryItem[]){
 const ids=JSON.stringify(items.flatMap(i=>i.parentContainerId?[i.id,i.parentContainerId]:[i.id]));
 if(!await database().prepare('SELECT 1 ok WHERE '+notOffered).bind(ids,a.campaignId,now()).first())throw new HttpError(409,'Dieser Gegenstand ist gerade für einen Handel reserviert.');
}
/** Ein Feld am Gegenstand ändern: Datensatz und Weltobjekt bleiben gleich, die Version steigt um genau eins. */
function patchItem(a:Actor,row:Pick<InventoryRecord,'id'|'version'>,field:'combat'|'roundsSpent',value:unknown,stamp:string):Statement[]{
 const db=database();
 return [
  db.prepare(`UPDATE records SET body=json_set(body,'$.${field}',json(?)),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND kind='inventar' AND version=?`).bind(JSON.stringify(value),stamp,row.id,a.campaignId,row.version),
  must("EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND version=? AND json_extract(body,'$."+field+"')=json_extract(json(?),'$'))",row.id,a.campaignId,row.version+1,JSON.stringify(value)),
  db.prepare("UPDATE entities SET content=(SELECT body FROM records WHERE id=?),version=?,updated_at=? WHERE id=? AND campaign_id=? AND type='ITEM'").bind(row.id,row.version+1,stamp,row.id,a.campaignId),
 ];
}
/** Menge verbrauchen, mit Beleg wie beim Verbrauchen im Inventar. */
async function consumeStatements(a:Actor,played:Played,row:InventoryRecord,item:InventoryItem,amount:number,reason:string,requestId:string,stamp:string){
 const db=database(),context=await inventoryWriteContext(db,a,item.characterId);
 if(recordBody(row).lifecycleStatus!=='ACTIVE')throw new HttpError(409,'Öffne und speichere „'+item.name+'“ einmal im Inventar, bevor du davon verbrauchst.');
 const plan=consumptionPlan({campaignId:a.campaignId,actorId:a.id,characterId:item.characterId,characterRevision:played.character.version,carryRevision:context.carry.revision,item:{id:row.id,title:row.title,body:row.body,version:row.version},quantityBefore:item.quantity,amount,reason,clientRequestId:requestId,requestHash:'combat:'+requestId,receiptId:'consumption.'+crypto.randomUUID(),now:stamp});
 return [...plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)),must('EXISTS(SELECT 1 FROM inventory_operations WHERE id=? AND campaign_id=? AND operation_id=?)',plan.receipt.id,a.campaignId,plan.operationId)];
}

function reportOf(roll:{target:number;dice:number[]},phase:CombatRef['phase']):V20Report{
 // V20: Schadens- und Absorptionswürfe kennen keinen Patzer.
 const e=evaluateV20(roll.dice,{difficulty:roll.target,...(phase==='damage'||phase==='soak'?{botchPolicy:'never' as const}:{})});
 return {rule:'v20-normal',target:roll.target,dice:roll.dice,rawSuccesses:e.rawSuccesses,ones:e.ones,cancelled:e.cancelled,netSuccesses:e.netRolledSuccesses,outcome:e.outcome,cancelledSuccessIndices:e.cancelledSuccessIndices};
}
type RollInput={command:{sessionId:string;runId:string;eventId:string};request:string;pool:number;difficulty:number;ref:CombatRef;recipients?:string[]|null;once?:{field:'attackId'|'damageId';id:string};before?:Statement[];after?:Statement[]};
/** Ein Wurf und alles, was er auslöst, landen in derselben Transaktion: kein Schuss ohne Wurf, kein Wurf ohne Schuss. */
async function rollEvent(a:Actor,room:LiveRoom,d:RollInput){
 const db=database(),stamp=now(),diceEpoch=room.diceEpoch??0,{sessionId,runId,eventId}=d.command;
 await rateLimit(a);
 const roll=liveRoll(d.pool,d.difficulty),report=reportOf(roll,d.ref.phase);
 const event:StoredEvent={context:'live-table-event',kind:'roll',diceEpoch,id:eventId,sessionId,runId,authorId:a.id,authorName:a.name,at:stamp,recipients:d.recipients??null,request:d.request,roll,report,rulesVersion:WEAPON_RULES_VERSION,animationSeed:Array.from(crypto.getRandomValues(new Uint32Array(4))),revision:1,combatRef:d.ref};
 const scope="campaign_id=? AND kind='notizen' AND json_valid(body) AND json_extract(body,'$.context')='live-table-event' AND json_extract(body,'$.sessionId')=? AND json_extract(body,'$.runId')=? AND json_extract(body,'$.kind')='roll'",scopeArgs=[a.campaignId,sessionId,runId];
 const insert=db.prepare(`INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,created_at,updated_at) SELECT ?,?,?,'notizen','private','Live-Ereignis',json_set(?,'$.sequence',(SELECT COALESCE(MAX(json_extract(body,'$.sequence')),0)+1 FROM records WHERE ${scope})),'',?,? WHERE EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND json_extract(body,'$.runId')=? AND json_extract(body,'$.open')=1 AND json_extract(body,'$.started')=1 AND COALESCE(json_extract(body,'$.diceEpoch'),0)=?) AND (SELECT count(*) FROM records WHERE ${scope} AND COALESCE(json_extract(body,'$.diceEpoch'),0)=?)<500${d.once?` AND NOT EXISTS(SELECT 1 FROM records WHERE ${scope} AND json_extract(body,'$.combatRef.phase')=? AND json_extract(body,'$.combatRef.${d.once.field}')=?)`:''} ON CONFLICT(id) DO NOTHING`)
  .bind(eventKey(eventId),a.campaignId,a.id,JSON.stringify(event),...scopeArgs,stamp,stamp,liveRoomKey(a,sessionId),a.campaignId,runId,diceEpoch,...scopeArgs,diceEpoch,...(d.once?[...scopeArgs,d.ref.phase,d.once.id]:[]));
 try{await db.batch([...(d.before??[]),insert,must("EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND json_extract(body,'$.at')=? AND json_extract(body,'$.animationSeed[0]')=?)",eventKey(eventId),a.campaignId,stamp,event.animationSeed![0]),...(d.after??[])]);}
 catch(error){
  // Derselbe Klick aus zwei Fenstern: der erste Wurf gilt, der zweite liefert ihn nur zurück.
  if(replay(await prior(a,eventId),a,d.request))return {ok:true,eventId};
  console.warn('combat batch rolled back',(error as Error).message);
  throw new HttpError(409,'Der Stand hat sich gerade geändert, oder dieser Wurf ist schon gefallen. Es wurde nichts verbraucht.');
 }
 return {ok:true,eventId};
}
async function storedRoll(a:Actor,sessionId:string,runId:string,id:string,phase:CombatRef['phase']):Promise<StoredEvent&{combatRef:CombatRef;report:V20Report}>{
 const row=await prior(a,id),event=row?JSON.parse(row.body) as StoredEvent:null;
 if(!event||event.kind!=='roll'||event.sessionId!==sessionId||event.runId!==runId||event.combatRef?.phase!==phase||!event.report)throw new HttpError(404,'Der zugehörige Wurf ist nicht mehr da.');
 return event as StoredEvent&{combatRef:CombatRef;report:V20Report};
}
const setResolution=(a:Actor,damageId:string,resolution:CombatResolution)=>database().prepare("UPDATE records SET body=json_set(body,'$.combatRef.resolution',json(?),'$.revision',COALESCE(json_extract(body,'$.revision'),1)+1),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND json_extract(body,'$.combatRef.phase')='damage' AND json_extract(body,'$.combatRef.resolution') IS NULL").bind(JSON.stringify(resolution),now(),eventKey(damageId),a.campaignId);

export async function combatCommand(a:Actor,userId:string,raw:unknown){
 const parsed=combatCommandSchema.safeParse(raw);
 if(!parsed.success)throw new HttpError(400,'Ungültige Ansage am Spieltisch.');
 const d=parsed.data,{room}=await stageRoom(a,d.sessionId);
 if(room.runId!==d.runId)throw new HttpError(409,'Der Spielabend wurde inzwischen gewechselt.');
 const request=JSON.stringify(d);
 if('eventId' in d&&replay(await prior(a,d.eventId),a,request))return {ok:true,eventId:d.eventId};
 if(d.action==='attack')return attack(a,userId,d,room,request);
 if(d.action==='damage')return damage(a,d,room,request);
 if(d.action==='reload')return reload(a,userId,d,room);
 if(d.action==='check')return check(a,userId,d,room,request);
 gmOnly(a);
 if(d.action==='figureArm')return figureArm(a,d);
 if(d.action==='figureAttack')return figureAttack(a,d,room,request);
 return d.action==='soak'?soak(a,userId,d,room,request):applyDamage(a,d,room);
}
type Of<K extends CombatCommand['action']>=Extract<CombatCommand,{action:K}>;

function fitted(weapon:WeaponRules,accessories:(AccessoryRules|undefined)[]){
 const slots=new Set<string>();
 return accessories.map(rules=>{
  if(!rules||!accessoryFits(weapon,rules))throw new HttpError(409,'Dieses Zubehör passt nicht oder ist nicht dabei.');
  if(slots.has(rules.slot))throw new HttpError(409,'Auf diesem Platz sitzt schon ein anderes Zubehör.');slots.add(rules.slot);return rules.kind;
 });
}
async function attack(a:Actor,userId:string,d:Of<'attack'>,room:LiveRoom,request:string){
 const played=await playedItem(a,userId,d.sessionId,d.itemId,room),{row,item,items,body}=played,weapon=weaponOf(item);
 if(!weapon)throw new HttpError(409,'Dieser Gegenstand ist keine Waffe mit Werten.');
 const {traits,blocked}=traitsOf(body,weapon,items);if(!traits)throw new HttpError(409,blocked!);
 const accessories=fitted(weapon,d.accessoryIds.map(id=>{const found=items.find(i=>i.id===id&&carried(i,items));return found?.catalogItemId?book.accessories[found.catalogItemId]:undefined;}));
 const loaded=loadedOf(recordBody(row),weapon),result=deriveAttack(weapon,traits,d.choice,loaded.rounds,accessories);
 if(result.blocked)throw new HttpError(409,result.blocked);
 await assertNotOffered(a,[item]);
 const stamp=now(),before:Statement[]=[],mode=weapon.kind==='ranged'?d.choice.mode:undefined;
 if(loaded.rounds!==null)before.push(...patchItem(a,row,'combat',{rounds:loaded.rounds-result.shots,ammoId:loaded.ammoId},stamp));
 else if(weapon.kind==='thrown'&&catalogConsumable(findCatalogItem(item.catalogItemId??'')))before.push(...await consumeStatements(a,played,row,item,1,'Am Spieltisch geworfen',d.eventId,stamp));
 return rollEvent(a,room,{command:d,request,pool:result.pool,difficulty:result.difficulty,before,ref:{phase:'attack',title:item.name+(mode&&mode!=='single'?' · '+modeLabels[mode]:' · Angriff'),itemId:item.id,itemName:item.name,characterId:item.characterId,parts:result.poolParts,difficultyParts:result.difficultyParts,zone:d.choice.zone,...(mode?{mode,shots:result.shots}:{}),ammo:ammoOf(loaded)}});
}
/** Waffen, Munition und Zubehör des Katalogs für die Gegner der Spielleitung. */
export function arsenal(a:Actor):Arsenal{
 gmOnly(a);
 const name=(id:string)=>findCatalogItem(id)?.name??id;
 return {weapons:Object.entries(book.weapons).map(([id,rules])=>({id,name:name(id),group:findCatalogItem(id)?.subcategory??'Waffen',image:catalogAsset(id)?.thumbnailPath??null,rules})),
  ammo:Object.entries(book.ammo).map(([id,rules])=>({id,name:name(id),rules})),accessories:Object.entries(book.accessories).map(([id,rules])=>({id,name:name(id),rules}))};
}
/** Nur Spielleitung: einer Figur eine Waffe geben, wegnehmen oder nachladen. Das Magazin ist danach voll; Vorräte zählen Gegner nicht. */
async function figureArm(a:Actor,d:Of<'figureArm'>){
 const {figure,write}=await figureForCombat(a,d.sessionId,d.figureId);
 if(!canCarryWeapon(figure))throw new HttpError(409,'Diese Figur führt keine Waffen. Nutze ihre Schnellaktionen.');
 const arms=d.weaponId?loadFigure(book,d.weaponId,d.ammoId):null;
 if(d.weaponId&&!arms)throw new HttpError(404,'Diese Waffe gibt es im Katalog nicht.');
 if(d.ammoId&&(!d.weaponId||!book.ammo[d.ammoId]||book.ammo[d.ammoId].group!==book.weapons[d.weaponId].ammoGroup))throw new HttpError(409,'Diese Munition passt nicht zur Waffe.');
 if(!(await write({arms}).update.run()).meta.changes)throw new HttpError(409,'Die Figuren wurden gleichzeitig geändert. Bitte erneut versuchen.');
 return {ok:true,loaded:arms?.rounds??undefined};
}
/** Nur Spielleitung: eine eingesetzte Figur greift an. Verdeckt sieht den Wurf nur die SL, offen sieht ihn die Runde ohne Werte der Figur. */
async function figureAttack(a:Actor,d:Of<'figureAttack'>,room:LiveRoom,request:string){
 const {figure,write}=await figureForCombat(a,d.sessionId,d.figureId),arms=armsOf(figure,book),weapon=arms?book.weapons[arms.weaponId]:undefined;
 if(!arms||!weapon)throw new HttpError(409,'Diese Figur hat keine Waffe in der Hand.');
 if(arms.weaponId!==d.weaponId)throw new HttpError(409,'Die Figur führt inzwischen eine andere Waffe.');
 const {traits,blocked}=figureTraits(figure,weapon);if(!traits)throw new HttpError(409,blocked!);
 const accessories=fitted(weapon,d.accessoryIds.map(id=>book.accessories[id]));
 const result=deriveAttack(weapon,traits,d.choice,arms.rounds,accessories);if(result.blocked)throw new HttpError(409,result.blocked);
 const before:Statement[]=[],mode=weapon.kind==='ranged'?d.choice.mode:undefined,name=findCatalogItem(arms.weaponId)?.name??'Waffe';
 if(arms.rounds!==null){const saved=write({arms:{...arms,rounds:arms.rounds-result.shots}});before.push(saved.update,must(saved.check.exists,...saved.check.args));}
 return rollEvent(a,room,{command:d,request,pool:result.pool,difficulty:result.difficulty,recipients:d.open?null:[a.id],before,ref:{phase:'attack',title:name+(mode&&mode!=='single'?' · '+modeLabels[mode]:' · Angriff'),itemId:arms.weaponId,itemName:name,figureId:figure.id,npc:true,parts:result.poolParts,difficultyParts:result.difficultyParts,zone:d.choice.zone,...(mode?{mode,shots:result.shots}:{}),ammo:arms.ammoId?book.ammo[arms.ammoId]??null:null}});
}
async function damage(a:Actor,d:Of<'damage'>,room:LiveRoom,request:string){
 const hit=await storedRoll(a,d.sessionId,d.runId,d.attackId,'attack'),ref=hit.combatRef;
 if(hit.authorId!==a.id&&!a.gm)throw new HttpError(403,'Den Schaden würfelt, wer angegriffen hat.');
 if(hit.report.outcome!=='success'||hit.report.netSuccesses<1)throw new HttpError(409,'Der Angriff ging daneben. Es gibt keinen Schaden.');
 if(ref.figureId){
  const {figure}=await figureForCombat(a,d.sessionId,ref.figureId),weapon=book.weapons[ref.itemId];
  if(!weapon)throw new HttpError(409,'Diese Waffe gibt es im Katalog nicht mehr.');
  const strength=figure.stats.attributes.Körperkraft??0,result=deriveDamage(weapon,{strength,potence:figure.stats.disciplines?.Potenz??0},hit.report.netSuccesses,ref.zone??'body',ref.ammo);
  return rollEvent(a,room,{command:d,request,pool:result.pool,difficulty:result.difficulty,recipients:hit.recipients,once:{field:'attackId',id:d.attackId},ref:{...damageRef(ref,d.attackId,result),figureId:figure.id,npc:true}});
 }
 const db=database(),[itemRow,characterRow]=await Promise.all([
  db.prepare("SELECT * FROM records WHERE id=? AND campaign_id=? AND kind='inventar'").bind(ref.itemId,a.campaignId).first<InventoryRecord>(),
  db.prepare("SELECT * FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='charaktere'").bind(ref.characterId??'',a.campaignId,hit.authorId).first<LegacyRecordRow>()]);
 const item=itemRow?parseItem(itemRow):null,weapon=item?weaponOf(item):null;
 if(!item||!weapon||!characterRow)throw new HttpError(409,'Waffe oder Figur sind nicht mehr verfügbar.');
 const body=characterBody(characterRow.body),strength=dots(body.attributes,'Körperkraft')??0;
 const result=deriveDamage(weapon,{strength,potence:discipline(body,'Potenz')},hit.report.netSuccesses,ref.zone??'body',ref.ammo);
 return rollEvent(a,room,{command:d,request,pool:result.pool,difficulty:result.difficulty,once:{field:'attackId',id:d.attackId},ref:{...damageRef({...ref,itemName:item.name},d.attackId,result),characterId:ref.characterId}});
}
const damageRef=(ref:CombatRef,attackId:string,result:DamageResult):CombatRef=>({phase:'damage',title:ref.itemName+' · Schaden ('+damageKindLabels[result.kind]+')',itemId:ref.itemId,itemName:ref.itemName,parts:result.parts,difficultyParts:[],zone:ref.zone,ammo:ref.ammo,attackId,damageKind:result.kind,kindAgainstVampire:result.kindAgainstVampire,armorShift:result.armorShift});
async function reload(a:Actor,userId:string,d:Of<'reload'>,room:LiveRoom){
 const played=await playedItem(a,userId,d.sessionId,d.itemId,room),{row,item,items,rows}=played,weapon=weaponOf(item);
 if(!weapon?.capacity||!weapon.ammoGroup)throw new HttpError(409,'Diese Waffe wird nicht nachgeladen.');
 const pack=items.find(i=>i.id===d.ammoItemId&&carried(i,items)),rules=pack?.catalogItemId?book.ammo[pack.catalogItemId]:undefined,packRow=rows.find(r=>r.id===d.ammoItemId);
 if(!pack||!packRow||rules?.group!==weapon.ammoGroup)throw new HttpError(409,'Diese Munition passt nicht oder ist nicht dabei.');
 const loaded=loadedOf(recordBody(row),weapon),same=(loaded.ammoId??null)===pack.catalogItemId||!loaded.ammoId&&rules.damage===0&&!rules.kind&&!rules.armor;
 const kept=same?loaded.rounds??0:0,spent=spentOf(packRow),take=Math.min(weapon.capacity-kept,roundsLeft(pack.quantity,rules,spent));
 if(weapon.capacity-kept<1)throw new HttpError(409,'Das Magazin ist schon voll.');
 if(take<1)throw new HttpError(409,'Diese Packung ist leer.');
 await assertNotOffered(a,[item,pack]);await rateLimit(a);
 const stamp=now(),used=spent+take,packs=Math.min(pack.quantity,Math.floor(used/rules.rounds)),rest=used-packs*rules.rounds;
 const statements=patchItem(a,row,'combat',{rounds:kept+take,ammoId:pack.catalogItemId!},stamp);
 // Eine andere Sorte im Magazin: die alten Patronen wandern zurück in ihre angebrochene Packung, sofern noch dabei.
 const old=!same&&loaded.ammoId&&loaded.rounds?rows.find(r=>r.id!==packRow.id&&recordBody(r).catalogItemId===loaded.ammoId&&spentOf(r)>0&&items.some(i=>i.id===r.id&&carried(i,items))):undefined;
 if(old)statements.push(...patchItem(a,old,'roundsSpent',Math.max(0,spentOf(old)-loaded.rounds!),stamp));
 if(packs){
  // Volle Packungen gehen mit Beleg ab; der Rest zählt an der nächsten, angebrochenen Packung weiter.
  statements.push(...await consumeStatements(a,played,packRow,pack,packs,'Am Spieltisch nachgeladen',crypto.randomUUID(),stamp));
  if(packs<pack.quantity)statements.push(...patchItem(a,{id:packRow.id,version:packRow.version+1},'roundsSpent',rest,stamp));
 }else statements.push(...patchItem(a,packRow,'roundsSpent',used,stamp));
 try{await database().batch(statements);}
 catch(error){console.warn('reload rolled back',(error as Error).message);throw new HttpError(409,'Dein Inventar hat sich gerade geändert. Es wurde nichts geladen. Versuche es noch einmal.');}
 return {ok:true,loaded:kept+take,turns:weapon.reloadTurns??1};
}
async function check(a:Actor,userId:string,d:Of<'check'>,room:LiveRoom,request:string){
 const {item,body,character}=await playedItem(a,userId,d.sessionId,d.itemId,room),action=itemActions(item,body,weaponOf(item),character.version,d.difficulty).find(x=>x.id===d.actionId);
 if(!action)throw new HttpError(404,'Diese Handlung gibt es mit dem Gegenstand nicht.');
 if(action.pool===null)throw new HttpError(409,action.blocked??'Diese Probe ist nicht möglich.');
 return rollEvent(a,room,{command:d,request,pool:action.pool,difficulty:action.difficulty,ref:{phase:'check',title:item.name+' · '+action.label,itemId:item.id,itemName:item.name,characterId:item.characterId,parts:action.parts,difficultyParts:action.difficulty===d.difficulty?[]:[{id:'untrained',label:action.ability+' ohne Wert',amount:action.difficulty-d.difficulty,basis:'v20'}]}});
}
/** Nur Spielleitung: ein Ziel widersteht dem Schaden. Ohne Absorptionswürfel zählt der Schaden ungemindert. */
async function soak(a:Actor,userId:string,d:Of<'soak'>,room:LiveRoom,request:string){
 const hit=await storedRoll(a,d.sessionId,d.runId,d.damageId,'damage'),ref=hit.combatRef;
 if(ref.resolution)throw new HttpError(409,'Dieser Treffer ist schon abgewickelt.');
 let target:{name:string;characterId:string|null;figureId?:string;victim:'vampire'|'mortal';absorb:(kind:DamageKind)=>{pool:number;difficulty:number;parts:readonly RulePart[]}};
 if(d.target.kind==='manual'){const manual=d.target;target={name:manual.name,characterId:null,victim:manual.victim,absorb:kind=>deriveSoak(manual.victim,kind,manual,ref.armorShift)};}
 else if(d.target.kind==='figure'){
  const {figure}=await figureForCombat(a,d.sessionId,d.target.figureId),{victim,intangible}=deriveFigureSoak(figure,'bashing');
  if(intangible)throw new HttpError(409,'Körperlos: Der Angriff geht durch diese Figur hindurch.');
  target={name:figure.label,characterId:null,figureId:figure.id,victim,absorb:kind=>deriveFigureSoak(figure,kind,ref.armorShift)};
 }
 else{
  const {row,body}=await previewCharacter(a,userId,d.sessionId,d.target.characterId);
  const items=(await itemRows(database(),a,row.id)).map(parseItem).filter((i):i is InventoryItem=>!!i&&i.lifecycleStatus==='ACTIVE');
  const victim=readVitals(body).generation!==null||typeof body.clan==='string'&&!!body.clan?'vampire' as const:'mortal' as const,values={stamina:dots(body.attributes,'Widerstandsfähigkeit')??0,fortitude:discipline(body,'Seelenstärke'),armor:wornArmor(items).value};
  target={name:row.title,characterId:row.id,victim,absorb:kind=>deriveSoak(victim,kind,values,ref.armorShift)};
 }
 const kind=target.victim==='vampire'?ref.kindAgainstVampire??ref.damageKind!:ref.damageKind!,successes=Math.max(0,hit.report.netSuccesses),result=target.absorb(kind);
 const resolution=(soaked:number,soakId:string|null):CombatResolution=>({victim:target.victim,characterId:target.characterId,...(target.figureId?{figureId:target.figureId}:{}),name:target.name,soakId,kind,levels:damageLevels(target.victim,kind,successes,soaked),applied:false,open:d.open});
 if(!result.pool||!successes){
  const saved=await setResolution(a,d.damageId,resolution(0,null)).run();
  if(!saved.meta.changes)throw new HttpError(409,'Dieser Treffer ist schon abgewickelt.');
  return {ok:true,eventId:null};
 }
 const rolled=await rollEvent(a,room,{command:d,request,pool:result.pool,difficulty:result.difficulty,recipients:d.open?null:[a.id],once:{field:'damageId',id:d.damageId},ref:{phase:'soak',title:'Absorption · '+(target.figureId?'Gegner':target.name),...(target.figureId?{figureId:target.figureId,npc:true as const}:{}),itemId:ref.itemId,itemName:ref.itemName,parts:result.parts,difficultyParts:[],damageId:d.damageId,damageKind:kind}});
 const soaked=await storedRoll(a,d.sessionId,d.runId,d.eventId,'soak');
 await setResolution(a,d.damageId,resolution(Math.max(0,soaked.report.netSuccesses),d.eventId)).run();
 return rolled;
}
/** Nur Spielleitung: das Ergebnis genau einmal auf die Gesundheitsleiste der Figur schreiben. */
async function applyDamage(a:Actor,d:Of<'apply'>,room:LiveRoom){
 const ref=(await storedRoll(a,d.sessionId,d.runId,d.damageId,'damage')).combatRef,result=ref.resolution;
 if(result?.figureId)return applyToFigure(a,d,result,result.figureId);
 if(!result?.characterId)throw new HttpError(409,'Für dieses Ziel gibt es keine Gesundheitsleiste am Tisch.');
 if(result.levels<1)throw new HttpError(409,'Der Schaden wurde vollständig absorbiert.');
 const mark=(applied:boolean)=>database().prepare("UPDATE records SET body=json_set(body,'$.combatRef.resolution.applied',json(?),'$.revision',COALESCE(json_extract(body,'$.revision'),1)+1),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND json_extract(body,'$.combatRef.resolution.applied')=?").bind(JSON.stringify(applied),now(),eventKey(d.damageId),a.campaignId,applied?0:1).run();
 if(!(await mark(true)).meta.changes)throw new HttpError(409,'Dieser Schaden ist schon eingetragen.');
 try{return {ok:true,summary:await changeCharacterVitals(a,room,result.characterId,{op:'damage',type:result.kind,levels:Math.min(10,result.levels),note:ref.itemName.slice(0,200)})};}
 catch(error){await mark(false);throw error;}
}
/** Treffer auf eine eingesetzte Figur: Leiste und Vermerk „eingetragen“ ändern sich zusammen oder gar nicht. */
async function applyToFigure(a:Actor,d:Of<'apply'>,result:CombatResolution,figureId:string){
 if(result.levels<1)throw new HttpError(409,'Der Schaden wurde vollständig absorbiert.');
 if(result.applied)throw new HttpError(409,'Dieser Schaden ist schon eingetragen.');
 const {figure,write}=await figureForCombat(a,d.sessionId,figureId),hurt=hurtAfter(figure,result.levels),saved=write({hurt}),id=eventKey(d.damageId);
 try{await database().batch([
  must("EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND json_extract(body,'$.combatRef.resolution.applied')=0)",id,a.campaignId),
  saved.update,must(saved.check.exists,...saved.check.args),
  database().prepare("UPDATE records SET body=json_set(body,'$.combatRef.resolution.applied',json('true'),'$.revision',COALESCE(json_extract(body,'$.revision'),1)+1),version=version+1,updated_at=? WHERE id=? AND campaign_id=?").bind(now(),id,a.campaignId),
 ]);}catch(error){console.warn('figure damage rolled back',(error as Error).message);throw new HttpError(409,'Der Stand hat sich gerade geändert. Es wurde nichts doppelt eingetragen. Prüfe die Leiste und versuche es noch einmal.');}
 return {ok:true,summary:figure.label+': '+hurt+' von '+healthOf(figure.stats).length+' Gesundheitsstufen verletzt.'};
}
