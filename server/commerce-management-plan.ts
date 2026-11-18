import type {CommerceStatement} from './commerce-purchase-plan.ts';

type Identity={campaignId:string;actorId:string;clientRequestId:string;requestHash:string;receiptId:string;now:string};
/** All SQL and values are server-derived; no caller-supplied SQL is accepted. */
function transaction(s:Identity,kind:'merchant'|'stock'|'adjustment',body:Record<string,unknown>,condition:CommerceStatement,mutation:(guard:string,args:(string|number|null)[])=>CommerceStatement,verified:CommerceStatement,entityId:string|null=null){
  const operationId=crypto.randomUUID(),receipt={id:s.receiptId,kind,...body,createdAt:s.now};
  const guard='EXISTS(SELECT 1 FROM commerce_receipts WHERE id=? AND campaign_id=? AND actor_id=? AND operation_id=?)';
  const args=[s.receiptId,s.campaignId,s.actorId,operationId];
  const statements:CommerceStatement[]=[{
    sql:`INSERT OR IGNORE INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,integrity,created_at) SELECT ?,?,?,?,?,?,?,?,1,? WHERE ${condition.sql}`,
    params:[s.receiptId,s.campaignId,s.actorId,s.clientRequestId,s.requestHash,operationId,kind,JSON.stringify(receipt),s.now,...condition.params],
  },mutation(guard,args),{
    sql:`INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,?,?,?,?,? WHERE ${guard}`,
    params:[s.receiptId,s.campaignId,entityId,s.actorId,'commerce.'+kind,JSON.stringify(receipt),s.now,...args],
  },{
    sql:`UPDATE commerce_receipts SET integrity=CASE WHEN (${verified.sql}) AND EXISTS(SELECT 1 FROM world_events WHERE id=? AND campaign_id=? AND type=?) THEN 1 ELSE 0 END WHERE id=? AND campaign_id=? AND actor_id=? AND operation_id=?`,
    params:[...verified.params,s.receiptId,s.campaignId,'commerce.'+kind,...args],
  }];
  return {statements,receipt};
}

export type MerchantState=Identity&{id:string;expectedRevision:number;name:string;role:string;description:string;gmNotes:string;status:'draft'|'active'|'archived';buybackBasisPoints:number};
export function merchantPlan(s:MerchantState){
  const exists=s.expectedRevision>0;
  const condition=exists?{sql:'EXISTS(SELECT 1 FROM commerce_merchants WHERE id=? AND campaign_id=? AND version=?)',params:[s.id,s.campaignId,s.expectedRevision]}:{sql:'NOT EXISTS(SELECT 1 FROM commerce_merchants WHERE id=?)',params:[s.id]};
  const values=[s.name,s.role,s.description,s.gmNotes,s.status,s.buybackBasisPoints];
  return transaction(s,'merchant',{merchantId:s.id,revision:s.expectedRevision+1},condition,(guard,args)=>exists?{
    sql:`UPDATE commerce_merchants SET name=?,role=?,description=?,gm_notes=?,status=?,buyback_basis_points=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND ${guard}`,
    params:[...values,s.now,s.id,s.campaignId,s.expectedRevision,...args],
  }:{
    sql:`INSERT INTO commerce_merchants(id,campaign_id,owner_id,name,role,description,gm_notes,status,buyback_basis_points,version,created_at,updated_at) SELECT ?,?,?,?,?,?,?,?,?,1,?,? WHERE ${guard}`,
    params:[s.id,s.campaignId,s.actorId,...values,s.now,s.now,...args],
  },{sql:'EXISTS(SELECT 1 FROM commerce_merchants WHERE id=? AND campaign_id=? AND version=? AND name=? AND role=? AND description=? AND gm_notes=? AND status=? AND buyback_basis_points=?)',params:[s.id,s.campaignId,s.expectedRevision+1,...values]});
}

