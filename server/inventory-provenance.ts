import type {D1Database} from '@cloudflare/workers-types';
/** A label or copied receipt ID is not proof. Economic actions must use this
 * database association, never trust the acquisition object received from a UI. */
export async function purchaseProofs(db:D1Database,campaignId:string,itemIds:string[]){
 if(!itemIds.length)return new Map<string,string>();
 const rows=await db.prepare(`SELECT r.id,p.id receipt_id FROM records r
  JOIN commerce_receipts p ON p.id=json_extract(r.body,'$.acquisition.receiptId') AND p.campaign_id=r.campaign_id AND p.kind='purchase' AND p.actor_id=r.owner_id
  WHERE r.campaign_id=? AND r.id IN (SELECT value FROM json_each(?)) AND r.kind='inventar'
  AND json_extract(r.body,'$.acquisition.kind')='purchase'
  AND json_extract(p.body,'$.itemId')=r.id
  AND json_extract(p.body,'$.characterId')=json_extract(r.body,'$.characterId')
  AND json_extract(p.body,'$.catalogItemId')=json_extract(r.body,'$.catalogItemId')
  AND typeof(json_extract(r.body,'$.quantity'))='integer'
  AND json_extract(r.body,'$.quantity') BETWEEN 1 AND json_extract(p.body,'$.quantity')`).bind(campaignId,JSON.stringify(itemIds)).all<{id:string;receipt_id:string}>();
 return new Map(rows.results.map(row=>[row.id,row.receipt_id]));
}

/** The recipient's own receipt must name the actual destination identity. A
 * copied trade ID/source ID alone cannot bless a cloned or reassigned item. */
export async function tradeProofs(db:D1Database,campaignId:string,itemIds:string[]){
 if(!itemIds.length)return new Map<string,string>();
 const rows=await db.prepare(`SELECT r.id,t.id trade_id FROM records r
  JOIN commerce_trades t ON t.id=json_extract(r.body,'$.acquisition.tradeId') AND t.campaign_id=r.campaign_id AND t.status='accepted' AND t.recipient_id=r.owner_id AND t.accepted_character_id=json_extract(r.body,'$.characterId')
  JOIN commerce_receipts p ON p.campaign_id=r.campaign_id AND p.actor_id=r.owner_id AND p.kind='trade' AND json_extract(p.body,'$.tradeId')=t.id AND json_extract(p.body,'$.direction')='incoming'
  JOIN json_each(p.body,'$.items') j ON json_extract(j.value,'$.itemId')=r.id AND json_extract(j.value,'$.sourceItemId')=json_extract(r.body,'$.acquisition.sourceItemId')
  WHERE r.campaign_id=? AND r.id IN (SELECT value FROM json_each(?)) AND r.kind='inventar' AND json_extract(r.body,'$.acquisition.kind')='trade'
  AND typeof(json_extract(r.body,'$.quantity'))='integer' AND json_extract(r.body,'$.quantity') BETWEEN 1 AND json_extract(j.value,'$.quantity')`).bind(campaignId,JSON.stringify(itemIds)).all<{id:string;trade_id:string}>();
 return new Map(rows.results.map(row=>[row.id,row.trade_id]));
}
