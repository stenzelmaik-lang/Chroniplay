import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {merchantPlan,stockPlan,adjustmentPlan} from '../server/commerce-management-plan.ts';
import {purchasePlan} from '../server/commerce-purchase-plan.ts';

test('real isolated D1 purchase batch: debit, stock, character item, ownership, audit and retry latch stay atomic',async()=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:"export default {fetch(){return new Response('test')}}",compatibilityDate:'2026-05-15',d1Databases:{DB:'commerce-'+randomUUID()}}));
 try{
  const db=await mf.getD1Database('DB');
  const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
  for(const entry of journal.entries){const sql=readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8').replace(/^\s*--(?!> statement-breakpoint).*$/gm,'');const parts=entry.idx===4?sql.split(/(?=CREATE (?:TABLE|INDEX|TRIGGER)|ALTER TABLE)/).filter(v=>v.trim()&&!/^--/.test(v.trim())):sql.split('--> statement-breakpoint');await db.batch(parts.filter(v=>v.trim()).map(sql=>db.prepare(sql)));}
  // Repeat only the new additive migration, proving it neither resets nor
  // depends on silently imported legacy balances.
  const newMigration=readFileSync(new URL('../drizzle/0019_inventory_commerce_foundation.sql',import.meta.url),'utf8').replace(/^\s*--(?!> statement-breakpoint).*$/gm,'');
  await db.batch(newMigration.split('--> statement-breakpoint').filter(s=>s.trim()).map(s=>db.prepare(s)));
  const campaignId='chronik-von-kleve',actorId='commerce-test-buyer',characterId='commerce-test-character',now='2026-11-18T12:00:00Z';
  await db.batch([
   db.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,?,?,'Synthetic buyer','active',1,?)").bind(actorId,campaignId,'commerce@example.invalid',now),
   db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,'charaktere','sl','Synthetic character','{}','',1,?,?)").bind(characterId,campaignId,actorId,now,now),
   db.prepare("INSERT INTO commerce_accounts(id,campaign_id,character_id,owner_id,balance_minor,version,created_at,updated_at) VALUES('account.test',?,?,?,10000,1,?,?)").bind(campaignId,characterId,actorId,now,now),
   db.prepare("INSERT INTO commerce_merchants(id,campaign_id,owner_id,name,role,description,status,created_at,updated_at) VALUES('shop.test',?,?,'Synthetic shop','test','test','active',?,?)").bind(campaignId,actorId,now,now),
   db.prepare("INSERT INTO commerce_stock(id,campaign_id,merchant_id,catalog_item_id,unit_price_minor,quantity,status,created_at,updated_at) VALUES('stock.test',?,'shop.test','item.synthetic',500,20,'active',?,?)").bind(campaignId,now,now),
  ]);
  const state=(changes={})=>{const quantity=changes.quantity??2;return{campaignId,actorId,characterId,characterRevision:1,carryRevision:0,account:{id:'account.test',version:1,balanceMinor:10000},stock:{id:'stock.test',version:1,quantity:20,unitPriceMinor:500,catalogItemId:'item.synthetic'},quantity,itemId:'item.'+randomUUID(),itemName:'COMMERCE synthetic purchase',itemBody:JSON.stringify({characterId,catalogItemId:'item.synthetic',quantity,unitWeightGrams:200,slotCost:1,location:'STORED',status:'Gelagert',lifecycleStatus:'ACTIVE'}),clientRequestId:randomUUID(),requestHash:'synthetic-request-hash',receiptId:'receipt.'+randomUUID(),now,...changes};};
  const execute=plan=>db.batch(plan.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
  const snapshot=async()=>({account:await db.prepare("SELECT balance_minor,version FROM commerce_accounts WHERE id='account.test'").first(),stock:await db.prepare("SELECT quantity,version FROM commerce_stock WHERE id='stock.test'").first(),receipts:(await db.prepare('SELECT count(*) n FROM commerce_receipts').first()).n,items:(await db.prepare("SELECT count(*) n FROM records WHERE kind='inventar'").first()).n,carry:await db.prepare("SELECT version FROM records WHERE id=?").bind('carry.'+characterId).first()});
  for(const bad of [{quantity:0},{stock:{...state().stock,unitPriceMinor:0}},{stock:{...state().stock,unitPriceMinor:9000000000000}},{account:{...state().account,balanceMinor:999}}])assert.throws(()=>purchasePlan(state(bad)));
  const pending=state(),plan=purchasePlan(pending);
  const beforeUnauthorized=await snapshot();await execute(purchasePlan(state({actorId:'not-the-owner'})));assert.deepEqual(await snapshot(),beforeUnauthorized,'foreign caller cannot pre-create and poison the character carry identity');
  await db.prepare("CREATE TRIGGER commerce_late_failure BEFORE INSERT ON records WHEN NEW.title='COMMERCE synthetic purchase' BEGIN SELECT RAISE(ABORT,'synthetic failure after debit'); END").run();
  await assert.rejects(execute(plan));
  assert.deepEqual(await snapshot(),{account:{balance_minor:10000,version:1},stock:{quantity:20,version:1},receipts:0,items:0,carry:null});
  await db.prepare('DROP TRIGGER commerce_late_failure').run();
  // Even a silently ignored stock UPDATE must trip the final integrity CHECK.
  await db.prepare('CREATE TRIGGER commerce_ignore_stock BEFORE UPDATE ON commerce_stock BEGIN SELECT RAISE(IGNORE); END').run();
  await assert.rejects(execute(purchasePlan(pending)));
  assert.deepEqual(await snapshot(),{account:{balance_minor:10000,version:1},stock:{quantity:20,version:1},receipts:0,items:0,carry:null});
  await db.prepare('DROP TRIGGER commerce_ignore_stock').run();
  const success=await execute(purchasePlan(pending));assert.equal(success[1].meta.changes,1);
  assert.deepEqual(await snapshot(),{account:{balance_minor:9000,version:2},stock:{quantity:18,version:2},receipts:1,items:1,carry:{version:1}});
  assert.equal((await db.prepare("SELECT count(*) n FROM relationships WHERE source_id=? AND target_id=? AND type='character.owns'").bind(characterId,pending.itemId).first()).n,1);
  assert.equal((await db.prepare("SELECT type FROM entities WHERE id=?").bind(pending.itemId).first()).type,'ITEM');
  const current={carryRevision:1,account:{id:'account.test',version:2,balanceMinor:9000},stock:{...pending.stock,version:2,quantity:18}};
  const beforeRetry=await snapshot();
  const retry=await execute(purchasePlan(state({...current,clientRequestId:pending.clientRequestId})));
  assert.equal(retry[1].meta.changes,0);assert.deepEqual(await snapshot(),beforeRetry);
  const saved=JSON.parse((await db.prepare('SELECT body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?').bind(campaignId,actorId,pending.clientRequestId).first()).body);
  assert.equal(saved.itemId,pending.itemId);assert.equal(saved.totalMinor,1000);
  const results=await Promise.all([execute(purchasePlan(state(current))),execute(purchasePlan(state(current)))]);
  assert.deepEqual(results.map(r=>r[1].meta.changes).sort(),[0,1]);
  assert.deepEqual(await snapshot(),{account:{balance_minor:8000,version:3},stock:{quantity:16,version:3},receipts:2,items:2,carry:{version:2}});
  const beforeForeign=await snapshot();await execute(purchasePlan(state({...current,actorId:'not-the-owner'})));assert.deepEqual(await snapshot(),beforeForeign);

  const identity=()=>({campaignId,actorId,clientRequestId:randomUUID(),requestHash:'management-test',receiptId:'management.'+randomUUID(),now});
  const merchant={...identity(),id:'shop.managed',expectedRevision:0,name:'Managed contact',role:'Test',description:'Public',gmNotes:'PRIVATE MANAGEMENT NOTE',status:'draft',buybackBasisPoints:0};
  const manageSnapshot=async()=>({merchants:(await db.prepare("SELECT id,name,version FROM commerce_merchants ORDER BY id").all()).results,receipts:(await db.prepare('SELECT count(*) n FROM commerce_receipts').first()).n,events:(await db.prepare("SELECT count(*) n FROM world_events WHERE type IN ('commerce.merchant','commerce.stock','commerce.adjustment')").first()).n});
  await db.prepare("CREATE TRIGGER ignore_contact BEFORE INSERT ON commerce_merchants WHEN NEW.id='shop.managed' BEGIN SELECT RAISE(IGNORE); END").run();
  const contactBefore=await manageSnapshot();await assert.rejects(execute(merchantPlan(merchant)));assert.deepEqual(await manageSnapshot(),contactBefore);
  await db.prepare('DROP TRIGGER ignore_contact').run();
  await execute(merchantPlan(merchant));const once=await manageSnapshot();await execute(merchantPlan(merchant));assert.deepEqual(await manageSnapshot(),once,'profile retry creates exactly one profile, receipt and audit event');
  const changes=await Promise.all([execute(merchantPlan({...merchant,...identity(),expectedRevision:1,name:'A'})),execute(merchantPlan({...merchant,...identity(),expectedRevision:1,name:'B'}))]);
  assert.deepEqual(changes.map(r=>r[0].meta.changes).sort(),[0,1]);
  const stock={...identity(),id:'stock.managed',merchantId:merchant.id,catalogItemId:'item.test-stock',expectedRevision:0,unitPriceMinor:1000,quantity:2,status:'active'};
  await execute(stockPlan(stock));await execute(stockPlan({...stock,...identity()}));assert.equal((await db.prepare("SELECT count(*) n FROM commerce_stock WHERE merchant_id='shop.managed'").first()).n,1);
  const adjust={...identity(),characterId,characterRevision:1,ownerId:actorId,accountId:'account.test',accountRevision:3,balanceMinor:8000,deltaMinor:2000,reason:'Synthetic credit'};
  const moneyBefore=await snapshot();await db.prepare("CREATE TRIGGER ignore_credit BEFORE UPDATE ON commerce_accounts BEGIN SELECT RAISE(IGNORE); END").run();
  await assert.rejects(execute(adjustmentPlan(adjust)));assert.deepEqual(await snapshot(),moneyBefore);
  await db.prepare('DROP TRIGGER ignore_credit').run();await execute(adjustmentPlan(adjust));
  assert.deepEqual((await snapshot()).account,{balance_minor:10000,version:4});
  const credited=await snapshot();await execute(adjustmentPlan({...adjust,accountRevision:4,balanceMinor:10000}));assert.deepEqual(await snapshot(),credited,'credit retry never credits twice');
  const creditReceipt=JSON.parse((await db.prepare('SELECT body FROM commerce_receipts WHERE id=?').bind(adjust.receiptId).first()).body);assert.equal(creditReceipt.deltaMinor,2000);assert.equal(creditReceipt.balanceBeforeMinor,undefined);assert.equal(creditReceipt.balanceAfterMinor,undefined);
  assert.throws(()=>adjustmentPlan({...adjust,deltaMinor:-8001}));
  await execute(adjustmentPlan({...adjust,...identity(),ownerId:'foreign-owner',accountRevision:4,balanceMinor:10000}));assert.deepEqual(await snapshot(),credited);
 }finally{await mf.dispose();}
});