export type StockState=Identity&{id:string;merchantId:string;catalogItemId:string;expectedRevision:number;unitPriceMinor:number|null;quantity:number;status:'draft'|'active'|'archived'};
export function stockPlan(s:StockState){
  const exists=s.expectedRevision>0;
  const merchant='EXISTS(SELECT 1 FROM commerce_merchants WHERE id=? AND campaign_id=? AND status<>\'archived\')';
  const condition=exists?{sql:`${merchant} AND EXISTS(SELECT 1 FROM commerce_stock WHERE id=? AND campaign_id=? AND merchant_id=? AND catalog_item_id=? AND version=?)`,params:[s.merchantId,s.campaignId,s.id,s.campaignId,s.merchantId,s.catalogItemId,s.expectedRevision]}:{sql:`${merchant} AND NOT EXISTS(SELECT 1 FROM commerce_stock WHERE id=? OR (campaign_id=? AND merchant_id=? AND catalog_item_id=?))`,params:[s.merchantId,s.campaignId,s.id,s.campaignId,s.merchantId,s.catalogItemId]};
  const values=[s.unitPriceMinor,s.quantity,s.status];
  return transaction(s,'stock',{merchantId:s.merchantId,stockId:s.id,catalogItemId:s.catalogItemId,revision:s.expectedRevision+1},condition,(guard,args)=>exists?{
    sql:`UPDATE commerce_stock SET unit_price_minor=?,quantity=?,status=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND ${guard}`,
    params:[...values,s.now,s.id,s.campaignId,s.expectedRevision,...args],
  }:{
    sql:`INSERT INTO commerce_stock(id,campaign_id,merchant_id,catalog_item_id,unit_price_minor,quantity,status,version,created_at,updated_at) SELECT ?,?,?,?,?,?,?,1,?,? WHERE ${guard}`,
    params:[s.id,s.campaignId,s.merchantId,s.catalogItemId,...values,s.now,s.now,...args],
  },{sql:'EXISTS(SELECT 1 FROM commerce_stock WHERE id=? AND campaign_id=? AND merchant_id=? AND catalog_item_id=? AND version=? AND unit_price_minor IS ? AND quantity=? AND status=?)',params:[s.id,s.campaignId,s.merchantId,s.catalogItemId,s.expectedRevision+1,...values]});
}

export type AdjustmentState=Identity&{characterId:string;characterRevision:number;ownerId:string;accountId:string;accountRevision:number;balanceMinor:number;deltaMinor:number;reason:string};
export function adjustmentPlan(s:AdjustmentState){
  const next=s.balanceMinor+s.deltaMinor;
  if(!Number.isSafeInteger(s.deltaMinor)||s.deltaMinor===0||!Number.isSafeInteger(next)||next<0||next>9_000_000_000_000)throw Error('Ungültige Kontobuchung.');
  const ownerGuard="EXISTS(SELECT 1 FROM records c JOIN entities e ON e.id=c.id AND e.campaign_id=c.campaign_id WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='charaktere' AND c.version=? AND coalesce(json_extract(c.body,'$.archived'),0)<>1 AND coalesce(json_extract(c.body,'$.lifecycleStatus'),'ACTIVE')<>'ARCHIVED' AND e.type='CHARACTER' AND e.canon_status<>'GM_SECRET')";
  const ownerArgs=[s.characterId,s.campaignId,s.ownerId,s.characterRevision];
  const exists=s.accountRevision>0;
  const condition={sql:`${ownerGuard} AND `+(exists?"EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? AND campaign_id=? AND character_id=? AND owner_id=? AND currency='EUR' AND version=? AND balance_minor=?)":"NOT EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? OR (campaign_id=? AND character_id=?))"),params:exists?[...ownerArgs,s.accountId,s.campaignId,s.characterId,s.ownerId,s.accountRevision,s.balanceMinor]:[...ownerArgs,s.accountId,s.campaignId,s.characterId]};
  // The GM receipt contains the explicit credit/debit and public reason, never
  // the private account's before/after balance or previous activity.
  return transaction(s,'adjustment',{characterId:s.characterId,deltaMinor:s.deltaMinor,currency:'EUR',reason:s.reason},condition,(guard,args)=>exists?{
    sql:`UPDATE commerce_accounts SET balance_minor=balance_minor+?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND version=? AND ${guard}`,
    params:[s.deltaMinor,s.now,s.accountId,s.campaignId,s.ownerId,s.accountRevision,...args],
  }:{
    sql:`INSERT INTO commerce_accounts(id,campaign_id,character_id,owner_id,currency,balance_minor,version,created_at,updated_at) SELECT ?,?,?,?,'EUR',?,1,?,? WHERE ${guard}`,
    params:[s.accountId,s.campaignId,s.characterId,s.ownerId,next,s.now,s.now,...args],
  },{sql:'EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? AND campaign_id=? AND character_id=? AND owner_id=? AND balance_minor=? AND version=?)',params:[s.accountId,s.campaignId,s.characterId,s.ownerId,next,s.accountRevision+1]},s.characterId);
}
