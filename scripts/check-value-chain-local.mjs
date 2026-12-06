import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {valueChainIntegration} from '../tests/inventory-value-chain-integration.mjs';
const base='http://127.0.0.1:8898',cookies={};
for(const who of ['a','b','gm']){const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({email:'command-'+who+'@example.invalid',password:'ChroniPlay-Demo-2036!'})});assert.equal(r.status,200);cookies[who]=r.headers.get('set-cookie').split(';')[0];}
async function req(path,who,method='GET',body){const r=await fetch(base+path,{method,headers:{Origin:base,'Content-Type':'application/json',...(who?{Cookie:cookies[who]}:{})},body:body?JSON.stringify(body):undefined});return {s:r.status,d:await r.json()};}
const characterBody=(await req('/api/records?kind=charaktere','a')).d.records.find(r=>r.title==='TEST – Nachtläufer A').body;
const state=resolve('.local-test/inventory-audit'),sqlQuote=v=>"'"+v.replaceAll("'","''")+"'";
function localSql(sql){const r=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--persist-to',state,'--config','dist/server/wrangler.json','--command',sql],{encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stderr);}
const inventory=(who,id,archived=false)=>req('/api/inventory?characterId='+id+(archived?'&includeArchived=1':''),who);
const invPayload=(characterId,overrides={})=>({characterId,name:'SYNTHETIC Value chain item',category:'Werkzeug',description:'Synthetic',unitWeightGrams:100,quantity:1,status:'Mitgeführt',visibility:'private',tags:['TEST_DATA'],testData:true,...overrides});
const inventoryCreate=async(who,payload)=>req('/api/inventory',who,'POST',{...payload,action:'create',expectedCarryRevision:(await inventory(who,payload.characterId)).d.carry.revision});
let count=0;const check=(value,label)=>{assert.ok(value,label);count++;console.log('PASS '+label);};
await valueChainIntegration({req,check,inventory,inventoryCreate,invPayload,characterBody,localSql,sqlQuote,memberIds:{a:'command-a',b:'command-b'}});
console.log(count+' focused synthetic value-chain checks passed; preserved demo data were not reset.');
