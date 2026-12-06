import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {acquisitionValueProof} from '../server/inventory-value-chain.ts';
test('buyback follows frozen accepted transfer chains including retained whole-item identities and splits',async()=>{
 const raw=new DatabaseSync(':memory:');try{
 raw.exec('PRAGMA foreign_keys=ON');const root=new URL('../drizzle/',import.meta.url);for(const file of readdirSync(root).filter(f=>f.endsWith('.sql')).sort())raw.exec(readFileSync(new URL(file,root),'utf8'));
 for(const owner of ['chain-a','chain-b']){raw.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,'chronik-von-kleve',?,?,'active',1,'now')").run(owner,owner+'@example.invalid',owner);raw.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,'chronik-von-kleve',?,'charaktere','private',?,'{}','',1,'now','now')").run(owner+'-char',owner,owner);}
 const original={characterId:'chain-a-char',catalogItemId:'item.synthetic',quantity:4,lifecycleStatus:'ACTIVE',acquisition:{kind:'purchase',receiptId:'chain-purchase'}};
 function record(id,owner,body){raw.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,'chronik-von-kleve',?,'inventar','private',?,?, '',1,'now','now')").run(id,owner,id,JSON.stringify(body));}
 function receipt(id,actor,kind,body){raw.prepare("INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,integrity,created_at) VALUES(?,'chronik-von-kleve',?,?, 'hash',?,?,?,1,'now')").run(id,actor,id,id,kind,JSON.stringify(body));}
 record('item.chain','chain-a',original);receipt('chain-purchase','chain-a','purchase',{itemId:'item.chain',characterId:'chain-a-char',catalogItemId:'item.synthetic',quantity:4,unitPriceMinor:1500,totalMinor:6000});
 function transfer(id,sourceId,destId,seller,recipient,body,quantity){
 raw.prepare("INSERT INTO commerce_trades(id,campaign_id,seller_id,recipient_id,seller_character_id,root_item_id,client_request_id,request_hash,price_minor,status,version,expires_at,created_at,updated_at,accepted_character_id,operation_id,integrity) VALUES(?,'chronik-von-kleve',?,?,?,?,?,'hash',0,'accepted',2,'later','now','now',?,?,1)").run(id,seller,recipient,seller+'-char',sourceId,id,recipient+'-char',id);
 raw.prepare("INSERT INTO commerce_trade_items(campaign_id,trade_id,item_id,expected_revision,quantity,source_quantity,source_body,preview) VALUES('chronik-von-kleve',?,?,1,?,?,?,'{}')").run(id,sourceId,quantity,body.quantity,JSON.stringify(body));
 receipt(id+'-incoming',recipient,'trade',{tradeId:id,direction:'incoming',characterId:recipient+'-char',counterpartyId:seller,items:[{itemId:destId,sourceItemId:sourceId,quantity}]});
 }
 transfer('trade-one','item.chain','item.chain','chain-a','chain-b',original,4);
 const first={...original,characterId:'chain-b-char',acquisition:{kind:'trade',tradeId:'trade-one',sourceItemId:'item.chain'}};
 raw.prepare("UPDATE records SET owner_id='chain-b',body=? WHERE id='item.chain'").run(JSON.stringify(first));
 const db={prepare:sql=>({bind:(...args)=>({first:async()=>raw.prepare(sql).get(...args)??null})})},proof=(id='item.chain',owner='chain-b')=>acquisitionValueProof(db,'chronik-von-kleve',owner,id);
 assert.deepEqual(JSON.parse(JSON.stringify(await proof())),{receiptId:'chain-purchase',unitPriceMinor:1500});
 transfer('trade-two','item.chain','item.split','chain-b','chain-a',first,2);
 const split={...first,characterId:'chain-a-char',quantity:2,acquisition:{kind:'trade',tradeId:'trade-two',sourceItemId:'item.chain'}};record('item.split','chain-a',split);
 assert.ok(await proof('item.split','chain-a'),'two-hop split proves the original paid value');
 record('item.clone','chain-a',split);assert.equal(await proof('item.clone','chain-a'),null,'copied transfer fields cannot prove a new identity');
 for(const patch of [{quantity:3},{catalogItemId:'item.other'},{characterId:'wrong'},{acquisition:{kind:'trade',tradeId:'trade-two',sourceItemId:'item.forged'}},{acquisition:{kind:'authored'}},{lifecycleStatus:'ARCHIVED'}]){raw.prepare("UPDATE records SET body=? WHERE id='item.split'").run(JSON.stringify({...split,...patch}));assert.equal(await proof('item.split','chain-a'),null,JSON.stringify(patch));}
 raw.prepare("UPDATE records SET body=? WHERE id='item.split'").run(JSON.stringify(split));
 raw.prepare("UPDATE commerce_trades SET status='cancelled' WHERE id='trade-one'").run();assert.equal(await proof('item.split','chain-a'),null,'a nonaccepted ancestor invalidates the chain');raw.prepare("UPDATE commerce_trades SET status='accepted' WHERE id='trade-one'").run();
 raw.prepare("UPDATE commerce_trade_items SET source_body=json_set(source_body,'$.catalogItemId','item.other') WHERE trade_id='trade-one'").run();assert.equal(await proof('item.split','chain-a'),null,'changed snapshot catalog cannot inherit value');
 assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{raw.close();}
});
