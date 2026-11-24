/** Internal atomic sale plan. Only server-derived, receipt-verified state is accepted. No personal item content is copied to merchant stock. */
import {buybackValue} from '../domain/commerce-buyback.ts';
import type { CommerceStatement } from "./commerce-purchase-plan.ts";

export type SaleState = {
  campaignId: string; actorId: string; characterId: string; characterRevision: number; carryRevision: number;
  item: { id: string; title: string; body: string; version: number };
  quantityBefore: number; amount: number; reason: string;
  account:{id:string;version:number;balanceMinor:number};
  stock:{id:string;version:number;quantity:number;unitPriceMinor:number;merchantId:string;merchantRevision:number;basisPoints:number};
  purchaseReceiptId:string;originalUnitPriceMinor:number;
  clientRequestId: string; requestHash: string; receiptId: string; now: string;
};
export type SaleReceipt = {
  id: string; kind: "sale"; actorId: string; characterId: string; itemId: string; itemName: string; catalogItemId: string | null;
  totalMinor:number;unitPriceMinor:number;stockId:string;balanceAfterMinor:number;
  amount: number; quantityBefore: number; quantityAfter: number; persistedQuantity: number;
  lifecycleBefore: "ACTIVE"; lifecycleAfter: "ACTIVE" | "ARCHIVED"; itemRevisionBefore: number; itemRevisionAfter: number;
  unpackedFromContainerId: string | null; reason: string; createdAt: string;
};

const MAX_QUANTITY = 100000, MAX_DEPTH = 16;
function integer(value: number, min: number, max: number, label: string) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw Error(`Ungültiger ganzzahliger Wert: ${label}.`);
}
function text(value: unknown, max: number, label: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw Error(`Ungültige Angabe: ${label}.`);
  return value;
}

/** Active membership (new role table, or legacy member without a membership row). Same rule as the trade plan. */
const activeMember = "EXISTS(SELECT 1 FROM members m LEFT JOIN campaign_memberships cm ON cm.user_id=m.id AND cm.campaign_id=? WHERE m.id=? AND ((cm.status='active' AND cm.role IN ('player','campaign_owner','campaign_gm')) OR (cm.user_id IS NULL AND m.campaign_id=? AND m.status='active')))";
const activeCharacter = "EXISTS(SELECT 1 FROM records c JOIN entities e ON e.id=c.id AND e.campaign_id=c.campaign_id WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='charaktere' AND c.version=? AND coalesce(json_extract(c.body,'$.archived'),0)<>1 AND coalesce(json_extract(c.body,'$.lifecycleStatus'),'ACTIVE')<>'ARCHIVED' AND e.type='CHARACTER' AND e.owner_id=c.owner_id AND e.canon_status<>'GM_SECRET')";
const carryAt = "(EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=?) OR (?=0 AND NOT EXISTS(SELECT 1 FROM records WHERE id=?)))";
/** Exact item revision/body, owned via exactly one character.owns edge with the record's visibility. */
const exactItem = "EXISTS(SELECT 1 FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=? AND r.campaign_id=? AND r.owner_id=? AND r.kind='inventar' AND r.version=? AND r.title=? AND r.body=? AND e.type='ITEM' AND e.owner_id=r.owner_id AND e.canon_status<>'GM_SECRET' AND (SELECT count(*) FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.type='character.owns')=1 AND EXISTS(SELECT 1 FROM relationships rel WHERE rel.campaign_id=r.campaign_id AND rel.target_id=r.id AND rel.source_id=? AND rel.type='character.owns' AND rel.visibility=r.visibility))";
/** No record (active or archived) may point at this item as its container. */
const noChildren = "NOT EXISTS(SELECT 1 FROM records ch WHERE ch.campaign_id=? AND ch.kind='inventar' AND CASE WHEN json_valid(ch.body) THEN json_extract(ch.body,'$.parentContainerId') END=?)";
/** Neither the item nor any container above it may be part of an open, unexpired trade offer. */
const notReserved = `NOT EXISTS(WITH RECURSIVE chain(id,depth) AS (SELECT ?,0 UNION SELECT CASE WHEN json_valid(r.body) THEN json_extract(r.body,'$.parentContainerId') END,chain.depth+1 FROM chain JOIN records r ON r.id=chain.id AND r.campaign_id=? AND r.kind='inventar' WHERE chain.depth<${MAX_DEPTH} AND CASE WHEN json_valid(r.body) THEN json_extract(r.body,'$.parentContainerId') END IS NOT NULL)
  SELECT 1 FROM chain JOIN commerce_trade_items i ON i.item_id=chain.id AND i.campaign_id=? JOIN commerce_trades t ON t.id=i.trade_id AND t.campaign_id=i.campaign_id WHERE t.status='offered' AND t.expires_at>?)`;

