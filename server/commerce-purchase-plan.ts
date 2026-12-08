/** Internal transaction plan. Callers must authenticate and derive every price,
 * owner, revision and item body from server-owned state. Never expose this shape
 * as an HTTP input. No purchase route is enabled by this foundation alone. */
export type CommerceStatement = { sql: string; params: (string|number|null)[] };
export type PurchaseState = {
  campaignId:string; actorId:string; characterId:string; characterRevision:number; carryRevision:number;
  account:{id:string;version:number;balanceMinor:number};
  stock:{id:string;version:number;quantity:number;unitPriceMinor:number;catalogItemId:string};
  quantity:number; itemId:string; itemName:string; itemBody:string; clientRequestId:string; requestHash:string; receiptId:string; now:string;
};
const moneyMax=9_000_000_000_000;
function integer(value:number,min:number,max:number) { if(!Number.isSafeInteger(value)||value<min||value>max)throw Error('Ungültiger ganzzahliger Handelswert.'); }
export function purchasePlan(s:PurchaseState) {
  integer(s.quantity,1,100000);integer(s.stock.quantity,s.quantity,1000000);integer(s.stock.unitPriceMinor,1,moneyMax);
  integer(s.account.balanceMinor,0,moneyMax);integer(s.account.version,1,Number.MAX_SAFE_INTEGER);integer(s.stock.version,1,Number.MAX_SAFE_INTEGER);
  integer(s.characterRevision,1,Number.MAX_SAFE_INTEGER);integer(s.carryRevision,0,Number.MAX_SAFE_INTEGER);
  const totalMinor=s.stock.unitPriceMinor*s.quantity;integer(totalMinor,1,moneyMax);
  if(totalMinor>s.account.balanceMinor)throw Error('Das Guthaben reicht nicht.');
  const body=JSON.parse(s.itemBody);
  if(body.characterId!==s.characterId||body.quantity!==s.quantity||body.location!=='STORED'||body.lifecycleStatus!=='ACTIVE'||(body.catalogItemId??body.merchantItemId)!==s.stock.catalogItemId||body.parentContainerId||body.imageFileId)throw Error('Kaufgegenstand muss aus dem serverseitigen Katalog im Lager angelegt werden.');
  integer(body.unitWeightGrams,0,100000000);
  const itemBody=JSON.stringify({...body,acquisition:{kind:'purchase',receiptId:s.receiptId}});
  if(!s.clientRequestId||!s.requestHash||!s.receiptId||!s.itemId.startsWith('item.'))throw Error('Vollständige Transaktionsidentität erforderlich.');
  const operationId=crypto.randomUUID(),carryId='carry.'+s.characterId;
  const receipt={id:s.receiptId,kind:'purchase',characterId:s.characterId,itemId:s.itemId,catalogItemId:s.stock.catalogItemId,itemName:s.itemName,stockId:s.stock.id,quantity:s.quantity,unitPriceMinor:s.stock.unitPriceMinor,totalMinor,currency:'EUR',balanceBeforeMinor:s.account.balanceMinor,balanceAfterMinor:s.account.balanceMinor-totalMinor,createdAt:s.now};
  const {balanceBeforeMinor:_before,balanceAfterMinor:_after,...auditReceipt}=receipt;void _before;void _after;
  const statements:CommerceStatement[]=[];
  const add=(sql:string,...params:CommerceStatement['params'])=>statements.push({sql,params});
  const guard='EXISTS(SELECT 1 FROM commerce_receipts p WHERE p.id=? AND p.campaign_id=? AND p.actor_id=? AND p.operation_id=?)';
  const guardArgs=[s.receiptId,s.campaignId,s.actorId,operationId];
  // The receipt is a transaction-local latch. A duplicate request cannot borrow
  // the first request's operation ID, even if it reaches this batch concurrently.
  add("INSERT OR IGNORE INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,'inventory_carry','private',?,'{\"profile\":\"BODY_ONLY\"}','',0,?,? WHERE EXISTS(SELECT 1 FROM records c JOIN entities e ON e.id=c.id AND e.campaign_id=c.campaign_id WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='charaktere' AND c.version=? AND coalesce(json_extract(c.body,'$.archived'),0)<>1 AND coalesce(json_extract(c.body,'$.lifecycleStatus'),'ACTIVE')<>'ARCHIVED' AND e.type='CHARACTER' AND e.canon_status<>'GM_SECRET')",carryId,s.campaignId,s.actorId,s.characterId,s.now,s.now,s.characterId,s.campaignId,s.actorId,s.characterRevision);
  add(`INSERT OR IGNORE INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,integrity,created_at)
    SELECT ?,?,?,?,?,?,'purchase',?,1,? WHERE
    EXISTS(SELECT 1 FROM commerce_accounts a WHERE a.id=? AND a.campaign_id=? AND a.character_id=? AND a.owner_id=? AND a.currency='EUR' AND a.version=? AND a.balance_minor=?) AND
    EXISTS(SELECT 1 FROM commerce_stock s JOIN commerce_merchants m ON m.id=s.merchant_id AND m.campaign_id=s.campaign_id WHERE s.id=? AND s.campaign_id=? AND s.version=? AND s.quantity=? AND s.unit_price_minor=? AND s.status='active' AND m.status='active') AND
    EXISTS(SELECT 1 FROM records c JOIN entities e ON e.id=c.id AND e.campaign_id=c.campaign_id WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='charaktere' AND c.version=? AND coalesce(json_extract(c.body,'$.archived'),0)<>1 AND coalesce(json_extract(c.body,'$.lifecycleStatus'),'ACTIVE')<>'ARCHIVED' AND e.type='CHARACTER' AND e.canon_status<>'GM_SECRET') AND
    EXISTS(SELECT 1 FROM records c WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='inventory_carry' AND c.version=?) AND
    NOT EXISTS(SELECT 1 FROM commerce_purchase_cancellations WHERE campaign_id=? AND actor_id=? AND client_request_id=?)`,
    s.receiptId,s.campaignId,s.actorId,s.clientRequestId,s.requestHash,operationId,JSON.stringify(receipt),s.now,
    s.account.id,s.campaignId,s.characterId,s.actorId,s.account.version,s.account.balanceMinor,
    s.stock.id,s.campaignId,s.stock.version,s.stock.quantity,s.stock.unitPriceMinor,
    s.characterId,s.campaignId,s.actorId,s.characterRevision,carryId,s.campaignId,s.actorId,s.carryRevision,s.campaignId,s.actorId,s.clientRequestId);
  add(`UPDATE commerce_accounts SET balance_minor=balance_minor-?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND ${guard}`,totalMinor,s.now,s.account.id,s.campaignId,s.account.version,...guardArgs);
  add(`UPDATE commerce_stock SET quantity=quantity-?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND ${guard}`,s.quantity,s.now,s.stock.id,s.campaignId,s.stock.version,...guardArgs);
  add(`UPDATE records SET body=json_set(body,'$._inventoryMutation',?,'$._inventoryActor',?),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=? AND ${guard}`,operationId,s.actorId,s.now,carryId,s.campaignId,s.actorId,s.carryRevision,...guardArgs);
  add(`INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,'inventar','private',?,?,'',1,?,? WHERE ${guard}`,s.itemId,s.campaignId,s.actorId,s.itemName,itemBody,s.now,s.now,...guardArgs);
  add(`UPDATE entities SET type='ITEM',canon_status='WORKING',visibility='private',title=?,content=?,version=1,updated_at=? WHERE id=? AND campaign_id=? AND ${guard}`,s.itemName,itemBody,s.now,s.itemId,s.campaignId,...guardArgs);
  add(`INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) SELECT ?,?,?,?,'character.owns','private',? WHERE ${guard}`,crypto.randomUUID(),s.campaignId,s.characterId,s.itemId,s.now,...guardArgs);
  add(`INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,?,?,'commerce.purchase',?,? WHERE ${guard}`,s.receiptId,s.campaignId,s.itemId,s.actorId,JSON.stringify(auditReceipt),s.now,...guardArgs);
  // A missing/ignored write must fail INSIDE the transaction, never after a
  // successful debit. The CHECK(integrity=1) rolls the whole D1 batch back.
  add(`UPDATE commerce_receipts SET integrity=CASE WHEN
    EXISTS(SELECT 1 FROM commerce_accounts a WHERE a.id=? AND a.campaign_id=? AND a.balance_minor=? AND a.version=?) AND
    EXISTS(SELECT 1 FROM commerce_stock s WHERE s.id=? AND s.campaign_id=? AND s.quantity=? AND s.version=?) AND
    EXISTS(SELECT 1 FROM records c WHERE c.id=? AND c.campaign_id=? AND c.version=? AND json_extract(c.body,'$._inventoryMutation')=?) AND
    EXISTS(SELECT 1 FROM records i JOIN entities e ON e.id=i.id AND e.campaign_id=i.campaign_id WHERE i.id=? AND i.campaign_id=? AND i.owner_id=? AND i.kind='inventar' AND i.body=? AND e.type='ITEM' AND e.content=?) AND
    EXISTS(SELECT 1 FROM relationships r WHERE r.campaign_id=? AND r.source_id=? AND r.target_id=? AND r.type='character.owns') AND
    EXISTS(SELECT 1 FROM world_events w WHERE w.id=? AND w.campaign_id=? AND w.type='commerce.purchase')
    THEN 1 ELSE 0 END WHERE id=? AND campaign_id=? AND actor_id=? AND operation_id=?`,
    s.account.id,s.campaignId,receipt.balanceAfterMinor,s.account.version+1,
    s.stock.id,s.campaignId,s.stock.quantity-s.quantity,s.stock.version+1,
    carryId,s.campaignId,s.carryRevision+1,operationId,
    s.itemId,s.campaignId,s.actorId,itemBody,itemBody,s.campaignId,s.characterId,s.itemId,s.receiptId,s.campaignId,...guardArgs);
  return {statements,receipt,operationId};
}
