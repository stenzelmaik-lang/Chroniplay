import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {legacyRepairPlan} from '../server/inventory-legacy-repair-plan.ts';
import {legacyRepairInput} from '../domain/inventory-legacy-repair.ts';
test('legacy repair preserves original bytes and atomically repairs one owned row without inventing acquisition value',()=>{
 const db=new DatabaseSync(':memory:');try{
 db.exec('PRAGMA foreign_keys=ON');const root=new URL('../drizzle/',import.meta.url);for(const file of readdirSync(root).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(file,root),'utf8'));
 db.exec("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES('repair-owner','chronik-von-kleve','repair@example.invalid','Synthetic','active',1,'now')");
 const original='{ "characterId":"repair-char", "quantity":"unknown", "category":"old", "unknown":{"preserve":true} }';
 for(const [id,kind,body] of [['repair-char','charaktere','{}'],['item.repair-source','inventar',original]])db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,'chronik-von-kleve','repair-owner',?,'private',?,?,'PRIVATE_GM_BODY',1,'now','now')").run(id,kind,id,body);
 db.exec("UPDATE entities SET type='ITEM' WHERE id='item.repair-source'; INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) VALUES('repair-owns','chronik-von-kleve','repair-char','item.repair-source','character.owns','private','now')");
 const next=JSON.stringify({characterId:'repair-char',category:'Werkzeug',quantity:2,location:'STORED',status:'Gelagert',unknown:{preserve:true},acquisition:{kind:'legacy'}});
 const state={campaignId:'chronik-von-kleve',actorId:'repair-owner',characterId:'repair-char',characterRevision:1,carryRevision:0,item:{id:'item.repair-source',title:'item.repair-source',body:original,version:1,visibility:'private'},nextTitle:'Confirmed old tool',nextBody:next,sourceHash:createHash('sha256').update(original).digest('hex'),requestHash:'request-hash',clientRequestId:randomUUID(),receiptId:'repair-receipt',reason:'Consciously counted and corrected',now:'2026-12-06'};
 const run=(s=state)=>{const plan=legacyRepairPlan(s);db.exec('BEGIN');try{for(const q of plan.statements){assert.ok(q.params.length<=100);db.prepare(q.sql).all(...q.params);}db.exec('COMMIT');return plan;}catch(e){db.exec('ROLLBACK');throw e;}};
 for(const [table,operation,condition] of [['records','UPDATE',"NEW.kind='inventar'"],['entities','UPDATE',"NEW.id='item.repair-source'"],['records','INSERT',"NEW.kind='inventory_carry'"]]){
 db.exec(`CREATE TRIGGER repair_ignore BEFORE ${operation} ON ${table} WHEN ${condition} BEGIN SELECT RAISE(IGNORE); END`);assert.throws(()=>run());db.exec('DROP TRIGGER repair_ignore');assert.equal(db.prepare("SELECT body FROM records WHERE id='item.repair-source'").get().body,original);assert.equal(db.prepare("SELECT count(*) n FROM world_events WHERE type='inventory.legacy-repair'").get().n,0);
 }
 run({...state,item:{...state.item,version:9}});assert.equal(db.prepare("SELECT body FROM records WHERE id='item.repair-source'").get().body,original);
 const plan=run();assert.equal(db.prepare("SELECT body FROM records WHERE id='item.repair-source'").get().body,next);assert.equal(db.prepare("SELECT gm_body FROM records WHERE id='item.repair-source'").get().gm_body,'PRIVATE_GM_BODY');assert.equal(JSON.parse(plan.payload).original.body,original);assert.equal(db.prepare('SELECT count(*) n FROM commerce_accounts').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM commerce_receipts').get().n,0);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 run({...state,receiptId:'other-receipt',clientRequestId:randomUUID()});assert.equal(db.prepare("SELECT count(*) n FROM world_events WHERE type='inventory.legacy-repair'").get().n,1);
 }finally{db.close();}
});
test('legacy repair request rejects invented authority and ambiguous quantities',()=>{
 const input={itemId:'item.old',characterId:'character',expectedRevision:1,expectedCarryRevision:0,sourceHash:'a'.repeat(64),name:'Tool',category:'Werkzeug',quantity:2,description:'',unitWeightGrams:null,reason:'Explicitly corrected',clientRequestId:randomUUID()};
 assert.ok(legacyRepairInput.safeParse(input).success);for(const patch of [{quantity:0},{quantity:1.5},{ownerId:'forged'},{visibility:'group'},{catalogItemId:'item.fake'},{unitPriceMinor:5000}])assert.equal(legacyRepairInput.safeParse({...input,...patch}).success,false);
});
