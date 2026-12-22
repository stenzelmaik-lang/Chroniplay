// Waffen ausspielen gegen eine laufende isolierte --zustandswerte-Instanz (gestarteter Abend).
// SL, Spieler A, Spieler B und ohne Anmeldung: Karte lesen, angreifen, Munition, Schaden genau einmal, Absorption nur SL.
// Run: CVK_TEST_URL=http://127.0.0.1:8852 node --experimental-strip-types tests/weapon-combat-integration.mjs
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const base=process.env.CVK_TEST_URL||'http://127.0.0.1:8852';
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/,'Only local isolated instances are allowed.');
async function login(id){const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:id+'@example.invalid',password:'ChroniPlay-Demo-2036!'})});assert.equal(r.status,200,'login '+id);return r.headers.get('set-cookie').split(';')[0];}
const client=cookie=>{
 const call=async(path,method='GET',body)=>{const r=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json',Origin:base}:{})},body:body?JSON.stringify(body):undefined}),text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}return {s:r.status,d:data,text};};
 return {get:p=>call(p),post:(p,b)=>call(p,'POST',b),patch:(p,b)=>call(p,'PATCH',b)};
};
const gm=client(await login('command-gm')),a=client(await login('command-a')),b=client(await login('command-b')),nobody=client('');
const active=(await gm.get('/api/live-table?view=active')).d,sessionId=active.room?.sessionId,runId=active.room?.runId;
assert.ok(sessionId&&active.room.started,'Start the synthetic evening first.');
const stage=c=>c.get('/api/live-stage?sessionId='+encodeURIComponent(sessionId)),route='/api/live-stage/combat';
const own=(await stage(a)).d.vitals.characters.find(c=>c.own),foe=(await stage(b)).d.vitals.characters.find(c=>c.own);assert.ok(own&&foe);
const run=(c,body)=>c.post(route,{sessionId,runId,...body}),view=(c,objectId)=>c.get(route+'?sessionId='+encodeURIComponent(sessionId)+'&objectId='+encodeURIComponent(objectId));
const events=async c=>(await stage(c)).d.dice.events;
const inventory=async()=>(await a.get('/api/inventory?characterId='+encodeURIComponent(own.id))).d;
async function give(name,category,catalogItemId,quantity=1){
 const r=await a.post('/api/inventory',{action:'create',expectedCarryRevision:(await inventory()).carry.revision,characterId:own.id,name,category,catalogItemId,description:'SYNTHETISCH – Waffentest',unitWeightGrams:500,quantity,status:'Mitgeführt',location:'BACKPACK',visibility:'private',tags:['TEST_DATA'],testData:true});
 assert.equal(r.s,201,name+': '+r.text);return r.d.id;
}
const chosen=await a.patch('/api/character-selection',{characterId:own.id});assert.equal(chosen.s,200,chosen.text);
// Reste eines früheren Laufs wegräumen, damit das Trageprofil Platz hat.
for(;;){const v=await inventory(),old=v.items.find(i=>i.description.startsWith('SYNTHETISCH')&&i.location!=='STORED');if(!old)break;
 const r=await a.patch('/api/inventory',{id:old.id,action:'archive',expectedRevision:old.revision,expectedCarryRevision:v.carry.revision,characterId:own.id,name:old.name,category:old.category,catalogItemId:old.catalogItemId,description:old.description,unitWeightGrams:500,quantity:old.quantity,status:'Gelagert',location:'STORED',visibility:'private',tags:['TEST_DATA'],testData:true});assert.equal(r.s,200,r.text);}
const gun=await give('Dienstpistole','Waffe','item.pistole-dienst-9mm'),ammo=await give('Ersatzmagazin','Waffe','item.ersatzmagazin');
const shot=(extra={},choice={})=>({action:'attack',eventId:randomUUID(),itemId:gun,accessoryIds:[],choice:{mode:'single',range:'normal',aim:0,cover:'none',zone:'body',dark:false,dice:0,difficulty:0,...choice},...extra});

// Erst als Karte auf den Tisch, dann benutzen.
assert.equal((await run(a,shot())).s,409,'A weapon in the bag cannot attack');
const shown=await a.post('/api/live-stage/item',{sessionId,itemId:gun,use:false});assert.equal(shown.s,200,shown.text);
const card=shown.d.objects.find(o=>o.item?.itemId===gun);assert.ok(card);
const mine=(await view(a,card.id)).d,other=(await view(b,card.id)).d,master=(await view(gm,card.id)).d;
assert.ok(mine.own.traits&&mine.weapon.capacity>0&&mine.own.loaded===mine.weapon.capacity,'Owner sees traits and a loaded weapon');
assert.equal(other.own,null);assert.equal(master.own,null);assert.deepEqual(other.weapon,mine.weapon,'Everyone sees the same weapon values');
assert.ok([401,403].includes((await view(nobody,card.id)).s));assert.ok([401,403].includes((await run(nobody,shot())).s));
console.log('PASS card: same values for everyone, sheet values and ammunition only for the owner, nothing without login');

// Angriff: der Server rechnet; fremde Hände und erfundene Felder werden abgewiesen.
assert.equal((await run(b,shot())).s,404);assert.equal((await run(gm,shot())).s,403);
assert.equal((await run(a,{...shot(),pool:30})).s,400,'The browser cannot send its own pool');
const first=shot(),fired=await run(a,first);assert.equal(fired.s,200,fired.text);
const again=await run(a,first);assert.equal(again.s,200);assert.equal((await view(a,card.id)).d.own.loaded,mine.weapon.capacity-1,'A repeated click fires once');
const roll=(await events(b)).find(e=>e.id===first.eventId);assert.ok(roll,'B sees the roll');
const t=mine.own.traits,expected=t.attribute+t.ability+mine.weapon.accuracy;
if(!t.wounds&&t.strength>=mine.weapon.minStrength&&!t.armorPenalty)assert.equal(roll.result.dice.length,Math.min(30,Math.max(1,expected)),'Pool = Attribut + Fähigkeit + Schussbonus');
console.log('PASS attack: server-side pool, one shot per click, visible for the round');

// Treffer suchen, dann Schaden genau einmal.
const outcome=e=>e.result.outcome,net=e=>e.result.netSuccesses;
async function hit(){for(let i=0;i<40;i++){
 const at=shot({}, {dice:10,difficulty:-4,range:'close'}),r=await run(a,at);
 if(r.s===429){await new Promise(done=>setTimeout(done,2000));continue;}
 if(r.s===409){const l=await run(a,{action:'reload',itemId:gun,ammoItemId:ammo});assert.equal(l.s,200,r.text+l.text);continue;}
 assert.equal(r.s,200,r.text);const e=(await events(a)).find(x=>x.id===at.eventId);if(outcome(e)==='success')return e;}
 assert.fail('no hit in 40 shots');}
async function wound(){for(let i=0;i<12;i++){const h=await hit(),id=randomUUID(),r=await run(a,{action:'damage',eventId:id,attackId:h.id});assert.equal(r.s,200,r.text);
 assert.equal((await run(a,{action:'damage',eventId:randomUUID(),attackId:h.id})).s,409,'Damage only once per hit');
 const e=(await events(a)).find(x=>x.id===id);assert.notEqual(outcome(e),'botch');if(net(e)>0)return e;}assert.fail('no damage');}
assert.equal((await run(a,{action:'damage',eventId:randomUUID(),attackId:randomUUID()})).s,404);
const wounded=await wound();
assert.equal((await run(b,{action:'damage',eventId:randomUUID(),attackId:wounded.combatRef.attackId})).s,403,'Only the attacker rolls damage');
console.log('PASS damage: only after a hit, only by the attacker, exactly once');

// Absorption: nur Spielleitung, verdeckt bleibt verdeckt, Eintrag genau einmal.
const soak=(open,target)=>({action:'soak',eventId:randomUUID(),damageId:wounded.id,open,target});
assert.equal((await run(a,soak(true,{kind:'character',characterId:foe.id}))).s,403);
const hidden=await run(gm,soak(false,{kind:'manual',name:'GEHEIMER GEGNER',victim:'mortal',stamina:3,fortitude:0,armor:2}));assert.equal(hidden.s,200,hidden.text);
assert.ok(!JSON.stringify(await events(a)).includes('GEHEIMER GEGNER')&&!(await stage(a)).text.includes('GEHEIMER GEGNER'),'A hidden target never reaches players');
assert.ok(JSON.stringify(await events(gm)).includes('GEHEIMER GEGNER'));
assert.equal((await run(gm,soak(true,{kind:'character',characterId:foe.id}))).s,409,'One resolution per damage roll');
const track=async()=>(await stage(gm)).d.vitals.characters.find(c=>c.id===foe.id).vitals.health.track.length;
let applied=false;
for(let i=0;i<8&&!applied;i++){const w=await wound(),before=await track(),r=await run(gm,{action:'soak',eventId:randomUUID(),damageId:w.id,open:true,target:{kind:'character',characterId:foe.id}});assert.equal(r.s,200,r.text);
 const result=(await events(gm)).find(e=>e.id===w.id).combatRef.resolution;if(!result.levels){assert.equal((await run(gm,{action:'apply',damageId:w.id})).s,409);continue;}
 assert.equal((await run(a,{action:'apply',damageId:w.id})).s,403);const put=await run(gm,{action:'apply',damageId:w.id});assert.equal(put.s,200,put.text);
 assert.equal((await run(gm,{action:'apply',damageId:w.id})).s,409,'Applied once');assert.equal(await track(),Math.min(7,before+result.levels));applied=true;}
assert.ok(applied,'One hit got through');
await gm.post('/api/live-vitals',{sessionId,runId,characterId:foe.id,command:{op:'reset',target:'health'}});
console.log('PASS soak: SL only, hidden target stays hidden, health track written exactly once');

// Bewaffnete Gegner: nur die SL führt sie; die Runde sieht offene Würfe ohne Werte, verdeckte gar nicht.
const figures=async()=>(await gm.get('/api/live-figures?sessionId='+encodeURIComponent(sessionId))).d.figures,spawn=async(typeId,c=gm)=>c.post('/api/live-figures',{action:'spawn',sessionId,requestId:randomUUID(),typeId,tierId:'standard',count:1});
const known=new Set((await figures()).map(f=>f.id));
for(const type of ['hunter_tactical','spirit_restless','animal_rat']){const r=await spawn(type);assert.equal(r.s,200,r.text);}
const added=(await figures()).filter(f=>!known.has(f.id)),cop=added.find(f=>f.typeId==='hunter_tactical'),ghost=added.find(f=>f.typeId==='spirit_restless'),rat=added.find(f=>f.typeId==='animal_rat'),fresh=async()=>(await figures()).find(f=>f.id===cop.id);
const fire=(extra={},choice={})=>({action:'figureAttack',eventId:randomUUID(),figureId:cop.id,weaponId:'item.sturmgewehr-modern',accessoryIds:[],open:false,choice:{mode:'single',range:'normal',aim:0,cover:'none',zone:'body',dark:false,dice:0,difficulty:0,...choice},...extra});
const arm=(figureId,weaponId,ammoId=null)=>({action:'figureArm',figureId,weaponId,ammoId});
assert.equal((await gm.get(route+'?view=arsenal')).d.weapons.length>50,true);assert.equal((await a.get(route+'?view=arsenal')).s,403);assert.ok([401,403].includes((await nobody.get(route+'?view=arsenal')).s));
for(const body of [fire(),arm(cop.id,null),{action:'soak',eventId:randomUUID(),damageId:randomUUID(),open:false,target:{kind:'figure',figureId:cop.id}}]){assert.equal((await run(a,body)).s,403,'Players never run a figure');assert.ok([401,403].includes((await run(nobody,body)).s));}
assert.equal((await run(gm,fire({figureId:randomUUID()}))).s,404);assert.equal((await run(gm,fire({weaponId:'item.mp-gross'}))).s,409);
assert.equal((await run(gm,arm(rat.id,'item.mp-gross'))).s,409,'Animals carry no weapons');assert.equal((await run(gm,arm(cop.id,'item.gibt-es-nicht'))).s,404);assert.equal((await run(gm,arm(cop.id,'item.sturmgewehr-modern','item.munition-schrot-schachtel'))).s,409);
const covert=fire();assert.equal((await run(gm,covert)).s,200);assert.equal((await run(gm,covert)).s,200);
assert.equal((await fresh()).arms.rounds,29,'One shot per click');
const covertRoll=(await events(gm)).find(e=>e.id===covert.eventId);assert.equal(covertRoll.roll.pool,5,'3 Geschick + 3 Schusswaffen + 1 Schuss − 2 Rüstung');
assert.ok(!(await stage(a)).text.includes(covert.eventId),'A covert roll never reaches players');
const overt=fire({open:true},{mode:'burst'});assert.equal((await run(gm,overt)).s,200);assert.equal((await fresh()).arms.rounds,26);
const seen=(await events(a)).find(e=>e.id===overt.eventId);assert.ok(seen);assert.deepEqual([seen.combatRef.parts,seen.combatRef.difficultyParts],[[],[]]);
for(const c of [a,b]){const texts=[(await stage(c)).text,(await c.get('/api/live-table?sessionId='+encodeURIComponent(sessionId))).text];for(const text of texts)assert.ok(!text.includes(cop.id)&&!text.includes(cop.label),'Neither id nor name of the figure reaches players');}
// Zwei Klicks gleichzeitig: jeder gültige Schuss zählt genau einmal.
const before=(await fresh()).arms.rounds,pair=await Promise.all([run(gm,fire()),run(gm,fire())]);assert.equal((await fresh()).arms.rounds,before-pair.filter(r=>r.s===200).length);
assert.equal((await run(gm,arm(cop.id,'item.sturmgewehr-modern'))).s,200);assert.equal((await fresh()).arms.rounds,30,'Reloaded');
console.log('PASS figures attack: SL only, magazine exact, covert stays covert, open rolls carry no values');

// Schaden der Figur gegen eine Spielerfigur, danach Treffer der Spieler gegen die Figur.
const slow=async body=>{for(;;){const r=await run(gm,body);if(r.s!==429)return r;await new Promise(done=>setTimeout(done,2000));}};
let shotHit=null;for(let i=0;i<25&&!shotHit;i++){const body=fire({},{dice:10,difficulty:-4,range:'close'}),r=await slow(body);assert.equal(r.s,200,r.text);const e=(await events(gm)).find(x=>x.id===body.eventId);if(outcome(e)==='success')shotHit=e;}
assert.ok(shotHit);const dmg={action:'damage',eventId:randomUUID(),attackId:shotHit.id};assert.equal((await run(a,dmg)).s,403);assert.equal((await slow(dmg)).s,200);assert.equal((await slow({...dmg,eventId:randomUUID()})).s,409);
const dealt=(await events(gm)).find(e=>e.id===dmg.eventId);assert.equal(dealt.roll.pool,7+net(shotHit)-1);assert.ok(!(await stage(a)).text.includes(dmg.eventId),'Damage of a covert attack stays covert');
let landed=false;for(let i=0;i<8&&!landed;i++){const w=await wound(),was=(await fresh()).hurt;
 if(!i)assert.equal((await slow({action:'soak',eventId:randomUUID(),damageId:w.id,open:false,target:{kind:'figure',figureId:ghost.id}})).s,409,'A ghost cannot be shot');
 const r=await slow({action:'soak',eventId:randomUUID(),damageId:w.id,open:true,target:{kind:'figure',figureId:cop.id}});assert.equal(r.s,200,r.text);
 const result=(await events(gm)).find(e=>e.id===w.id).combatRef.resolution;assert.equal(result.figureId,cop.id);
 const shownText=(await stage(a)).text;assert.ok(!shownText.includes(cop.id)&&!shownText.includes(cop.label));assert.equal((await events(a)).find(e=>e.id===w.id).combatRef.resolution.name,'Gegner');
 if(!result.levels)continue;assert.equal((await run(a,{action:'apply',damageId:w.id})).s,403);
 const twice=await Promise.all([run(gm,{action:'apply',damageId:w.id}),run(gm,{action:'apply',damageId:w.id})]);assert.deepEqual(twice.map(x=>x.s).sort(),[200,409],'Applied exactly once');
 assert.equal((await fresh()).hurt,Math.min(7,was+result.levels));landed=true;}
assert.ok(landed);
await gm.post('/api/live-figures',{action:'update',sessionId,id:cop.id,patch:{hurt:7}});assert.equal((await slow(fire())).s,409,'Out of action');
for(const f of added)await gm.post('/api/live-figures',{action:'retire',sessionId,id:f.id});
assert.equal((await slow(fire())).s,404);
console.log('PASS figures damage: once per hit, ghost untouched, health track written exactly once, no name for players');

console.log('PASS weapon combat integration');
