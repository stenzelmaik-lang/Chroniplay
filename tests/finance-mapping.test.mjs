import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {projectEntity} from '../server/entities.ts';
import {financeMappingPlan} from '../server/finance-mapping-plan.ts';
import {openingBalanceMinor,financeMappingInput} from '../domain/finance-mapping.ts';

test('opening Euro input never guesses locale, rounds ambiguous precision or accepts injected authority',()=>{
 assert.equal(openingBalanceMinor('125,55'),12555);assert.equal(openingBalanceMinor('125.5'),12550);assert.equal(openingBalanceMinor('90000000000.00'),9000000000000);
 for(const v of ['125.555','1.000,00','1e3','-1','0','2 €','90000000000.01','9'.repeat(1000)])assert.equal(openingBalanceMinor(v),null,v);
 assert.equal(financeMappingInput.safeParse({action:'approve',proposalId:'x',expectedRevision:1,clientRequestId:crypto.randomUUID(),ownerId:'forged'}).success,false);
});
test('approved source mapping creates one opening account, preserves legacy bytes and rolls back ignored writes',()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec('PRAGMA foreign_keys=ON');const root=new URL('../drizzle/',import.meta.url);for(const file of readdirSync(root).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(file,root),'utf8'));
  for(const id of ['map-owner','map-gm'])db.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,'chronik-von-kleve',?,?,'active',1,'now')").run(id,id+'@example.invalid',id);
  const legacy='{ "balance":125.555, "notes":"PRIVATE_LEGACY_FINANCE", "unknown":{"preserve":true} }',sourceHash=createHash('sha256').update(legacy).digest('hex');
  const proposal={context:'finance-mapping',status:'pending',sourceId:'map-source',sourceHash,sourceRevision:7,characterId:'map-character',amountMinor:22000};
  for(const [id,kind,body,version] of [['map-character','charaktere','{}',1],['map-source','wirtschaft',legacy,7],['map-proposal','notizen',JSON.stringify(proposal),1]])db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,'chronik-von-kleve','map-owner',?,'sl',?,?,'',?,'now','now')").run(id,kind,id,body,version);
  db.exec("UPDATE entities SET canon_status='WORKING' WHERE id='map-character'");
  const state={campaignId:'chronik-von-kleve',actorId:'map-gm',clientRequestId:'request.map',requestHash:'hash',receiptId:'receipt.map',now:'2026-11-24',characterId:'map-character',characterRevision:1,ownerId:'map-owner',accountId:'account.map-character',accountRevision:0,balanceMinor:0,deltaMinor:22000,reason:'Explicit synthetic approval',source:{id:'map-source',ownerId:'map-owner',version:7,body:legacy},sourceHash,proposal:{id:'map-proposal',ownerId:'map-owner',version:1,body:JSON.stringify(proposal)}};
  const run=(s=state)=>{const plan=financeMappingPlan(s);db.exec('BEGIN');try{for(const q of plan.statements){assert.ok(q.params.length<=100);db.prepare(q.sql).run(...q.params);}db.exec('COMMIT');return plan;}catch(e){db.exec('ROLLBACK');throw e;}};
  for(const table of ['commerce_accounts','world_events']){db.exec(`CREATE TRIGGER mapping_ignore BEFORE INSERT ON ${table} BEGIN SELECT RAISE(IGNORE); END`);assert.throws(()=>run());assert.equal(db.prepare('SELECT count(*) n FROM commerce_receipts').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM commerce_accounts').get().n,0);db.exec('DROP TRIGGER mapping_ignore');}
  assert.throws(()=>run({...state,source:{...state.source,version:8}}));assert.equal(db.prepare('SELECT count(*) n FROM commerce_accounts').get().n,0,'stale source does not open an account');
  const plan=run();assert.equal(db.prepare('SELECT balance_minor FROM commerce_accounts').get().balance_minor,22000);assert.equal(db.prepare("SELECT body FROM records WHERE id='map-source'").get().body,legacy);assert.ok(!JSON.stringify(plan.receipt).includes('PRIVATE_LEGACY_FINANCE'));
  run({...state,clientRequestId:'request.other',receiptId:'receipt.other'});assert.equal(db.prepare('SELECT count(*) n FROM commerce_receipts').get().n,1);assert.equal(db.prepare('SELECT balance_minor FROM commerce_accounts').get().balance_minor,22000);
  assert.throws(()=>financeMappingPlan({...state,accountRevision:1}));assert.throws(()=>financeMappingPlan({...state,ownerId:'forged-owner'}));assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close();}
});

test('financial mapping consent cannot be widened to other players through stale generic knowledge grants',()=>{
 const campaignId='chronik-von-kleve',a={id:'owner',campaignId,gm:false,status:'active'},b={...a,id:'other'},gm={...a,id:'gm',gm:true};
 const e={id:'finance-map.synthetic',legacyRecordId:'finance-map.synthetic',campaignId,type:'LEGACY',canonStatus:'WORKING',ownerId:'owner',visibility:'sl',title:'Mapping',content:{context:'finance-mapping',amountMinor:22000},gmBody:'',version:1,createdAt:'now',updatedAt:'now'};
 const grant={entity_id:e.id,audience:'group',subject_id:campaignId,state:'DISCOVERED'};
 assert.equal(projectEntity(b,e,[grant]),null);assert.ok(projectEntity(a,e,[]));assert.ok(projectEntity(gm,e,[]));
});
