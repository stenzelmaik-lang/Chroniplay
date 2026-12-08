import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8T8AAAAASUVORK5CYII=','base64');
export async function seedInventoryDemo(base,cookie,characterId,gmCookie){
 assert.equal(new URL(base).hostname,'127.0.0.1');
 const call=async(path,method='GET',body)=>{const r=await fetch(base+path,{method,headers:{Cookie:cookie,Origin:base,...(body instanceof FormData?{}:body?{'Content-Type':'application/json'}:{})},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});const result=await r.json();if(!r.ok)throw new Error(`Isolated inventory fixture failed: ${path} ${r.status} ${result.error}`);return result;};
 // Gepäck: einen Trekkingrucksack stellt die Spielleitung ins Lager, die Figur nimmt ihn mit (Spieler legen Taschen nicht selbst an).
 if(gmCookie){
  const gm=await fetch(base+'/api/inventory?view=sl&characterId='+characterId,{headers:{Cookie:gmCookie,Origin:base}}).then(r=>r.json());
  const pack={characterId,name:'Trekkingrucksack 45 l',category:'Sonstiges',catalogItemId:'item.rucksack-trekking',description:'Robuster Rucksack mit Hüftgurt.',quantity:1,status:'Gelagert',location:'STORED',visibility:'sl',tags:['TEST_DATA'],testData:true,slotCost:2,unitWeightGrams:1600};
  const given=await fetch(base+'/api/inventory',{method:'POST',headers:{Cookie:gmCookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({...pack,action:'create',expectedCarryRevision:gm.carry.revision})});
  if(!given.ok)throw new Error('Isolated inventory fixture failed: GM backpack '+given.status+' '+await given.text());
  const id=(await given.json()).id,mine=await call('/api/inventory?characterId='+characterId),item=mine.items.find(i=>i.id===id);
  await call('/api/inventory','PATCH',{...pack,action:'update',id,expectedRevision:item.revision,expectedCarryRevision:mine.carry.revision,status:'Mitgeführt',location:'BACKPACK'});
 }
 const current=await call('/api/inventory?characterId='+characterId);
 await call('/api/inventory/profile','PATCH',{characterId,profile:'BACKPACK_MEDIUM',expectedRevision:current.carry.revision});
 const entries=[
  {name:'Mantel',category:'Kleidung',location:'BODY',bodySlot:'OUTERWEAR',slotCost:2,visibility:'sl',description:'Synthetische Kleidung für die lokale Ausrüstungsabnahme.'},
  {name:'Stiefel',category:'Kleidung',location:'BODY',bodySlot:'FEET',visibility:'group'},
  {name:'Dunkle Kleidung',category:'Kleidung',location:'BODY',bodySlot:'TORSO',visibility:'sl'},
  {name:'Handschuhe',category:'Kleidung',location:'BODY',bodySlot:'GLOVES',visibility:'sl'},
  {name:'Taschenlampe',category:'Werkzeug',visibility:'group'},
  {name:'Telefon',category:'Elektronik',visibility:'sl'},
  {name:'Notizbuch',category:'Dokument',visibility:'private'},
  {name:'Schlüssel',category:'Schlüssel',visibility:'private'},
  {name:'Verbandmaterial',category:'Medizin',location:'STORED',quantity:3,visibility:'private'},
  {name:'Reservejacke',category:'Kleidung',location:'STORED',visibility:'sl'},
  {name:'Übungsprofil',category:'Waffe',location:'STORED',visibility:'sl',weaponProfile:{damage:'',range:'',rate:'',capacity:'',concealability:'T',concealmentClass:'T',note:'Synthetischer Gegenstand ohne festgelegte Kampfwerte.'}},
 ];
 for(const e of entries){const view=await call('/api/inventory?characterId='+characterId);const location=e.location||'BACKPACK';await call('/api/inventory','POST',{characterId,action:'create',name:e.name,category:e.category,description:e.description||'TEST_DATA – ausschließlich lokale Funktionsprüfung.',quantity:1,status:location==='BODY'?'Ausgerüstet':location==='STORED'?'Gelagert':'Mitgeführt',tags:['TEST_DATA'],testData:true,slotCost:1,unitWeightGrams:100,visibility:'private',...e,location,expectedCarryRevision:view.carry.revision});}
 // Synthetic bags use normal authenticated uploads and inventory writes.
 const photo=new FormData();photo.set('file',new Blob([readFileSync(new URL('../../public/inventory-art/stadtrucksack.webp',import.meta.url))],{type:'image/webp'}),'Stadtrucksack.webp');photo.set('visibility','private');photo.set('characterId',characterId);
 const media=await call('/api/inventory/media','POST',photo);
 async function create(e){const view=await call('/api/inventory?characterId='+characterId);return call('/api/inventory','POST',{characterId,action:'create',category:'Sonstiges',description:'Synthetische Ausrüstung für die lokale Taschenabnahme.',quantity:1,status:'Mitgeführt',location:'BACKPACK',tags:['TEST_DATA'],testData:true,slotCost:1,visibility:'private',...e,expectedCarryRevision:view.carry.revision});}
 const bag=await create({name:'Gewachster Stadtrucksack',description:'Schwarzes Canvas, dunkelrotes Leder und Messingverschlüsse. Synthetischer Testbestand; das Bild ist eine einzelne Gestaltungsreferenz.',unitWeightGrams:900,container:{maxContentWeightGrams:8000},imageFileId:media.id});
 const pouch=await create({name:'Kleine Dokumententasche',unitWeightGrams:120,container:{maxContentWeightGrams:1000},parentContainerId:bag.id});
 const view=await call('/api/inventory?characterId='+characterId),book=view.items.find(i=>i.name==='Notizbuch');
 await call('/api/inventory','PATCH',{...book,action:'update',id:book.id,expectedRevision:book.revision,expectedCarryRevision:view.carry.revision,unitWeightGrams:180,parentContainerId:pouch.id,...Object.fromEntries(['revision','createdAt','updatedAt','canEdit','lifecycleStatus','acquisition','catalogAssetPath','canConsume','consumed','reserved','sold'].map(k=>[k,undefined]))});
 // A small valid PNG remains available for a real file-picker upload; no media
 // are made public or injected directly into the item persistence layer.
 return {png,characterId};
}
