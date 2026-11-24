import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,readdirSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,relative,isAbsolute} from 'node:path';

test('all inventory migrations preserve legacy bytes; a closed synthetic database backup restores legacy and new receipts',()=>{
 const folder=mkdtempSync(join(tmpdir(),'cvk-inventory-restore-')),file=join(folder,'synthetic.sqlite'),backup=join(folder,'backup.sqlite'),restored=join(folder,'restored.sqlite');
 let db=new DatabaseSync(file);
 try{
  db.exec('PRAGMA foreign_keys=ON');
  const root=new URL('../drizzle/',import.meta.url),files=readdirSync(root).filter(n=>n.endsWith('.sql')).sort();
  for(const name of files.filter(n=>Number(n.slice(0,4))<19))db.exec(readFileSync(new URL(name,root),'utf8'));
  db.exec("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES('upgrade-owner','chronik-von-kleve','upgrade@example.invalid','Synthetic','active',1,'now')");
  for(const [id,kind,body] of [['upgrade-character','charaktere','{ "legacy": true }'],['item.upgrade','inventar','{ "characterId":"upgrade-character", "weightKg":2.75, "unknown":{"keep":true} }'],['upgrade-finance','wirtschaft','{ "balance":125.555, "currency":"unknown", "notes":"never round" }']])db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,'chronik-von-kleve','upgrade-owner',?,'private',?,?,'SYNTHETIC_PRIVATE_NOTE',7,'now','now')").run(id,kind,id,body);
  const snapshot=()=>({records:db.prepare('SELECT * FROM records ORDER BY id').all(),entities:db.prepare('SELECT * FROM entities ORDER BY id').all(),relationships:db.prepare('SELECT * FROM relationships ORDER BY id').all()});
  const legacy=snapshot();
  const additions=files.filter(n=>Number(n.slice(0,4))>=19);
  for(let pass=0;pass<2;pass++)for(const name of additions){db.exec(readFileSync(new URL(name,root),'utf8'));assert.deepEqual(snapshot(),legacy,name+' leaves legacy bytes untouched');}
  assert.equal(db.prepare('SELECT count(*) n FROM commerce_accounts').get().n,0);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  db.exec("INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,integrity,created_at) VALUES('upgrade-receipt','chronik-von-kleve','upgrade-owner','synthetic-request','hash','operation','adjustment','{\"characterId\":\"upgrade-character\",\"deltaMinor\":100}',1,'now')");
  const receipt=db.prepare('SELECT * FROM commerce_receipts').all();
  db.close();db=null;copyFileSync(file,backup);copyFileSync(backup,restored);
  db=new DatabaseSync(restored);db.exec('PRAGMA foreign_keys=ON');
  assert.deepEqual(snapshot(),legacy);assert.deepEqual(db.prepare('SELECT * FROM commerce_receipts').all(),receipt);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  // Empty-state schema rollback is checked separately: populated ledgers must
  // be restored from their complete backup, never discarded to roll code back.
  db.exec('BEGIN');db.exec('DROP TABLE inventory_media_grants; DROP TABLE commerce_trade_items; DROP TABLE commerce_trades; DROP TABLE inventory_operations; DROP TABLE commerce_purchase_cancellations; DROP TABLE commerce_receipts; DROP TABLE commerce_stock; DROP TABLE commerce_merchants; DROP TABLE commerce_accounts;');
  assert.deepEqual(snapshot(),legacy);db.exec('ROLLBACK');assert.deepEqual(db.prepare('SELECT * FROM commerce_receipts').all(),receipt);
 }finally{
  if(db)db.close();const rel=relative(resolve(tmpdir()),resolve(folder));assert.ok(rel&&!isAbsolute(rel)&&!rel.startsWith('..'));rmSync(folder,{recursive:true,force:true});
 }
});
