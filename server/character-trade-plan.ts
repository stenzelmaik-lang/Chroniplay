import type {CommerceStatement} from './commerce-purchase-plan.ts';
import {assertTradePackageSize} from '../domain/character-trade.ts';
export type OfferedEntry={id:string;revision:number;quantity:number;sourceQuantity:number;sourceBody:string;preview:string};
type Identity={campaignId:string;actorId:string;now:string};
export type OfferState=Identity&{id:string;recipientId:string;characterId:string;characterRevision:number;carryRevision:number;rootItemId:string;priceMinor:number;expiresAt:string;clientRequestId:string;requestHash:string;entries:OfferedEntry[]};
const activeMember="EXISTS(SELECT 1 FROM members m LEFT JOIN campaign_memberships cm ON cm.user_id=m.id AND cm.campaign_id=? WHERE m.id=? AND ((cm.status='active' AND cm.role IN ('player','campaign_owner','campaign_gm')) OR (cm.user_id IS NULL AND m.campaign_id=? AND m.status='active')))";
const activeCharacter="EXISTS(SELECT 1 FROM records c JOIN entities e ON e.id=c.id AND e.campaign_id=c.campaign_id WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='charaktere' AND c.version=? AND coalesce(json_extract(c.body,'$.archived'),0)<>1 AND coalesce(json_extract(c.body,'$.lifecycleStatus'),'ACTIVE')<>'ARCHIVED' AND e.type='CHARACTER' AND e.owner_id=c.owner_id AND e.canon_status<>'GM_SECRET')";
const carryAt="(EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=?) OR (?=0 AND NOT EXISTS(SELECT 1 FROM records WHERE id=?)))";
const memberArgs=(campaign:string,id:string)=>[campaign,id,campaign];
const carryArgs=(campaign:string,char:string,owner:string,revision:number)=>['carry.'+char,campaign,owner,revision,revision,'carry.'+char];
function builder(){const statements:CommerceStatement[]=[];return {statements,add:(sql:string,...params:CommerceStatement['params'])=>statements.push({sql,params})};}
function validEntries(entries:OfferedEntry[],rootId:string){
 if(entries.length<1||entries.length>32||new Set(entries.map(e=>e.id)).size!==entries.length||!entries.some(e=>e.id===rootId))throw Error('Ungültiges Handelspaket.');
 for(const entry of entries){
  if(!Number.isSafeInteger(entry.quantity)||entry.quantity<1||entry.quantity>entry.sourceQuantity||!Number.isSafeInteger(entry.sourceQuantity)||entry.sourceQuantity>100000||!Number.isSafeInteger(entry.revision)||entry.revision<1)throw Error('Ungültige Paketmenge oder Revision.');
  const body=JSON.parse(entry.sourceBody);JSON.parse(entry.preview);
  if(body.quantity!==entry.sourceQuantity||body.lifecycleStatus!=='ACTIVE'||body.unitWeightGrams===undefined)throw Error('Paket und Originalzustand passen nicht zusammen.');
  if(entry.quantity!==entry.sourceQuantity&&(entries.length!==1||body.container||body.parentContainerId))throw Error('Nur ein loser Stapel kann geteilt werden.');
 }
}
/** Server-derived snapshots only. A successful offer reserves exact identities
 * in the same character CAS; retries cannot borrow a previous operation latch. */
