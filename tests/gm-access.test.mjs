import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {gmAccessState,gmDecisionInput,gmRequestInput} from '../domain/gm-access.ts';

// Plattform-Öffnung Phase 1 (05.12.2026): SL access request and operator decision.
test('Request input: optional message up to 1000 characters, nothing else',()=>{
  assert.equal(gmRequestInput.safeParse({action:'request',message:''}).success,true);
  assert.equal(gmRequestInput.safeParse({action:'request',message:'x'.repeat(1000)}).success,true);
  assert.equal(gmRequestInput.safeParse({action:'request',message:'x'.repeat(1001)}).success,false);
  assert.equal(gmRequestInput.safeParse({action:'request',message:'',memberId:'someone-else'}).success,false,'no foreign member id');
  assert.equal(gmRequestInput.safeParse({action:'withdraw',id:'r1',version:0}).success,false);
  assert.equal(gmRequestInput.safeParse({action:'approve',id:'r1',version:1,reason:''}).success,false,'players cannot decide');
});
test('Decision input: rejection and revocation need a reason, approval does not',()=>{
  assert.equal(gmDecisionInput.safeParse({action:'approve',id:'r1',version:1,reason:''}).success,true);
  assert.equal(gmDecisionInput.safeParse({action:'reject',id:'r1',version:1,reason:''}).success,false);
  assert.equal(gmDecisionInput.safeParse({action:'reject',id:'r1',version:1,reason:'Noch keine Runde geplant'}).success,true);
  assert.equal(gmDecisionInput.safeParse({action:'revoke',memberId:'m1',version:1,reason:'  '}).success,false);
  assert.equal(gmDecisionInput.safeParse({action:'grant_admin',id:'r1',version:1,reason:'x'}).success,false);
});
test('Profile state: entitled beats pending, everything else may ask',()=>{
  assert.equal(gmAccessState(true,{status:'pending'}),'entitled');
  assert.equal(gmAccessState(false,{status:'pending'}),'pending');
  for(const status of ['approved','rejected','withdrawn'])assert.equal(gmAccessState(false,{status}),'can_request');
  assert.equal(gmAccessState(false,null),'can_request');
});
test('Migration 0021 is additive and enforces one open request per member',()=>{
  const sql=readFileSync(new URL('../drizzle/0021_gm_access_requests.sql',import.meta.url),'utf8');
  assert.doesNotMatch(sql,/(^|breakpoint)\s*(DROP|ALTER|DELETE|UPDATE|INSERT)\b/im,'only new tables and indexes');
  const db=new DatabaseSync(':memory:');
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE members(id TEXT PRIMARY KEY); INSERT INTO members VALUES('m1'),('m2');");
  for(const statement of sql.split('--> statement-breakpoint'))if(statement.trim())db.exec(statement);
  const insert=(id,member,status)=>db.prepare("INSERT INTO gm_access_requests(id,member_id,status,created_at,updated_at) VALUES(?,?,?,'t','t')").run(id,member,status);
  insert('r1','m1','pending');
  assert.throws(()=>insert('r2','m1','pending'),/UNIQUE/,'second open request is refused');
  insert('r3','m1','rejected');insert('r4','m2','pending');
  assert.throws(()=>insert('r5','m1','granted'),/CHECK/);
  assert.throws(()=>insert('r6','missing','pending'),/FOREIGN KEY/);
  assert.throws(()=>db.prepare("INSERT INTO gm_access_requests(id,member_id,status,message,created_at,updated_at) VALUES('r7','m2','withdrawn',?,'t','t')").run('x'.repeat(1001)),/CHECK/);
  const grant=entitlement=>db.prepare("INSERT INTO platform_entitlements(member_id,entitlement,status,granted_by,created_at,updated_at) VALUES('m1',?,'active','admin','t','t')").run(entitlement);
  grant('campaign_creator');
  assert.throws(()=>grant('campaign_creator'),/UNIQUE|PRIMARY/);
  assert.throws(()=>db.prepare("INSERT INTO platform_entitlements(member_id,entitlement,status,granted_by,created_at,updated_at) VALUES('m2','platform_admin','active','admin','t','t')").run(),/CHECK/,'no admin rights through this table');
});
test('Membership input: only Spieler or SL, always with a reason',async()=>{
  const {membershipInput}=await import('../domain/gm-access.ts');
  const base={action:'assign',accountId:'a1',campaignId:'c1',role:'player',reason:'neu in der Runde'};
  assert.equal(membershipInput.safeParse(base).success,true);
  for(const role of ['campaign_owner','campaign_editor','platform_admin'])assert.equal(membershipInput.safeParse({...base,role}).success,false,role);
  assert.equal(membershipInput.safeParse({...base,reason:'  '}).success,false);
  assert.equal(membershipInput.safeParse({action:'set_status',accountId:'a1',campaignId:'c1',status:'pending',version:1,reason:'Pause'}).success,false);
  assert.equal(membershipInput.safeParse({action:'set_status',accountId:'a1',campaignId:'c1',status:'blocked',version:1,reason:'Pause'}).success,true);
});
