import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
const base='http://127.0.0.1:8898';
const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({email:'command-a@example.invalid',password:'ChroniPlay-Demo-2036!'})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
async function api(path,method='GET',body){const r=await fetch(base+path,{method,headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json();assert.ok(r.ok,path+' '+JSON.stringify(d));return d;}
const character=(await api('/api/records?kind=charaktere')).records.find(c=>c.title==='TEST – Bewusste Finanzübernahme 06.12.');assert.ok(character);
const view=await api('/api/inventory?characterId='+character.id+'&includeArchived=1');
assert.ok(!view.legacyIssues.length,'Do not compound existing malformed fixtures');
const created=await api('/api/inventory','POST',{action:'create',characterId:character.id,expectedCarryRevision:view.carry.revision,name:'TEST – Gezähltes Altwerkzeug',category:'Werkzeug',description:'Nur synthetische Reparaturabnahme',quantity:1,location:'STORED',status:'Gelagert',visibility:'private',tags:['TEST_DATA'],testData:true});
assert.match(created.id,/^item\.[a-f0-9-]+$/);
const quote=v=>"'"+v.replaceAll("'","''")+"'",state=resolve('.local-test/inventory-audit');assert.equal(state,resolve(process.cwd(),'.local-test','inventory-audit'));
const sql=`UPDATE records SET body=json_set(body,'$.quantity','unbekannt','$.weightKg',5.5,'$.oldExtension','PRIVATE_BROWSER_REPAIR_ORIGINAL'),version=version+1 WHERE id=${quote(created.id)} AND owner_id='command-a' AND kind='inventar' AND json_extract(body,'$.testData')=1;`;
// The persistent demo member has its own synthetic ID; derive it from the row
// created through this authenticated API, never read another checkout or data.
const ownSql=sql.replace("owner_id='command-a'",`owner_id=(SELECT owner_id FROM records WHERE id=${quote(character.id)} AND kind='charaktere')`);
const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--persist-to',state,'--config','dist/server/wrangler.json','--command',ownSql],{encoding:'utf8',windowsHide:true});assert.equal(result.status,0,result.stderr);
const after=await api('/api/inventory?characterId='+character.id+'&includeArchived=1');assert.ok(after.legacyIssues.some(i=>i.id===created.id));
console.log(JSON.stringify({purpose:'synthetic-local-legacy-repair',characterId:character.id,itemId:created.id,originalQuantity:'unbekannt',confirmedQuantityToEnter:2}));
