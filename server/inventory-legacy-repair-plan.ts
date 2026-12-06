import type {CommerceStatement} from './commerce-purchase-plan.ts';
export type LegacyRepairState={campaignId:string;actorId:string;characterId:string;characterRevision:number;carryRevision:number;item:{id:string;title:string;body:string;version:number;visibility:string};nextTitle:string;nextBody:string;sourceHash:string;requestHash:string;clientRequestId:string;receiptId:string;reason:string;now:string};
export function legacyRepairPlan(s:LegacyRepairState){
 const receipt={id:s.receiptId,kind:'legacy-repair',itemId:s.item.id,characterId:s.characterId,sourceHash:s.sourceHash,sourceRevision:s.item.version,itemRevisionAfter:s.item.version+1,reason:s.reason,createdAt:s.now};
 const payload=JSON.stringify({receipt,clientRequestId:s.clientRequestId,requestHash:s.requestHash,original:{title:s.item.title,body:s.item.body,visibility:s.item.visibility}}),carryId='carry.'+s.characterId;
 const guard="EXISTS(SELECT 1 FROM world_events WHERE id=? AND campaign_id=? AND actor_id=? AND type='inventory.legacy-repair' AND payload=?)",args=[s.receiptId,s.campaignId,s.actorId,payload];
 const statements:CommerceStatement[]=[{
  sql:`INSERT OR IGNORE INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at)
   SELECT ?,?,?,?,'inventory.legacy-repair',?,? WHERE
   EXISTS(SELECT 1 FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=? AND r.campaign_id=? AND r.owner_id=? AND r.kind='inventar' AND r.version=? AND r.body=? AND r.title=? AND r.visibility=? AND e.type='ITEM' AND e.canon_status<>'GM_SECRET')
   AND EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='charaktere' AND version=? AND coalesce(json_extract(body,'$.archived'),0)<>1 AND coalesce(json_extract(body,'$.lifecycleStatus'),'ACTIVE')<>'ARCHIVED')
   AND (EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=?) OR (?=0 AND NOT EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=?)))
   AND (SELECT count(*) FROM relationships WHERE campaign_id=? AND target_id=? AND type='character.owns')=1
   AND EXISTS(SELECT 1 FROM relationships WHERE campaign_id=? AND source_id=? AND target_id=? AND type='character.owns' AND visibility=?)
   AND NOT EXISTS(SELECT 1 FROM records WHERE campaign_id=? AND kind='inventar' AND CASE WHEN json_valid(body) THEN json_extract(body,'$.parentContainerId') END=?)
   AND NOT EXISTS(SELECT 1 FROM commerce_trade_items i JOIN commerce_trades t ON t.id=i.trade_id AND t.campaign_id=i.campaign_id WHERE i.campaign_id=? AND i.item_id=? AND t.status='offered' AND t.expires_at>?)
   AND NOT EXISTS(SELECT 1 FROM commerce_receipts WHERE campaign_id=? AND (json_extract(body,'$.itemId')=? OR json_extract(body,'$.legacyMapping.itemId')=?))
   AND NOT EXISTS(SELECT 1 FROM inventory_operations WHERE campaign_id=? AND item_id=?)
   AND EXISTS(SELECT 1 FROM members m LEFT JOIN campaign_memberships cm ON cm.user_id=m.id AND cm.campaign_id=? WHERE m.id=? AND ((cm.status='active' AND cm.role IN ('player','campaign_owner','campaign_gm')) OR (cm.user_id IS NULL AND m.campaign_id=? AND m.status='active')))`,
  params:[s.receiptId,s.campaignId,s.item.id,s.actorId,payload,s.now,s.item.id,s.campaignId,s.actorId,s.item.version,s.item.body,s.item.title,s.item.visibility,s.characterId,s.campaignId,s.actorId,s.characterRevision,carryId,s.campaignId,s.actorId,s.carryRevision,s.carryRevision,carryId,s.campaignId,s.campaignId,s.item.id,s.campaignId,s.characterId,s.item.id,s.item.visibility,s.campaignId,s.item.id,s.campaignId,s.item.id,s.now,s.campaignId,s.item.id,s.item.id,s.campaignId,s.item.id,s.campaignId,s.actorId,s.campaignId],
 },{
  sql:`INSERT OR IGNORE INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,'inventory_carry','private',?,'{"profile":"BODY_ONLY"}','',0,?,? WHERE ${guard}`,
  params:[carryId,s.campaignId,s.actorId,s.characterId,s.now,s.now,...args],
 },{
  sql:`UPDATE records SET body=json_set(body,'$._inventoryMutation',?),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND version=? AND ${guard}`,
  params:[s.receiptId,s.now,carryId,s.campaignId,s.actorId,s.carryRevision,...args],
 },{
  sql:`UPDATE records SET title=?,body=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND version=? AND ${guard}`,
  params:[s.nextTitle,s.nextBody,s.now,s.item.id,s.campaignId,s.actorId,s.item.version,...args],
 },{
  sql:`UPDATE entities SET title=?,content=?,version=?,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND ${guard}`,
  params:[s.nextTitle,s.nextBody,s.item.version+1,s.now,s.item.id,s.campaignId,s.actorId,...args],
 },{
  sql:`SELECT CASE WHEN NOT (${guard}) OR (
   EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND body=? AND title=? AND version=?)
   AND EXISTS(SELECT 1 FROM entities WHERE id=? AND campaign_id=? AND owner_id=? AND content=? AND title=? AND version=?)
   AND EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND version=? AND json_extract(body,'$._inventoryMutation')=?)
  ) THEN 1 ELSE json('legacy repair consistency failure') END AS verified`,
  params:[...args,s.item.id,s.campaignId,s.actorId,s.nextBody,s.nextTitle,s.item.version+1,s.item.id,s.campaignId,s.actorId,s.nextBody,s.nextTitle,s.item.version+1,carryId,s.campaignId,s.actorId,s.carryRevision+1,s.receiptId],
 }];
 return {statements,receipt,payload};
}
