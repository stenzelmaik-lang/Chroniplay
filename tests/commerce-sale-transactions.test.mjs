import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {salePlan} from '../server/commerce-sale-plan.ts';
import {purchaseValueProof} from '../server/inventory-provenance.ts';
test('sale valuation binds the original purchase receipt to the actual remaining owner, item, character and catalog',async()=>{
 const raw=new DatabaseSync(':memory:');
 try{
  const root=new URL('../drizzle/',import.meta.url);
  for(const name of readdirSync(root).filter(n=>n.endsWith('.sql')).sort())raw.exec(readFileSync(new URL(name,root),'utf8'));
  raw.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES('proof-owner','chronik-von-kleve','proof@example.invalid','Synthetic','active',1,'now')").run();
  const body={characterId:'proof-character',catalogItemId:'item.synthetic',quantity:2,lifecycleStatus:'ACTIVE',acquisition:{kind:'purchase',receiptId:'proof-receipt'}};
  raw.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES('item.proof','chronik-von-kleve','proof-owner','inventar','private','Synthetic',?,'',1,'now','now')").run(JSON.stringify(body));
  const receipt={itemId:'item.proof',characterId:body.characterId,catalogItemId:body.catalogItemId,quantity:3,unitPriceMinor:1500,totalMinor:4500};
  raw.prepare("INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,integrity,created_at) VALUES('proof-receipt','chronik-von-kleve','proof-owner','request','hash','operation','purchase',?,1,'now')").run(JSON.stringify(receipt));
  const db={prepare:sql=>({bind:(...args)=>({first:async()=>raw.prepare(sql).get(...args)??null})})};
  const proof=()=>purchaseValueProof(db,'chronik-von-kleve','proof-owner','item.proof');
  assert.deepEqual(JSON.parse(JSON.stringify(await proof())),{receiptId:'proof-receipt',unitPriceMinor:1500});
  raw.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES('proof-character','chronik-von-kleve','proof-owner','charaktere','sl','Synthetic','{}','',1,'now','now')").run();
  raw.prepare("INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) VALUES('proof-edge','chronik-von-kleve','proof-character','item.proof','character.owns','private','now')").run();
  raw.prepare("INSERT INTO commerce_accounts(id,campaign_id,character_id,owner_id,currency,balance_minor,version,created_at,updated_at) VALUES('proof-account','chronik-von-kleve','proof-character','proof-owner','EUR',100,1,'now','now')").run();
  raw.prepare("INSERT INTO commerce_merchants(id,campaign_id,owner_id,name,role,description,status,buyback_basis_points,version,created_at,updated_at) VALUES('proof-shop','chronik-von-kleve','proof-owner','Synthetic','test','test','active',5000,1,'now','now')").run();
  raw.prepare("INSERT INTO commerce_stock(id,campaign_id,merchant_id,catalog_item_id,unit_price_minor,quantity,status,version,created_at,updated_at) VALUES('proof-stock','chronik-von-kleve','proof-shop','item.synthetic',2000,3,'active',1,'now','now')").run();
  const saleBody={...body,location:'STORED',status:'Gelagert'};
  raw.prepare("UPDATE records SET body=? WHERE id='item.proof'").run(JSON.stringify(saleBody));
  raw.exec("UPDATE entities SET canon_status='WORKING' WHERE id IN ('proof-character','item.proof')");
  const version=raw.prepare("SELECT version FROM records WHERE id='item.proof'").get().version;
  const state={campaignId:'chronik-von-kleve',actorId:'proof-owner',characterId:'proof-character',characterRevision:1,carryRevision:0,item:{id:'item.proof',title:'Synthetic',body:JSON.stringify(saleBody),version},quantityBefore:2,amount:1,reason:'Händlerrückkauf',account:{id:'proof-account',version:1,balanceMinor:100},stock:{id:'proof-stock',version:1,quantity:3,unitPriceMinor:2000,merchantId:'proof-shop',merchantRevision:1,basisPoints:5000},purchaseReceiptId:'proof-receipt',originalUnitPriceMinor:1500,clientRequestId:'sale-request',requestHash:'hash',receiptId:'sale-receipt',now:'2026-11-24T12:00:00Z'};
  const plan=salePlan(state);
  const run=(selected=plan)=>{raw.exec('BEGIN');try{for(const st of selected.statements){assert.ok(st.params.length<=100);raw.prepare(st.sql).run(...st.params);}raw.exec('COMMIT');}catch(e){raw.exec('ROLLBACK');throw e;}};
  raw.exec("UPDATE entities SET type='ITEM',visibility='private' WHERE id='item.proof'");
  for(const [table,event,condition] of [['commerce_accounts','UPDATE','1'],['records','UPDATE',"OLD.id='item.proof'"],['records','UPDATE',"OLD.id='carry.proof-character'"],['entities','UPDATE',"OLD.id='item.proof'"],['world_events','INSERT','1']]){
   raw.exec(`CREATE TRIGGER sale_missing_write BEFORE ${event} ON ${table} WHEN ${condition} BEGIN SELECT RAISE(IGNORE); END`);
   try{assert.throws(()=>run(salePlan(state)),table+' ignored write must roll back');assert.equal(raw.prepare("SELECT balance_minor FROM commerce_accounts WHERE id='proof-account'").get().balance_minor,100);assert.equal(raw.prepare("SELECT count(*) n FROM commerce_receipts WHERE kind='sale'").get().n,0);}finally{raw.exec('DROP TRIGGER sale_missing_write');}
  }
  raw.exec("CREATE TRIGGER sale_ignore BEFORE UPDATE ON commerce_stock BEGIN SELECT RAISE(IGNORE); END");
  assert.throws(run);assert.equal(raw.prepare("SELECT balance_minor FROM commerce_accounts WHERE id='proof-account'").get().balance_minor,100);
  raw.exec('DROP TRIGGER sale_ignore');run();
  assert.equal(raw.prepare("SELECT balance_minor FROM commerce_accounts WHERE id='proof-account'").get().balance_minor,850);
  assert.equal(raw.prepare("SELECT quantity FROM commerce_stock WHERE id='proof-stock'").get().quantity,4);
  assert.equal(JSON.parse(raw.prepare("SELECT body FROM records WHERE id='item.proof'").get().body).quantity,1);
  run(salePlan(state));assert.equal(raw.prepare("SELECT balance_minor FROM commerce_accounts WHERE id='proof-account'").get().balance_minor,850);

  assert.equal(await purchaseValueProof(db,'other-campaign','proof-owner','item.proof'),null);
  assert.equal(await purchaseValueProof(db,'chronik-von-kleve','foreign-owner','item.proof'),null);
  for(const patch of [{quantity:4},{quantity:0},{catalogItemId:'item.other'},{characterId:'other'},{lifecycleStatus:'ARCHIVED'},{acquisition:{kind:'authored'}},{acquisition:{kind:'purchase',receiptId:'copied'}}]){
   raw.prepare("UPDATE records SET body=? WHERE id='item.proof'").run(JSON.stringify({...body,...patch}));
   assert.equal(await proof(),null,JSON.stringify(patch));
  }
 }finally{raw.close();}
});
