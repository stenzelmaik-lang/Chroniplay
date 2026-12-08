import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {catalogDraftInventory,parseItemCatalog} from '../domain/item-catalog.ts';
const base='http://127.0.0.1:8899';
async function login(key){const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({email:'command-'+key+'@example.invalid',password:'ChroniPlay-Demo-2036!'})});assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];return async(path,method='GET',body)=>{const response=await fetch(base+path,{method,headers:{Cookie:cookie,Origin:base,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const data=await response.json();assert.ok(response.ok,path+' '+response.status+' '+JSON.stringify(data));return data;};}
const b=await login('b'),gm=await login('gm');
const char=(await b('/api/records?kind=charaktere')).records.find(c=>c.title==='SYNTHETISCH – Regiecharakter B');assert.ok(char);
await b('/api/character-selection','PATCH',{characterId:char.id});
const catalog=parseItemCatalog(readdirSync('data/item-catalog/catalog').filter(f=>f.endsWith('.json')).flatMap(f=>JSON.parse(readFileSync('data/item-catalog/catalog/'+f,'utf8'))));
const template=catalog.find(i=>i.category==='Werkzeug'&&i.actions.some(a=>a.kind==='check-draft'&&a.attribute==='Wahrnehmung'&&a.ability==='Aufmerksamkeit'));assert.ok(template);
async function create(name,visibility){const view=await b('/api/inventory?characterId='+char.id);if(view.items.some(i=>i.name===name))return;await b('/api/inventory','POST',{...catalogDraftInventory(template,char.id,visibility),action:'create',name,testData:true,tags:[...template.tags,'TEST_DATA'],expectedCarryRevision:view.carry.revision});}
await create('TEST – Beobachtungswerkzeug','sl');await create('PRIVATE_ACTION_SENTINEL','private');
const inspect=await gm('/api/inventory?view=sl&characterId='+char.id);assert.ok(inspect.items.some(i=>i.name==='TEST – Beobachtungswerkzeug'));assert.ok(!JSON.stringify(inspect).includes('PRIVATE_ACTION_SENTINEL'));
const room=(await gm('/api/live-table?view=active')).room;
console.log(JSON.stringify({purpose:'synthetic-local-item-actions',characterId:char.id,catalogId:template.id,sessionId:room.sessionId,runId:room.runId,expectedAttribute:'perception',expectedAbility:'alertness',privateInventoryExcluded:true}));
