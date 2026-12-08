// Synthetic local acceptance data only, through the normal authenticated APIs.
// No direct database writes, imported balances, remote hosts or real accounts.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {catalogDraftInventory,parseItemCatalog} from '../domain/item-catalog.ts';
const base=process.argv[2]??'http://127.0.0.1:8898';
assert.equal(new URL(base).hostname,'127.0.0.1');assert.ok([8898,8899].includes(Number(new URL(base).port)),'Dedicated local inventory preview port required');
async function login(key){const response=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({email:'command-'+key+'@example.invalid',password:'ChroniPlay-Demo-2036!'})});assert.equal(response.status,200,'Synthetic login '+key);const cookie=response.headers.get('set-cookie')?.split(';')[0];assert.ok(cookie);return async(path,method='GET',body)=>{const response=await fetch(base+path,{method,headers:{Cookie:cookie,Origin:base,...(body instanceof FormData?{}:body?{'Content-Type':'application/json'}:{})},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});const result=await response.json();assert.ok(response.ok,path+' '+response.status+' '+result.error);return result;};}
const a=await login('a'),b=await login('b'),gm=await login('gm');
let bChars=(await b('/api/commerce')).characters;
let bChar=bChars.find(c=>c.name==='TEST – Nachtläufer B');
if(!bChar){const result=await b('/api/records','POST',{kind:'charaktere',title:'TEST – Nachtläufer B',visibility:'group',body:{player:'Demo Spieler B',clan:'Brujah',disciplines:[{name:'Potenz',value:1}],generation:10,attributes:{Körperkraft:2,Geschick:3,Widerstandsfähigkeit:2,Charisma:2,Manipulation:2,Erscheinungsbild:2,Wahrnehmung:3,Intelligenz:3,Geistesschärfe:2},humanity:7,willpower:5,blood:8,bloodMax:13,testData:true}});bChar={id:result.id,name:'TEST – Nachtläufer B'};}
const aChar=(await a('/api/commerce')).characters.find(c=>c.name==='TEST – Nachtläufer A');assert.ok(aChar);
if(!(await b('/api/commerce?characterId='+bChar.id)).wallet)await gm('/api/commerce/manage','POST',{action:'adjustment',characterId:bChar.id,deltaMinor:5000,reason:'SYNTHETISCH – Guthaben für die isolierte Zwei-Spieler-Abnahme.',clientRequestId:randomUUID()});
const inventory=()=>a('/api/inventory?includeArchived=1&characterId='+aChar.id);
async function create(data){const view=await inventory();return a('/api/inventory','POST',{characterId:aChar.id,action:'create',category:'Sonstiges',description:'SYNTHETISCH – lokale Abnahme, keine echten Besitztümer.',quantity:1,status:'Gelagert',location:'STORED',visibility:'private',tags:['TEST_DATA'],testData:true,slotCost:1,unitWeightGrams:100,...data,expectedCarryRevision:view.carry.revision});}
let view=await inventory(),bag=view.items.find(i=>i.name==='TEST – Handelstasche');
if(!bag){
 const image=new FormData();image.set('characterId',aChar.id);image.set('visibility','private');image.set('file',new Blob([readFileSync('public/inventory-art/stadtrucksack.webp')],{type:'image/webp'}),'SYNTHETISCH – Taschenbild.webp');
 const photo=await a('/api/inventory/media','POST',image),root=await create({name:'TEST – Handelstasche',unitWeightGrams:800,container:{maxContentWeightGrams:5000},imageFileId:photo.id});
 const pouch=await create({name:'TEST – Tausch-Etui',unitWeightGrams:120,container:{maxContentWeightGrams:1000},parentContainerId:root.id,status:'Mitgeführt',location:'BACKPACK'});
 await create({name:'TEST – Zwei Notizhefte',category:'Dokument',quantity:2,unitWeightGrams:100,parentContainerId:pouch.id,status:'Mitgeführt',location:'BACKPACK'});
 bag=(await inventory()).items.find(i=>i.id===root.id);
}
view=await inventory();
if(!view.items.some(i=>i.name==='TEST – Verbrauchsproviant')){
 const catalog=parseItemCatalog(readdirSync('data/item-catalog/catalog').filter(f=>f.endsWith('.json')).flatMap(f=>JSON.parse(readFileSync('data/item-catalog/catalog/'+f,'utf8'))));
 const food=catalog.find(i=>i.id==='item.energieriegel');assert.ok(food);
 await create({...catalogDraftInventory(food,aChar.id,'private'),name:'TEST – Verbrauchsproviant',quantity:3,testData:true,tags:[...food.tags,'TEST_DATA']});
}
console.log(JSON.stringify({purpose:'synthetic-local-two-player-inventory-qa',characterA:aChar.id,characterB:bChar.id,bagId:bag.id,buyerInitialCredit:5000}));