/** Pure: computes the persisted body. Only quantity/lifecycle (and, for full sale, placement) change. */
export function soldBody(original: Record<string, unknown>, quantityBefore: number, amount: number) {
  if (amount < quantityBefore) return { ...original, quantity: quantityBefore - amount };
  // Full sale: never persist zero, never delete. Unpack and store so no
  // archived child keeps referencing a container or a body slot.
  const { parentContainerId: _parent, bodySlot: _slot, ...rest } = original; void _parent; void _slot;
  return { ...rest, quantity: quantityBefore, location: "STORED", status: "Gelagert", lifecycleStatus: "ARCHIVED" };
}

export function salePlan(s: SaleState) {
  integer(s.quantityBefore, 1, MAX_QUANTITY, "Ausgangsmenge");
  integer(s.amount, 1, s.quantityBefore, "Verkaufsmenge");
  integer(s.characterRevision, 1, Number.MAX_SAFE_INTEGER, "Charakterrevision");
  integer(s.carryRevision, 0, Number.MAX_SAFE_INTEGER, "Trageprofilrevision");
  integer(s.item.version, 1, Number.MAX_SAFE_INTEGER, "Gegenstandsrevision");
  for (const [v, label] of [[s.campaignId, "Kampagne"], [s.actorId, "Akteur"], [s.characterId, "Charakter"], [s.clientRequestId, "Anfragekennung"], [s.requestHash, "Anfrageprüfsumme"], [s.receiptId, "Belegkennung"], [s.now, "Zeitpunkt"], [s.item.title, "Gegenstandsname"]] as const) text(v, 400, label);
  const reason = text(s.reason, 500, "Verkaufsgrund").trim();
  if (!s.item.id.startsWith("item.")) throw Error("Nur ein einzelner Inventargegenstand kann verkauft werden.");
  const original: unknown = JSON.parse(s.item.body);
  if (!original || typeof original !== "object" || Array.isArray(original)) throw Error("Unlesbarer Gegenstand.");
  const body = original as Record<string, unknown>;
  if (body.characterId !== s.characterId || body.quantity !== s.quantityBefore || body.lifecycleStatus !== "ACTIVE")
    throw Error("Gegenstand und serverseitiger Ausgangszustand passen nicht zusammen.");
  if(body.location!=='STORED'||body.parentContainerId)throw Error('Ware zuerst auspacken und einlagern.');
  const value=buybackValue({originalUnitPriceMinor:s.originalUnitPriceMinor,currentUnitPriceMinor:s.stock.unitPriceMinor,basisPoints:s.stock.basisPoints,quantity:s.amount});
  if(value.totalMinor<1||!Number.isSafeInteger(s.account.balanceMinor+value.totalMinor)||s.account.balanceMinor+value.totalMinor>9000000000000||s.stock.quantity+s.amount>1000000)throw Error('Rückkauf außerhalb der zulässigen Grenzen.');

  const full = s.amount === s.quantityBefore;
  const nextBody = JSON.stringify(soldBody(body, s.quantityBefore, s.amount));
  const nextRevision = s.item.version + 1;
  const operationId = crypto.randomUUID(), carryId = "carry." + s.characterId;
  const receipt: SaleReceipt = {
    ...value,stockId:s.stock.id,balanceAfterMinor:s.account.balanceMinor+value.totalMinor,
    id: s.receiptId, kind: "sale", actorId: s.actorId, characterId: s.characterId, itemId: s.item.id, itemName: s.item.title,
    catalogItemId: typeof body.catalogItemId === "string" ? body.catalogItemId : null,
    amount: s.amount, quantityBefore: s.quantityBefore, quantityAfter: s.quantityBefore - s.amount, persistedQuantity: full ? s.quantityBefore : s.quantityBefore - s.amount,
    lifecycleBefore: "ACTIVE", lifecycleAfter: full ? "ARCHIVED" : "ACTIVE", itemRevisionBefore: s.item.version, itemRevisionAfter: nextRevision,
    unpackedFromContainerId: full && typeof body.parentContainerId === "string" ? body.parentContainerId : null, reason, createdAt: s.now,
  };
  // The free-text reason stays in the private receipt only.
  const audit = { receiptId: s.receiptId, characterId: s.characterId, amount: s.amount, quantityAfter: receipt.quantityAfter, lifecycleStatus: receipt.lifecycleAfter, revision: nextRevision };

  const statements: CommerceStatement[] = [];
  const add = (sql: string, ...params: CommerceStatement["params"]) => statements.push({ sql, params });
  const guard = "EXISTS(SELECT 1 FROM commerce_receipts o WHERE o.id=? AND o.campaign_id=? AND o.actor_id=? AND o.operation_id=?)";
  const guardArgs = [s.receiptId, s.campaignId, s.actorId, operationId];

  // 0: receipt latch. All preconditions are evaluated here, inside the transaction.
  add(`INSERT OR IGNORE INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,integrity,created_at)
    SELECT ?,?,?,?,?,?,'sale',?,1,? WHERE ${activeMember} AND ${activeCharacter} AND ${carryAt} AND ${exactItem} AND ${noChildren} AND ${notReserved}`,
    s.receiptId, s.campaignId, s.actorId, s.clientRequestId, s.requestHash, operationId, JSON.stringify(receipt), s.now,
    s.campaignId, s.actorId, s.campaignId,
    s.characterId, s.campaignId, s.actorId, s.characterRevision,
    carryId, s.campaignId, s.actorId, s.carryRevision, s.carryRevision, carryId,
    s.item.id, s.campaignId, s.actorId, s.item.version, s.item.title, s.item.body, s.characterId,
    s.campaignId, s.item.id,
    s.item.id, s.campaignId, s.campaignId, s.now);
  const latch=statements[0];
  latch.sql+=` AND EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? AND campaign_id=? AND owner_id=? AND character_id=? AND currency='EUR' AND version=? AND balance_minor=?)
   AND EXISTS(SELECT 1 FROM commerce_stock st JOIN commerce_merchants m ON m.id=st.merchant_id AND m.campaign_id=st.campaign_id WHERE st.id=? AND st.campaign_id=? AND st.catalog_item_id=? AND st.version=? AND st.quantity=? AND st.unit_price_minor=? AND st.status='active' AND m.id=? AND m.version=? AND m.buyback_basis_points=? AND m.status='active')
   AND EXISTS(SELECT 1 FROM commerce_receipts p WHERE p.id=? AND p.campaign_id=? AND p.actor_id=? AND p.kind='purchase' AND json_extract(p.body,'$.itemId')=? AND json_extract(p.body,'$.characterId')=? AND json_extract(p.body,'$.catalogItemId')=? AND json_extract(p.body,'$.unitPriceMinor')=? AND json_extract(p.body,'$.quantity')>=?)`;
  latch.params.push(s.account.id,s.campaignId,s.actorId,s.characterId,s.account.version,s.account.balanceMinor,s.stock.id,s.campaignId,String(body.catalogItemId),s.stock.version,s.stock.quantity,s.stock.unitPriceMinor,s.stock.merchantId,s.stock.merchantRevision,s.stock.basisPoints,s.purchaseReceiptId,s.campaignId,s.actorId,s.item.id,s.characterId,String(body.catalogItemId),s.originalUnitPriceMinor,s.quantityBefore);
  add(`UPDATE commerce_accounts SET balance_minor=balance_minor+?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND ${guard}`,value.totalMinor,s.now,s.account.id,s.campaignId,s.account.version,...guardArgs);
  add(`UPDATE commerce_stock SET quantity=quantity+?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND version=? AND ${guard}`,s.amount,s.now,s.stock.id,s.campaignId,s.stock.version,...guardArgs);
  // 1: legacy inventories may not have a carry row yet (revision 0).
  add(`INSERT OR IGNORE INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,'inventory_carry','private',?,'{"profile":"BODY_ONLY"}','',0,?,? WHERE ${guard}`,
    carryId, s.campaignId, s.actorId, s.characterId, s.now, s.now, ...guardArgs);
  // 2: carry CAS.
  add(`UPDATE records SET body=json_set(body,'$._inventoryMutation',?,'$._inventoryActor',?),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=? AND ${guard}`,
    operationId, s.actorId, s.now, carryId, s.campaignId, s.actorId, s.carryRevision, ...guardArgs);
  // 3: item record CAS (exact body and revision). Visibility, title, gm_body unchanged.
  add(`UPDATE records SET body=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventar' AND version=? AND body=? AND ${guard}`,
    nextBody, s.now, s.item.id, s.campaignId, s.actorId, s.item.version, s.item.body, ...guardArgs);
  // 4: synchronized entity. Visibility is left as is and verified below.
  add(`UPDATE entities SET content=?,version=?,updated_at=? WHERE id=? AND campaign_id=? AND type='ITEM' AND owner_id=? AND ${guard}`,
    nextBody, nextRevision, s.now, s.item.id, s.campaignId, s.actorId, ...guardArgs);
  // 5: audit event, minimal payload; the export hides it together with a private item.
  add(`INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,?,?,'commerce.sale',?,? WHERE ${guard}`,
    operationId, s.campaignId, s.item.id, s.actorId, JSON.stringify(audit), s.now, ...guardArgs);
  // 6: final integrity latch. Any missing or silently ignored write => integrity=0 => CHECK fails => rollback.
  add(`UPDATE commerce_receipts SET integrity=CASE WHEN
    EXISTS(SELECT 1 FROM records c WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='inventory_carry' AND c.version=? AND json_extract(c.body,'$._inventoryMutation')=?) AND
    EXISTS(SELECT 1 FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id WHERE r.id=? AND r.campaign_id=? AND r.owner_id=? AND r.kind='inventar' AND r.version=? AND r.body=? AND r.title=? AND e.type='ITEM' AND e.owner_id=r.owner_id AND e.content=r.body AND e.version=r.version AND e.visibility=r.visibility) AND
    (SELECT count(*) FROM relationships rel JOIN records r ON r.id=rel.target_id AND r.campaign_id=rel.campaign_id WHERE rel.campaign_id=? AND rel.target_id=? AND rel.type='character.owns' AND rel.source_id=? AND rel.visibility=r.visibility)=1 AND
    (SELECT count(*) FROM relationships rel WHERE rel.campaign_id=? AND rel.target_id=? AND rel.type='character.owns')=1 AND
    EXISTS(SELECT 1 FROM world_events w WHERE w.id=? AND w.campaign_id=? AND w.entity_id=? AND w.type='commerce.sale')
    THEN 1 ELSE 0 END WHERE id=? AND campaign_id=? AND actor_id=? AND operation_id=?`,
    carryId, s.campaignId, s.actorId, s.carryRevision + 1, operationId,
    s.item.id, s.campaignId, s.actorId, nextRevision, nextBody, s.item.title,
    s.campaignId, s.item.id, s.characterId,
    s.campaignId, s.item.id,
    operationId, s.campaignId, s.item.id,
    ...guardArgs);
  const final=statements[statements.length-1];
  final.sql=final.sql.replace('CASE WHEN',`CASE WHEN EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? AND campaign_id=? AND balance_minor=? AND version=?) AND EXISTS(SELECT 1 FROM commerce_stock WHERE id=? AND campaign_id=? AND quantity=? AND version=?) AND`);
  final.params.unshift(s.account.id,s.campaignId,receipt.balanceAfterMinor,s.account.version+1,s.stock.id,s.campaignId,s.stock.quantity+s.amount,s.stock.version+1);
  return { statements, receipt, operationId, nextBody, nextRevision };
}
