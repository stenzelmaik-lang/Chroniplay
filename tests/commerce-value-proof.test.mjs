import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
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
  assert.equal(await purchaseValueProof(db,'other-campaign','proof-owner','item.proof'),null);
  assert.equal(await purchaseValueProof(db,'chronik-von-kleve','foreign-owner','item.proof'),null);
  for(const patch of [{quantity:4},{quantity:0},{catalogItemId:'item.other'},{characterId:'other'},{lifecycleStatus:'ARCHIVED'},{acquisition:{kind:'authored'}},{acquisition:{kind:'purchase',receiptId:'copied'}}]){
   raw.prepare("UPDATE records SET body=? WHERE id='item.proof'").run(JSON.stringify({...body,...patch}));
   assert.equal(await proof(),null,JSON.stringify(patch));
  }
 }finally{raw.close();}
});
