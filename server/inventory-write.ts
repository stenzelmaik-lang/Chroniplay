import type { D1Database } from "@cloudflare/workers-types";
import { foreignPlacementIssue, foreignPlacementMessage, preserveInventoryOptionals, purchasedPropertyChanged } from "@/domain/inventory-boundaries";
import type { Actor } from "@/domain/types";
import { HttpError } from "./access";
import { tradeInventoryLocks } from "@/domain/character-trade";
import { carryGear } from "@/domain/inventory";
import { assertPlacement, inventoryInputSchema, inventoryWriteContext, itemBody, recordBody, validateImage, type InventoryInput, type InventoryRecord } from "./inventory";

/** One character carry CAS guards every item/entity/ownership/audit write in the
 * same D1 transaction. A unique operation ID prevents a losing request from
 * borrowing the winner's incremented revision. No ownership transfer here. */
export async function writeInventoryItem(db: D1Database, a: Actor, incoming: InventoryInput, expectedCarryRevision: number, old?: InventoryRecord, action: "update" | "archive" | "restore" = "update", options: { storageOverflow?: boolean } = {}) {
  if(old&&action==='restore'&&await db.prepare("SELECT 1 FROM commerce_receipts WHERE campaign_id=? AND kind='sale' AND json_extract(body,'$.itemId')=? AND json_extract(body,'$.quantityAfter')=0").bind(a.campaignId,old.id).first())throw new HttpError(409,'Dieser Bestand wurde verkauft. Der Verkaufsbeleg bleibt im Archiv.');
  const previous = old ? recordBody(old) : {};
  if(old&&action==='restore'&&await db.prepare("SELECT 1 ok FROM inventory_operations WHERE campaign_id=? AND item_id=? AND kind='consumption' AND json_extract(body,'$.quantityAfter')=0").bind(a.campaignId,old.id).first())throw new HttpError(409,"Dieser Eintrag ist vollständig aufgebraucht. Sein Beleg bleibt im Archiv; er kann nicht als neue Ware wiederhergestellt werden.");
  const data = inventoryInputSchema.parse(preserveInventoryOptionals(incoming, previous));
  if (previous.unitWeightGrams !== undefined && data.unitWeightGrams === undefined) throw new HttpError(400, "Ein erfasstes Stückgewicht darf nicht entfernt werden.");
  if(previous.acquisition&&typeof previous.acquisition==='object'&&['purchase','trade'].includes(String((previous.acquisition as {kind?:string}).kind))){
    if(purchasedPropertyChanged(previous,data))throw new HttpError(409,"Menge, Katalogzuordnung und Eigenschaften erworbener Ware bleiben geschützt. Beschreibung und Aufbewahrung kannst du bearbeiten.");
  }
  const context = await inventoryWriteContext(db, a, data.characterId);
  const touched=JSON.stringify(tradeInventoryLocks(context.items,old?.id,data));
  const reservationFree="NOT EXISTS(SELECT 1 FROM commerce_trade_items ti JOIN commerce_trades t ON t.id=ti.trade_id AND t.campaign_id=ti.campaign_id JOIN json_each(?) j ON j.value=ti.item_id WHERE ti.campaign_id=? AND t.status='offered' AND t.expires_at>?)";
  const reservationArgs=[touched,a.campaignId,new Date().toISOString()];
  if(!(await db.prepare('SELECT 1 ok WHERE '+reservationFree).bind(...reservationArgs).first()))throw new HttpError(409,"Dieser Gegenstand oder seine Tasche ist für einen Handel reserviert. Beende zuerst das Angebot.");
  const foreign = context.character.owner_id !== a.id;
  if (foreign) expectedCarryRevision = context.carry.revision;
  // Taschen und Rucksäcke erwirbt man (Händler, Handel, Spielleitung); selbst anlegen oder umetikettieren geht nicht.
  if (!foreign && !a.gm && data.catalogItemId && carryGear[data.catalogItemId] && previous.catalogItemId !== data.catalogItemId) throw new HttpError(403, "Taschen und Rucksäcke bekommst du beim Händler, im Handel oder von der Spielleitung.");
  if (context.character.owner_id !== a.id && data.visibility === "private") throw new HttpError(403, "Die Spielleitung darf fremde Gegenstände nicht privat an sich ziehen.");
  if (old && previous.characterId !== data.characterId) throw new HttpError(400, "Die Character-Zuordnung darf nicht geändert werden.");
  await validateImage(db, a, data.imageFileId, data.visibility, previous.imageFileId);
  if (context.carry.revision !== expectedCarryRevision) throw new HttpError(409, "Das Inventar wurde inzwischen geändert. Bitte den aktuellen Stand laden.");
  const id = old?.id ?? "item." + crypto.randomUUID(), owner = old?.owner_id ?? context.character.owner_id;
  const now = new Date().toISOString(), op = crypto.randomUUID(), carryId = "carry." + data.characterId;
  const lifecycleStatus: "ACTIVE" | "ARCHIVED" = action === "archive" ? "ARCHIVED" : action === "restore" ? "ACTIVE" : previous.lifecycleStatus === "ARCHIVED" ? "ARCHIVED" : "ACTIVE";
  const candidate = { ...data, id, imageFileId: data.imageFileId || undefined, location: data.status === "Gelagert" ? "STORED" as const : data.location ?? "BACKPACK" as const, lifecycleStatus, revision: old?.version ?? 0, createdAt: now, updatedAt: now, canEdit: true };
  if (foreign && foreignPlacementIssue(context.items.find(i=>i.id===id), candidate)) throw new HttpError(409, foreignPlacementMessage);
  // Die SL darf ins Lager legen, auch wenn es voll ist (Belohnungen, Funde); das Limit bremst nur den Spieler selbst.
  try { assertPlacement(foreign || options.storageOverflow ? { ...context.carry, storageCapacity: undefined } : context.carry, context.items, candidate); } catch (e) { if (foreign) throw new HttpError(409, foreignPlacementMessage); throw e; }
  const body = itemBody(data, lifecycleStatus, previous), nextRevision = (old?.version ?? 0) + 1;
  const guard = "EXISTS(SELECT 1 FROM records c WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='inventory_carry' AND json_extract(c.body,'$._inventoryMutation')=?)";
  const guardArgs = [carryId, a.campaignId, context.character.owner_id, op];
  const statements = [
    db.prepare("INSERT OR IGNORE INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(carryId, a.campaignId, context.character.owner_id, "inventory_carry", "private", data.characterId, '{"profile":"BODY_ONLY"}', "", 0, now, now),
    db.prepare("UPDATE records SET body=json_set(body,'$._inventoryMutation',?,'$._inventoryActor',?),version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=?" + (old ? " AND EXISTS(SELECT 1 FROM records i WHERE i.id=? AND i.campaign_id=? AND i.owner_id=? AND i.kind='inventar' AND i.version=?)" : "")+' AND '+reservationFree)
      .bind(op, a.id, now, carryId, a.campaignId, context.character.owner_id, expectedCarryRevision, ...(old ? [old.id, a.campaignId, owner, old.version] : []),...reservationArgs),
    old ? db.prepare("UPDATE records SET title=?,visibility=?,body=?,version=version+1,updated_at=? WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventar' AND version=? AND " + guard).bind(data.name, data.visibility, body, now, id, a.campaignId, owner, old.version, ...guardArgs)
      : db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE " + guard).bind(id, a.campaignId, owner, "inventar", data.visibility, data.name, body, "", 1, now, now, ...guardArgs),
    db.prepare("UPDATE entities SET type='ITEM',canon_status='WORKING',visibility=?,title=?,content=?,version=?,updated_at=? WHERE id=? AND campaign_id=? AND " + guard).bind(data.visibility, data.name, body, nextRevision, now, id, a.campaignId, ...guardArgs),
    old ? db.prepare("UPDATE relationships SET visibility=? WHERE campaign_id=? AND source_id=? AND target_id=? AND type='character.owns' AND " + guard).bind(data.visibility, a.campaignId, data.characterId, id, ...guardArgs)
      : db.prepare("INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) SELECT ?,?,?,?,?,?,? WHERE " + guard).bind(crypto.randomUUID(), a.campaignId, data.characterId, id, "character.owns", data.visibility, now, ...guardArgs),
    db.prepare("DELETE FROM inventory_media_grants WHERE campaign_id=? AND item_id=? AND (file_id<>? OR ? IS NULL) AND EXISTS(SELECT 1 FROM records i WHERE i.id=? AND i.campaign_id=? AND i.owner_id=? AND i.body=?) AND "+guard).bind(a.campaignId,id,data.imageFileId??null,data.imageFileId??null,id,a.campaignId,owner,body,...guardArgs),
    db.prepare("INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) SELECT ?,?,?,?,?,?,? WHERE " + guard).bind(op, a.campaignId, id, a.id, old ? "inventory." + action : "inventory.created", JSON.stringify({ characterId: data.characterId, revision: nextRevision }), now, ...guardArgs),
    // A successful batch must include every projection and its audit. Checking
    // changes only after batch() has returned cannot roll back an ignored write.
    // SQLite evaluates the invalid JSON branch only on an inconsistent result;
    // its error aborts the same D1 transaction, including the carry latch.
    db.prepare(`SELECT CASE WHEN NOT (${guard}) OR (
      EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND title=? AND visibility=? AND body=? AND version=?)
      AND EXISTS(SELECT 1 FROM entities WHERE id=? AND campaign_id=? AND owner_id=? AND type='ITEM' AND canon_status='WORKING' AND title=? AND visibility=? AND content=? AND version=?)
      AND (SELECT count(*) FROM relationships WHERE campaign_id=? AND target_id=? AND type='character.owns')=1
      AND EXISTS(SELECT 1 FROM relationships WHERE campaign_id=? AND source_id=? AND target_id=? AND type='character.owns' AND visibility=?)
      AND NOT EXISTS(SELECT 1 FROM inventory_media_grants WHERE campaign_id=? AND item_id=? AND (file_id<>? OR ? IS NULL))
      AND EXISTS(SELECT 1 FROM world_events WHERE id=? AND campaign_id=? AND entity_id=? AND actor_id=? AND type=?)
    ) THEN 1 ELSE json('inventory write consistency failure') END AS verified`).bind(...guardArgs,
      id,a.campaignId,owner,data.name,data.visibility,body,nextRevision,
      id,a.campaignId,owner,data.name,data.visibility,body,nextRevision,
      a.campaignId,id,a.campaignId,data.characterId,id,data.visibility,
      a.campaignId,id,data.imageFileId??null,data.imageFileId??null,
      op,a.campaignId,id,a.id,old?'inventory.'+action:'inventory.created'),
  ];
  const results = await db.batch(statements);
  if (!results[1].meta.changes || !results[2].meta.changes) throw new HttpError(409, "Konflikt: Gegenstand oder Trageprofil wurde inzwischen geändert. Deine Eingabe wurde nicht übernommen. Bitte neu laden.");
  return { id, revision: nextRevision };
}
