import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

test('additive commerce migration preserves existing inventory and ambiguous finance bytes, and supports an empty-state rollback',async()=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:"export default {fetch(){return new Response('synthetic migration')}}",compatibilityDate:'2026-05-15',d1Databases:{DB:'migration-'+randomUUID()}}));
 try{
  const db=await mf.getD1Database('DB'),journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
  const apply=async entry=>{const sql=readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8').replace(/^\s*--(?!> statement-breakpoint).*$/gm,'');const parts=entry.idx===4?sql.split(/(?=CREATE (?:TABLE|INDEX|TRIGGER)|ALTER TABLE)/).filter(v=>v.trim()&&!/^--/.test(v.trim())):sql.split('--> statement-breakpoint');await db.batch(parts.filter(v=>v.trim()).map(sql=>db.prepare(sql)));};
  for(const entry of journal.entries.filter(e=>e.idx<19))await apply(entry);
  const campaign='chronik-von-kleve',owner='migration-owner',now='2026-11-18';
  await db.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,?,?,'Synthetic owner','active',1,?)").bind(owner,campaign,'migration@example.invalid',now).run();
  const rows=[['migration-character','charaktere','Character','{"name":"Synthetic", "legacyExtension":true}'],['item.migration','inventar','Legacy bag','{"characterId":"migration-character","category":"Sonstiges","quantity":3,"weightKg":2.75,"unmapped":{"basis":"unknown"}}'],['finance.one','wirtschaft','Ambiguous legacy profile','{"balance":125.555,"income":99,"notes":"Never round, merge or infer ownership by first record"}'],['finance.two','wirtschaft','Second legacy profile','{"balance":"500,00","legacyOnly":true}']];
  for(const [id,kind,title,body] of rows)await db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,?,'private',?,?,'LEGACY GM BODY',7,?,?)").bind(id,campaign,owner,kind,title,body,now,now).run();
  const snapshot=async()=>({records:(await db.prepare('SELECT * FROM records ORDER BY id').all()).results,entities:(await db.prepare('SELECT * FROM entities ORDER BY id').all()).results,relationships:(await db.prepare('SELECT * FROM relationships ORDER BY id').all()).results});
  const before=await snapshot(),migration=journal.entries.find(e=>e.idx===19);
  await apply(migration);await apply(migration);assert.deepEqual(await snapshot(),before);
  assert.equal((await db.prepare('SELECT count(*) n FROM commerce_accounts').first()).n,0,'no balance inferred from either ambiguous legacy record');
  assert.equal((await db.prepare('SELECT count(*) n FROM commerce_receipts').first()).n,0);
  assert.deepEqual((await db.prepare('PRAGMA foreign_key_check').all()).results,[]);
  // Only this disposable in-memory database is rolled back. Once commerce has
  // real writes, removing its tables would destroy receipts and is forbidden.
  await db.batch(['commerce_receipts','commerce_stock','commerce_merchants','commerce_accounts'].map(table=>db.prepare('DROP TABLE '+table)));
  assert.deepEqual(await snapshot(),before);
  await apply(migration);assert.deepEqual(await snapshot(),before);
 }finally{await mf.dispose();}
});
