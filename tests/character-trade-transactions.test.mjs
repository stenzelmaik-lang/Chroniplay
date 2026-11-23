import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {campaignExport} from '../server/campaign-export.ts';
import {offerPlan,closeOfferPlan} from '../server/character-trade-plan.ts';

test('D1 offers reserve real items atomically; stale, duplicate, foreign and concurrent closing requests do not borrow the winner',async()=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:"export default {fetch(){return new Response('synthetic trade')}}",compatibilityDate:'2026-05-15',d1Databases:{DB:'trade-'+randomUUID()}}));
 try{
  const db=await mf.getD1Database('DB'),journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
  for(const entry of journal.entries){const sql=readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8').replace(/^\s*--(?!> statement-breakpoint).*$/gm,'');const parts=entry.idx===4?sql.split(/(?=CREATE (?:TABLE|INDEX|TRIGGER)|ALTER TABLE)/).filter(v=>v.trim()&&!/^--/.test(v.trim())):sql.split('--> statement-breakpoint');await db.batch(parts.filter(v=>v.trim()).map(sql=>db.prepare(sql)));}
  const campaignId='chronik-von-kleve',now='2026-11-18T18:00:00.000Z',seller='trade-seller',buyer='trade-buyer',characterId='trade-character';
  for(const id of [seller,buyer,'trade-foreign','blocked-target'])await db.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,?,?,?,?,1,?)").bind(id,campaignId,id+'@example.invalid',id,id==='blocked-target'?'blocked':'active',now).run();
  await db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,'charaktere','private','Synthetic source character','{}','',1,?,?)").bind(characterId,campaignId,seller,now,now).run();
  const body=JSON.stringify({characterId,category:'Werkzeug',description:'SYNTHETIC ITEM',quantity:5,status:'Gelagert',location:'STORED',unitWeightGrams:100,slotCost:1,tags:[],testData:true,lifecycleStatus:'ACTIVE'});
  await db.batch([
   db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES('item.trade-test',?,?,'inventar','private','Synthetic source stack',?,'',1,?,?)").bind(campaignId,seller,body,now,now),
   db.prepare("UPDATE entities SET type='ITEM' WHERE id='item.trade-test' AND campaign_id=?").bind(campaignId),
   db.prepare("INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) VALUES(?,?,?,'item.trade-test','character.owns','private',?)").bind(randomUUID(),campaignId,characterId,now),
  ]);
  const state=(changes={})=>({campaignId,actorId:seller,recipientId:buyer,characterId,characterRevision:1,carryRevision:0,id:'trade.'+randomUUID(),rootItemId:'item.trade-test',priceMinor:2500,expiresAt:'2026-11-19T18:00:00.000Z',clientRequestId:randomUUID(),requestHash:'synthetic-offer',entries:[{id:'item.trade-test',revision:1,sourceQuantity:5,quantity:2,sourceBody:body,preview:JSON.stringify({name:'Synthetic source stack',quantity:2})}],now,...changes});
  const execute=plan=>db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
  const snapshot=async()=>({offers:(await db.prepare('SELECT id,status,version,operation_id FROM commerce_trades ORDER BY id').all()).results,items:(await db.prepare('SELECT * FROM commerce_trade_items ORDER BY trade_id,item_id').all()).results,carry:await db.prepare('SELECT version,body FROM records WHERE id=?').bind('carry.'+characterId).first(),events:(await db.prepare("SELECT id,type FROM world_events WHERE type LIKE 'commerce.trade.%' ORDER BY id").all()).results});
  const pristine=await snapshot();
  for(const changes of [{actorId:'trade-foreign'},{recipientId:'blocked-target'},{characterRevision:2},{entries:[{...state().entries[0],revision:2}]}]){await execute(offerPlan(state(changes)));assert.deepEqual(await snapshot(),pristine);}
  const pending=state();
  await db.prepare("CREATE TRIGGER trade_ignore_carry BEFORE UPDATE ON records WHEN NEW.kind='inventory_carry' BEGIN SELECT RAISE(IGNORE); END").run();
  await assert.rejects(execute(offerPlan(pending)));assert.deepEqual(await snapshot(),pristine);
  await db.prepare('DROP TRIGGER trade_ignore_carry').run();
  const result=await execute(offerPlan(pending));assert.equal(result[0].meta.changes,1);assert.equal((await snapshot()).carry.version,1);assert.equal((await snapshot()).items[0].quantity,2);
  const once=await snapshot();
  await execute(offerPlan({...state(),carryRevision:1,clientRequestId:pending.clientRequestId}));assert.deepEqual(await snapshot(),once,'replayed request does not create or reserve twice');
  await execute(offerPlan(state({carryRevision:1})));assert.deepEqual(await snapshot(),once,'overlapping active offer cannot reserve an already reserved source');
  await execute(closeOfferPlan({campaignId,actorId:seller,id:pending.id,expectedRevision:1,action:'rejected',now}));assert.deepEqual(await snapshot(),once,'seller cannot impersonate rejecting recipient');
  await db.prepare("CREATE TRIGGER trade_ignore_close_audit BEFORE INSERT ON world_events WHEN NEW.type='commerce.trade.cancelled' BEGIN SELECT RAISE(IGNORE); END").run();
  await assert.rejects(execute(closeOfferPlan({campaignId,actorId:seller,id:pending.id,expectedRevision:1,action:'cancelled',now})));assert.deepEqual(await snapshot(),once);
  await db.prepare('DROP TRIGGER trade_ignore_close_audit').run();
  const race=await Promise.all([execute(closeOfferPlan({campaignId,actorId:seller,id:pending.id,expectedRevision:1,action:'cancelled',now})),execute(closeOfferPlan({campaignId,actorId:buyer,id:pending.id,expectedRevision:1,action:'rejected',now}))]);
  assert.deepEqual(race.map(result=>result[0].meta.changes).sort(),[0,1]);assert.equal((await snapshot()).events.length,2);assert.equal((await snapshot()).offers[0].version,2);
  await execute(offerPlan(state({carryRevision:1})));assert.equal((await snapshot()).offers.length,2);assert.equal((await snapshot()).carry.version,2,'closing actually releases the reservation');
  await db.batch([
   db.prepare("INSERT INTO files(id,campaign_id,owner_id,visibility,name,mime,size,key,created_at) VALUES('private.trade-photo',?,?,'private','PRIVATE_PHOTO_NAME','image/png',100,'PRIVATE_PHOTO_KEY',?)").bind(campaignId,seller,now),
   db.prepare("UPDATE records SET title='PRIVATE_INVENTORY_TOKEN',body=json_set(body,'$.imageFileId','private.trade-photo') WHERE id='item.trade-test'"),
   db.prepare("INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) VALUES('private.inventory-event',?,'item.trade-test',?,'inventory.updated',?,?)").bind(campaignId,seller,JSON.stringify({private:'PRIVATE_EVENT_TOKEN'}),now),
   db.prepare("INSERT INTO world_events(id,campaign_id,entity_id,actor_id,type,payload,created_at) VALUES('private.profile-event',?,?,?,'inventory.profile',?,?)").bind(campaignId,characterId,seller,JSON.stringify({private:'PRIVATE_CARRY_TOKEN'}),now),
   db.prepare("INSERT INTO recovery_sources(id,campaign_id,sha256,r2_key,metadata,created_at) VALUES('private.recovery-source',?,'synthetic','test',?,?)").bind(campaignId,JSON.stringify({itemId:'item.trade-test',name:'PRIVATE_RECOVERY_TOKEN'}),now),
  ]);
  await db.batch([
   db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES('item.shared-legacy-child',?,?,'inventar','sl','Shared legacy contents',?,'',1,?,?)").bind(campaignId,seller,JSON.stringify({characterId,category:'Werkzeug',quantity:1,description:'Visible contents',parentContainerId:'item.trade-test',unitWeightGrams:1,status:'Mitgeführt',location:'BACKPACK'}),now,now),
   db.prepare("UPDATE entities SET type='ITEM' WHERE id='item.shared-legacy-child'"),
   db.prepare("UPDATE records SET body=json_set(body,'$.inventory','PRIVATE_CHARACTER_INVENTORY_TOKEN') WHERE id=?").bind(characterId),
   db.prepare("UPDATE entities SET content=json_set(content,'$.inventory','PRIVATE_CHARACTER_INVENTORY_TOKEN') WHERE id=?").bind(characterId),
  ]);
  const foreignExport=await campaignExport(db,{id:'trade-foreign',campaignId,gm:true,status:'active',role:'campaign_gm'}),serialized=JSON.stringify(foreignExport);
  for(const marker of ['item.trade-test','PRIVATE_INVENTORY_TOKEN','PRIVATE_PHOTO_NAME','PRIVATE_PHOTO_KEY','PRIVATE_EVENT_TOKEN','PRIVATE_CARRY_TOKEN','PRIVATE_RECOVERY_TOKEN','PRIVATE_CHARACTER_INVENTORY_TOKEN'])assert.ok(!serialized.includes(marker),'SL export must omit '+marker);
  assert.equal(JSON.parse(foreignExport.records.find(r=>r.id==='item.shared-legacy-child').body).parentContainerId,null,'shared legacy contents do not disclose their hidden private bag');
  const ownExport=await campaignExport(db,{id:seller,campaignId,gm:true,status:'active',role:'campaign_gm'});
  assert.ok(JSON.stringify(ownExport).includes('PRIVATE_INVENTORY_TOKEN'));assert.ok(ownExport.records.some(r=>r.id==='carry.'+characterId));
  assert.deepEqual((await db.prepare('PRAGMA foreign_key_check').all()).results,[]);
 }finally{await mf.dispose();}
});
