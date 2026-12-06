import type {D1Database} from '@cloudflare/workers-types';
/** Follow accepted, receipted transfers backwards through their frozen source
 * snapshots. Whole-item trades retain an item ID, so cycle detection uses trade
 * IDs, never item IDs. No current/previous owner's private record is exposed. */
export const acquisitionValueSql=`WITH RECURSIVE lineage(campaign_id,item_id,owner_id,character_id,body,quantity,depth,path,catalog_id) AS (
 SELECT r.campaign_id,r.id,r.owner_id,json_extract(r.body,'$.characterId'),r.body,json_extract(r.body,'$.quantity'),0,json_array(),json_extract(r.body,'$.catalogItemId')
 FROM records r WHERE r.id=? AND r.campaign_id=? AND r.owner_id=? AND r.kind='inventar'
 AND json_valid(r.body) AND json_extract(r.body,'$.lifecycleStatus')='ACTIVE' AND typeof(json_extract(r.body,'$.quantity'))='integer' AND json_extract(r.body,'$.quantity') BETWEEN 1 AND 100000
 UNION ALL
 SELECT l.campaign_id,i.item_id,t.seller_id,t.seller_character_id,i.source_body,i.quantity,l.depth+1,json_insert(l.path,'$[#]',t.id),l.catalog_id
 FROM lineage l JOIN commerce_trades t ON t.id=json_extract(l.body,'$.acquisition.tradeId') AND t.campaign_id=l.campaign_id AND t.status='accepted' AND t.recipient_id=l.owner_id AND t.accepted_character_id=l.character_id
 JOIN commerce_receipts r ON r.campaign_id=l.campaign_id AND r.actor_id=l.owner_id AND r.kind='trade' AND json_extract(r.body,'$.tradeId')=t.id AND json_extract(r.body,'$.direction')='incoming' AND json_extract(r.body,'$.characterId')=l.character_id AND json_extract(r.body,'$.counterpartyId')=t.seller_id
 JOIN json_each(r.body,'$.items') j ON json_extract(j.value,'$.itemId')=l.item_id AND json_extract(j.value,'$.sourceItemId')=json_extract(l.body,'$.acquisition.sourceItemId')
 JOIN commerce_trade_items i ON i.trade_id=t.id AND i.campaign_id=l.campaign_id AND i.item_id=json_extract(j.value,'$.sourceItemId') AND i.quantity=json_extract(j.value,'$.quantity')
 WHERE json_extract(l.body,'$.acquisition.kind')='trade' AND l.depth<16
 AND NOT EXISTS(SELECT 1 FROM json_each(l.path) WHERE value=t.id)
 AND typeof(json_extract(j.value,'$.quantity'))='integer' AND l.quantity BETWEEN 1 AND json_extract(j.value,'$.quantity')
 AND json_valid(i.source_body) AND json_extract(i.source_body,'$.characterId')=t.seller_character_id
 AND json_extract(i.source_body,'$.catalogItemId')=l.catalog_id AND json_extract(l.body,'$.catalogItemId')=l.catalog_id
 AND json_extract(i.source_body,'$.lifecycleStatus')='ACTIVE' AND typeof(json_extract(i.source_body,'$.quantity'))='integer'
 AND i.source_quantity=json_extract(i.source_body,'$.quantity') AND i.quantity BETWEEN 1 AND i.source_quantity
 ) SELECT p.id receiptId,json_extract(p.body,'$.unitPriceMinor') unitPriceMinor FROM lineage l
 JOIN commerce_receipts p ON p.id=json_extract(l.body,'$.acquisition.receiptId') AND p.campaign_id=l.campaign_id AND p.actor_id=l.owner_id AND p.kind='purchase'
 WHERE json_extract(l.body,'$.acquisition.kind')='purchase' AND json_extract(p.body,'$.itemId')=l.item_id AND json_extract(p.body,'$.characterId')=l.character_id
 AND json_extract(p.body,'$.catalogItemId')=l.catalog_id AND json_extract(l.body,'$.catalogItemId')=l.catalog_id
 AND typeof(json_extract(l.body,'$.quantity'))='integer' AND l.quantity BETWEEN 1 AND json_extract(l.body,'$.quantity') AND json_extract(l.body,'$.quantity')<=json_extract(p.body,'$.quantity')
 AND typeof(json_extract(p.body,'$.unitPriceMinor'))='integer' AND json_extract(p.body,'$.unitPriceMinor') BETWEEN 1 AND 9000000000000
 AND typeof(json_extract(p.body,'$.quantity'))='integer' AND json_extract(p.body,'$.quantity') BETWEEN 1 AND 100000
 AND json_extract(p.body,'$.totalMinor')=json_extract(p.body,'$.unitPriceMinor')*json_extract(p.body,'$.quantity')`;
export async function acquisitionValueProof(db:D1Database,campaignId:string,ownerId:string,itemId:string){return db.prepare(acquisitionValueSql+' LIMIT 1').bind(itemId,campaignId,ownerId).first<{receiptId:string;unitPriceMinor:number}>();}
