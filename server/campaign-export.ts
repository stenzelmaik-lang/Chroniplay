import type { Actor } from "@/domain/types";
// One D1 batch gives a consistent authorized snapshot. Full administrative
// backup and R2 objects are separate from this user-facing campaign export.
export async function campaignExport(db:D1Database,a:Actor){
  if(!a.gm||a.status!=="active")throw Error("GM required");
  const names=["campaigns","entities","relationships","knowledge","world_events","records","files","members","recovery_sources","recovery_records","recovery_conflicts","location_nodes","location_actions","favor_obligations","favor_crises","favor_events","commerce_merchants","commerce_stock","commerce_accounts","commerce_receipts","commerce_trades","commerce_trade_items","inventory_media_grants","inventory_operations","commerce_purchase_cancellations"] as const;
  const hidden=`WITH hidden_inventory AS (
    SELECT id FROM records WHERE campaign_id=? AND owner_id<>? AND ((kind='inventar' AND visibility='private') OR kind='inventory_carry')
    UNION SELECT id FROM entities WHERE campaign_id=? AND owner_id<>? AND type='ITEM' AND visibility='private'
  ) `;
  const receiptScope=(prefix:string)=>`(${prefix}actor_id=? OR ${prefix}kind IN ('merchant','stock') OR EXISTS(SELECT 1 FROM commerce_accounts ca WHERE ca.campaign_id=${prefix}campaign_id AND ca.character_id=json_extract(${prefix}body,'$.characterId') AND ca.owner_id=?))`;
  const queries=names.map(name=>{
    let sql=`SELECT * FROM ${name} WHERE ${name==='campaigns'?'id':'campaign_id'}=?`;
    const values:(string|number)[]=[a.campaignId];
    if(name==='favor_events')sql='SELECT e.* FROM favor_events e JOIN favor_obligations f ON f.id=e.obligation_id WHERE f.campaign_id=?';
    if(name==='records'){
      sql+=" AND id NOT IN (SELECT id FROM hidden_inventory) AND (coalesce(json_extract(body,'$.context'),'')<>'sl-message' OR owner_id=? OR json_extract(body,'$.senderId')=?) AND (coalesce(json_extract(body,'$.context'),'')<>'table-material' OR owner_id=?)";
      values.push(a.id,a.id,a.id);
    }else if(name==='entities'){
      sql+=" AND id NOT IN (SELECT id FROM hidden_inventory) AND coalesce(legacy_record_id,id) NOT IN (SELECT id FROM hidden_inventory) AND NOT EXISTS(SELECT 1 FROM records r WHERE r.campaign_id=entities.campaign_id AND r.id=entities.legacy_record_id AND json_valid(r.body) AND json_extract(r.body,'$.context')='table-material' AND r.owner_id<>?)";values.push(a.id);
    }else if(name==='relationships')sql+=' AND source_id NOT IN (SELECT id FROM hidden_inventory) AND target_id NOT IN (SELECT id FROM hidden_inventory)';
    else if(name==='knowledge')sql+=' AND entity_id NOT IN (SELECT id FROM hidden_inventory)';
    else if(name==='files'){
      sql+=" AND (owner_id=? OR visibility<>'private' OR NOT EXISTS(SELECT 1 FROM records r WHERE r.campaign_id=files.campaign_id AND r.id IN (SELECT id FROM hidden_inventory) AND json_extract(r.body,'$.imageFileId')=files.id))";values.push(a.id);
    }else if(name==='commerce_accounts'){sql+=' AND owner_id=?';values.push(a.id);}
    else if(name==='commerce_receipts'){sql+=' AND '+receiptScope('commerce_receipts.');values.push(a.id,a.id);}
    else if(name==='world_events'){
      const ownTrade="EXISTS(SELECT 1 FROM commerce_trades t WHERE t.campaign_id=world_events.campaign_id AND t.id=json_extract(world_events.payload,'$.tradeId') AND (t.seller_id=? OR t.recipient_id=?))";
      sql+=" AND ((entity_id IS NULL OR entity_id NOT IN (SELECT id FROM hidden_inventory)) OR (type LIKE 'commerce.trade.%' AND "+ownTrade+")) AND (type NOT LIKE 'inventory.%' OR actor_id=? OR EXISTS(SELECT 1 FROM records r WHERE r.campaign_id=world_events.campaign_id AND r.id=world_events.entity_id AND r.kind='inventar' AND (r.owner_id=? OR r.visibility IN ('sl','group')))) AND (type NOT LIKE 'commerce.%' OR type IN ('commerce.merchant','commerce.stock') OR (type LIKE 'commerce.trade.%' AND "+ownTrade+") OR EXISTS(SELECT 1 FROM commerce_receipts p WHERE p.id=world_events.id AND p.campaign_id=world_events.campaign_id AND "+receiptScope('p.')+'))';values.push(a.id,a.id,a.id,a.id,a.id,a.id,a.id,a.id);
      sql+=" AND (type<>'inventory.legacy-repair' OR actor_id=?)";values.push(a.id);
    }else if(name==='recovery_records'){
      sql+=" AND (entity_id IS NULL OR entity_id NOT IN (SELECT id FROM hidden_inventory)) AND (legacy_id IS NULL OR legacy_id NOT IN (SELECT id FROM hidden_inventory)) AND NOT EXISTS(SELECT 1 FROM hidden_inventory h WHERE instr(metadata,h.id)>0)";
    }else if(name==='recovery_sources'||name==='recovery_conflicts')sql+=' AND NOT EXISTS(SELECT 1 FROM hidden_inventory h WHERE instr(metadata,h.id)>0)';
    else if(name==='commerce_trades'){sql+=' AND (seller_id=? OR recipient_id=?)';values.push(a.id,a.id);}
    else if(name==='commerce_trade_items'){
      sql="SELECT i.campaign_id,i.trade_id,i.item_id,i.expected_revision,i.quantity,CASE WHEN t.seller_id=? THEN i.source_quantity ELSE NULL END AS source_quantity,CASE WHEN t.seller_id=? THEN i.source_body ELSE NULL END AS source_body,i.preview FROM commerce_trade_items i JOIN commerce_trades t ON t.id=i.trade_id AND t.campaign_id=i.campaign_id WHERE i.campaign_id=? AND (t.seller_id=? OR t.recipient_id=?)";values.splice(0,values.length,a.id,a.id,a.campaignId,a.id,a.id);
    }else if(name==='inventory_operations'||name==='commerce_purchase_cancellations'){sql+=' AND actor_id=?';values.push(a.id);}
    else if(name==='inventory_media_grants'){sql+=' AND owner_id=?';values.push(a.id);}
    return db.prepare(hidden+sql).bind(a.campaignId,a.id,a.campaignId,a.id,...values);
  });
  // Remove dangling references to a deliberately hidden private parent too.
  queries.push(db.prepare(hidden+'SELECT id FROM hidden_inventory').bind(a.campaignId,a.id,a.campaignId,a.id));
  const data=await db.batch<Record<string,unknown>>(queries);
  const hiddenIds=new Set(data[names.length].results.map(row=>row.id));
  for(const name of ['records','entities'] as const){
    const field=name==='records'?'body':'content';
    for(const row of data[names.indexOf(name)].results){
      if(typeof row[field]!=='string')continue;
      try{const body=JSON.parse(row[field] as string);let changed=false;if(body&&hiddenIds.has(body.parentContainerId)){body.parentContainerId=null;changed=true;}if(row.owner_id!==a.id&&(row.kind==='charaktere'||row.type==='CHARACTER')&&body&&'inventory' in body){delete body.inventory;changed=true;}if(changed)row[field]=JSON.stringify(body);}catch{/* Existing opaque legacy JSON remains unchanged. */}
    }
  }
  for(const row of data[names.indexOf('world_events')].results)if(typeof row.type==='string'&&row.type.startsWith('commerce.trade.'))row.payload=projectTradePayload(row.payload);
  return {format:'cvk-campaign-backup',formatVersion:1,scope:'authorized-campaign-projection',campaignId:a.campaignId,exportedAt:new Date().toISOString(),
    privateMessages:'Nur eigene empfangene oder gesendete Briefe. Eine vollständige technische Sicherung erfolgt administrativ außerhalb dieses Benutzerexports.',
    privateInventory:'Private fremde Inventare, Trageprofile, zugehörige Verweise und private Gegenstandsbilder sind auch für die SL ausgeschlossen. Eigene und ausdrücklich geteilte Gegenstände bleiben enthalten. Nutzerentscheidung vom 2026-11-18.',
    privateCommerce:'Eurokonten und persönliche Belege enthalten nur eigene Daten beziehungsweise eigene Kontobuchungen. Händler-/Angebotsverwaltung bleibt für die Kampagnen-SL nachvollziehbar. Händlerbestände und bekannte Gutschriften können indirekte Rückschlüsse erlauben; dies ist keine Zusage vollständiger Unbeobachtbarkeit.',
    ...Object.fromEntries(names.map((name,index)=>[name,data[index].results])),
    binaries:{included:false,storage:'R2',instructions:'Dateibytes und vollständige technische Datenbank getrennt administrativ sichern. Dieser erlaubnisbezogene JSON-Export enthält keine Binärdateien.'},
    encoding:'JSON-Felder bleiben als JSON-Text erhalten; Verweise auf verborgene private Taschen werden entfernt. Dieser Benutzerexport ist wegen persönlicher Daten keine vollständige administrative Wiederherstellungssicherung.',
  };
}

/** Participant audit preserves consented quantities; private character and
 * counterparty receipt references are unnecessary in a user export. */
export function projectTradePayload(raw:unknown){
 try{const body=JSON.parse(typeof raw==='string'?raw:'{}');return JSON.stringify({tradeId:typeof body.tradeId==='string'?body.tradeId:undefined,quantities:Array.isArray(body.quantities)?body.quantities.slice(0,32).filter((entry:Record<string,unknown>)=>typeof entry.sourceItemId==='string'&&Number.isSafeInteger(entry.quantity)).map((entry:Record<string,unknown>)=>({sourceItemId:entry.sourceItemId,quantity:entry.quantity})):undefined});}catch{return '{}';}
}
