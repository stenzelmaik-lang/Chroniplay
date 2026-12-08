import type {CommerceStatement} from './commerce-purchase-plan.ts';
/** This tombstone wins only before the receipt. The purchase's receipt latch
 * checks the same table in its transaction, so both outcomes cannot commit. */
export function cancelPurchasePlan(s:{campaignId:string;actorId:string;clientRequestId:string;requestHash:string;now:string}):CommerceStatement{
 return {sql:"INSERT OR IGNORE INTO commerce_purchase_cancellations(campaign_id,actor_id,client_request_id,request_hash,created_at) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?)",params:[s.campaignId,s.actorId,s.clientRequestId,s.requestHash,s.now,s.campaignId,s.actorId,s.clientRequestId]};
}