export function offerPlan(s:OfferState){
 validEntries(s.entries,s.rootItemId);
 assertTradePackageSize(s.entries.map(entry=>({id:entry.id,title:JSON.parse(entry.preview).name,body:entry.sourceBody,revision:entry.revision,quantity:entry.quantity,sourceQuantity:entry.sourceQuantity,preview:entry.preview})));
 const starts=Date.parse(s.now),ends=Date.parse(s.expiresAt);
 if(!Number.isFinite(starts)||!Number.isFinite(ends)||new Date(starts).toISOString()!==s.now||new Date(ends).toISOString()!==s.expiresAt||ends-starts>7*24*3600000)throw Error('Angebote benötigen kanonische Zeitpunkte und laufen höchstens sieben Tage.');
 if(s.actorId===s.recipientId||!Number.isSafeInteger(s.priceMinor)||s.priceMinor<0||s.priceMinor>9_000_000_000_000||s.expiresAt<=s.now)throw Error('Ungültiger Empfänger, Preis oder Ablauf.');
 const {statements,add}=builder(),op=crypto.randomUUID(),entries=JSON.stringify(s.entries),carryId='carry.'+s.characterId;
 const guard="EXISTS(SELECT 1 FROM commerce_trades WHERE id=? AND campaign_id=? AND seller_id=? AND operation_id=?)",args=[s.id,s.campaignId,s.actorId,op];
 add(`INSERT OR IGNORE INTO commerce_trades(id,campaign_id,seller_id,recipient_id,seller_character_id,root_item_id,client_request_id,request_hash,price_minor,status,version,expires_at,created_at,updated_at,operation_id,integrity)
  SELECT ?,?,?,?,?,?,?,?,?,'offered',1,?,?,?,?,1 WHERE ${activeMember} AND ${activeMember} AND ${activeCharacter} AND ${carryAt} AND
  NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=json_extract(j.value,'$.id') AND r.campaign_id=? AND r.owner_id=? AND r.kind='inventar' AND r.version=json_extract(j.value,'$.revision') AND r.body=json_extract(j.value,'$.sourceBody') AND r.gm_body='' AND json_extract(r.body,'$.characterId')=? AND e.type='ITEM' AND e.owner_id=r.owner_id AND e.canon_status<>'GM_SECRET' AND (SELECT count(*) FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.type='character.owns')=1 AND EXISTS(SELECT 1 FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.source_id=? AND rel.type='character.owns'))) AND
  NOT EXISTS(SELECT 1 FROM commerce_trade_items i JOIN commerce_trades t ON t.id=i.trade_id AND t.campaign_id=i.campaign_id JOIN json_each(?) j ON json_extract(j.value,'$.id')=i.item_id WHERE i.campaign_id=? AND t.status='offered' AND t.expires_at>?) AND
  (SELECT count(*) FROM commerce_trades WHERE campaign_id=? AND seller_id=? AND status='offered' AND expires_at>?)<20`,
  s.id,s.campaignId,s.actorId,s.recipientId,s.characterId,s.rootItemId,s.clientRequestId,s.requestHash,s.priceMinor,s.expiresAt,s.now,s.now,op,
  ...memberArgs(s.campaignId,s.actorId),...memberArgs(s.campaignId,s.recipientId),s.characterId,s.campaignId,s.actorId,s.characterRevision,...carryArgs(s.campaignId,s.characterId,s.actorId,s.carryRevision),entries,s.campaignId,s.actorId,s.characterId,s.characterId,entries,s.campaignId,s.now,s.campaignId,s.actorId,s.now);
 add(`INSERT OR IGNORE INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,'inventory_carry','private',?,'{"profile":"BODY_ONLY"}','',0,?,? WHERE ${guard}`,carryId,s.campaignId,s.actorId,s.characterId,s.now,s.now,...args);
 add(`UPDATE records SET body=json_set(body,'$._inventoryMutation',?,'$._inventoryActor',?),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND version=? AND ${guard}`,op,s.actorId,s.now,carryId,s.campaignId,s.actorId,s.carryRevision,...args);
 add(`INSERT INTO commerce_trade_items(campaign_id,trade_id,item_id,expected_revision,quantity,source_quantity,source_body,preview) SELECT ?,?,json_extract(value,'$.id'),json_extract(value,'$.revision'),json_extract(value,'$.quantity'),json_extract(value,'$.sourceQuantity'),json_extract(value,'$.sourceBody'),json_extract(value,'$.preview') FROM json_each(?) WHERE ${guard}`,s.campaignId,s.id,entries,...args);
 add(`INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,?,?,'commerce.trade.offered',?,? WHERE ${guard}`,op,s.campaignId,s.rootItemId,s.actorId,JSON.stringify({tradeId:s.id,characterId:s.characterId,recipientId:s.recipientId}),s.now,...args);
 add(`UPDATE commerce_trades SET integrity=CASE WHEN
  EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND version=? AND json_extract(body,'$._inventoryMutation')=?) AND
  (SELECT count(*) FROM commerce_trade_items WHERE campaign_id=? AND trade_id=?)=? AND
  NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM commerce_trade_items i WHERE i.trade_id=? AND i.campaign_id=? AND i.item_id=json_extract(j.value,'$.id') AND i.expected_revision=json_extract(j.value,'$.revision') AND i.quantity=json_extract(j.value,'$.quantity') AND i.source_body=json_extract(j.value,'$.sourceBody'))) AND
  EXISTS(SELECT 1 FROM world_events WHERE id=? AND campaign_id=? AND type='commerce.trade.offered') THEN 1 ELSE 0 END WHERE id=? AND campaign_id=? AND operation_id=?`,
  carryId,s.campaignId,s.actorId,s.carryRevision+1,op,s.campaignId,s.id,s.entries.length,entries,s.id,s.campaignId,op,s.campaignId,s.id,s.campaignId,op);
 return {statements,operationId:op};
}

export function closeOfferPlan(s:Identity&{id:string;expectedRevision:number;action:'cancelled'|'rejected'}){
 const {statements,add}=builder(),op=crypto.randomUUID(),participant=s.action==='cancelled'?'seller_id':'recipient_id';
 const guard='EXISTS(SELECT 1 FROM commerce_trades WHERE id=? AND campaign_id=? AND operation_id=?)',args=[s.id,s.campaignId,op];
 add(`UPDATE commerce_trades SET status=?,version=version+1,operation_id=?,updated_at=? WHERE id=? AND campaign_id=? AND ${participant}=? AND version=? AND status='offered'`,s.action,op,s.now,s.id,s.campaignId,s.actorId,s.expectedRevision);
 add(`INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,NULL,?,?,?,? WHERE ${guard}`,op,s.campaignId,s.actorId,'commerce.trade.'+s.action,JSON.stringify({tradeId:s.id}),s.now,...args);
 add(`UPDATE commerce_trades SET integrity=CASE WHEN status=? AND version=? AND EXISTS(SELECT 1 FROM world_events WHERE id=? AND campaign_id=? AND type=?) THEN 1 ELSE 0 END WHERE id=? AND campaign_id=? AND operation_id=?`,s.action,s.expectedRevision+1,op,s.campaignId,'commerce.trade.'+s.action,...args);
 return {statements,operationId:op};
}
