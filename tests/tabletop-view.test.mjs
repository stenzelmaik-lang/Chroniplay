import test from 'node:test';
import assert from 'node:assert/strict';
import {changeStageObjects,emptyStage,constrainRect,stageCommandSchema,noteColors} from '../domain/live-stage.ts';
import {defaultTrayLook,trayCloths,trayMetals} from '../domain/live-tabletop.ts';
import {expectedTable,inPlay,objectSpots,played,storedSpot,rectAt,unarranged,tiltOf,figureSize,thingScale,thingOf,thingPicture,trayTones,trayOf,seatColor,seatColors,guestColor,clothNames,metalNames,metalTones} from '../app/spielbereich/modules/spieltisch/tabletop/tabletop-view.ts';

const gm={id:'gm',name:'SL',gm:true},player={id:'a',name:'A',gm:false};
const near=(a,b,e=1e-9)=>Math.abs(a-b)<=e;
/** Lays down objects exactly as the server does. */
function lay(list,state=emptyStage()){
 return list.reduce((s,{kind='document',media,presentation,visible=true,recipients=null},i)=>changeStageObjects(s,kind==='note'?player:gm,kind==='note'?{action:'add',kind}:{action:'add',kind,visible,recipients},kind==='note'?undefined:{title:'Ding '+(s.objects.length+i),kind,sourceId:'q'+s.objects.length+'-'+i,sourceKind:presentation?'record':'file',media,presentation}),state);
}
const sources={viewer:'a',asset:(id,extra='')=>'/asset?o='+id+extra,plain:t=>t.replace(/<[^>]+>/g,''),opened:()=>false};

test('objects nobody arranged are recognised for every kind, with the places the server really uses',()=>{
 for(const media of ['image','video','pdf','pages','audio',undefined])for(const kind of ['document','npc']){
  const {objects}=lay(Array.from({length:4},()=>({kind,media})));
  if(media==='audio')continue; // the audio player keeps its own device and never lies on the 3D table
  assert.ok(objects.every(unarranged),kind+' '+media);
 }
 const [note]=lay([{kind:'note'}]).objects;assert.equal(unarranged(note),true);
 const [paper]=lay([{}]).objects;
 assert.equal(unarranged({...paper,rect:{...paper.rect,x:paper.rect.x-.01}}),false);assert.equal(unarranged({...paper,rect:{...paper.rect,r:4}}),false);
 // Fitting the field to the picture keeps the middle (stage.tsx, fitAspect), so it does not count as arranging.
 const {x,y,w,h}=paper.rect;assert.equal(unarranged({...paper,rect:{x,y:y+.15,w,h:h-.3}}),true);
 // What a player lays back on the table always comes to the middle (pocketMutation in server/live-stage.ts): it gets a seat of its own as well.
 const laidBack={x:.39,y:.28,w:.22,h:.36};assert.ok([paper,{...paper,media:'image'},{...paper,presentation:'letter'}].every(o=>unarranged({...o,rect:laidBack})));
 assert.equal(unarranged({...paper,presentation:'letter',rect:{x:.72,y:.14,w:.22,h:.28}}),false,'a letter keeps the place the game master gave it');
 // Shown equipment lies in twelve slots across the middle (slot in server/stage-item.ts), where the figures stand in 3D.
 const item={itemId:'item.x',holder:'A',category:'Werkzeug',quantity:1},slot=n=>({x:.2+(n%4)*.19,y:.22+(Math.floor(n/4)%3)*.08,w:.18,h:.44});
 for(let n=0;n<14;n++){const shown={...paper,item,rect:slot(n)};assert.equal(unarranged(shown),true,'slot '+n);assert.equal(thingScale(shown),1);}
 assert.equal(unarranged({...paper,item,rect:{...slot(1),x:.5}}),false);
});

test('a place in 3D and its rectangle are the same thing, for every size and tilt',()=>{
 let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647;
 for(let i=0;i<4000;i++){
  const rect=constrainRect({x:random(),y:random(),w:random()*.7,h:random(),...(random()<.5?{r:random()*80-40}:{})}),back=rectAt(rect,storedSpot(rect));
  for(const k of ['x','y','w','h'])assert.ok(near(back[k],rect[k]),k+' '+JSON.stringify([rect,back]));assert.equal(back.r,rect.r);
  const moved=rectAt(rect,{u:random()*3-1,v:random()*3-1},random()<.3?{w:random(),h:random(),r:random()*200-100}:{});
  assert.equal(stageCommandSchema.safeParse({action:'move',id:'x',rect:moved}).success,true,'always a valid command '+JSON.stringify(moved));
 }
 const spot={u:.37,v:.81},rect={x:.1,y:.1,w:.22,h:.6};
 assert.ok(near(storedSpot(rectAt(rect,spot)).u,.37)&&near(storedSpot(rectAt(rect,spot)).v,.81),'what is put down stays where it was put');
 assert.ok(near(storedSpot(rectAt(rect,spot,{w:.4,h:.3,r:10})).v,.81),'sizing and turning never move it');
});

test('everybody sees shared objects at the same place, whatever else the game master has on the table',()=>{
 const state=lay([{media:'image'},{kind:'npc'},{visible:false},{kind:'npc',visible:false},{kind:'npc'},{recipients:['b']},{},{kind:'npc'},{media:'video'},{kind:'npc'}]);
 const forGm=objectSpots(state.objects),seen=state.objects.filter(o=>o.visibility==='group'&&!o.recipients),forPlayer=objectSpots(seen);
 assert.ok(seen.length>=6);for(const o of seen)assert.deepEqual(forPlayer.get(o.id),forGm.get(o.id));
 for(const moved of state.objects){
  const later=objectSpots(state.objects.map(o=>o===moved?{...o,rect:rectAt(o.rect,{u:.5,v:.5})}:o));assert.ok(near(later.get(moved.id).u,.5));
  for(const o of state.objects)if(o!==moved)assert.deepEqual(later.get(o.id),forGm.get(o.id),'moving one thing never pushes another');
 }
});

test('nothing nobody arranged lies on something else',()=>{
 for(const kind of ['npc','document','note']){
  const {objects}=lay(Array.from({length:8},()=>({kind,media:kind==='document'?'image':undefined}))),spots=[...objectSpots(objects).values()];
  assert.ok(spots.every(p=>p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1));
  spots.forEach((a,i)=>spots.slice(i+1).forEach(b=>assert.ok(Math.hypot(a.u-b.u,a.v-b.v)>.1,kind+' '+JSON.stringify([a,b]))));
 }
 const many=lay(Array.from({length:40},()=>({media:'pdf'}))).objects,spots=objectSpots(many);
 assert.equal(spots.size,40);assert.ok([...spots.values()].every(p=>p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1),'more things than places still stay on the table');
});

test('size and tilt: usual objects have size 1, stored tilt counts, the rest lies a little loosely',()=>{
 const objects=lay([{media:'image'},{media:'video'},{},{presentation:'letter'},{presentation:'vision'},{kind:'npc'},{kind:'npc',media:'image'}]).objects;
 for(const o of objects)assert.ok(near(o.kind==='npc'?figureSize(o):thingScale(o),1),JSON.stringify(o));
 assert.equal(figureSize({...objects[5],rect:{x:0,y:0,w:.2,h:.13}}),.5);assert.equal(thingScale({...objects[2],rect:{x:0,y:0,w:.65,h:.6}}),2);
 for(const o of objects){assert.ok(Math.abs(tiltOf(o))<=5);assert.equal(tiltOf(o),tiltOf({...o}));assert.equal(tiltOf({...o,rect:{...o.rect,r:-12.5}}),-12.5);}
});

test('each kind of object shows its own picture or is written, and only through the authorised route',()=>{
 const base={id:'o 1',title:'Titel',kind:'document',visibility:'group',recipients:null,sourceId:'s',sourceKind:'file',rect:{x:.1,y:.1,w:.22,h:.6}},spot={u:.2,v:.3};
 const effect={open:'fade',close:'fade',speed:'normal',afterClose:'closed',sound:false},thing=(o,extra)=>thingOf({...base,...o},spot,base.rect,{...sources,...extra});
 assert.deepEqual([thing({media:'image'}).kind,thing({media:'image'}).src],['photo','/asset?o=o 1']);
 assert.deepEqual([thing({media:'video'}).kind,thing({media:'video'}).src],['device','']);
 const housing=thing({media:'video',material:{type:'video',display:'single',effect,states:[{key:'closed'}]}});assert.deepEqual([housing.kind,housing.src],['screen','/asset?o=o 1&state=closed']);
 assert.equal(thing({media:'pages',pages:[{},{}],documentRevision:3}).src,'/asset?o=o 1&page=0&v=3');
 assert.deepEqual([thing({documentContent:'<p>Text</p>'}).kind,thing({documentContent:'<p>Text</p>'}).text],['paper','Text']);assert.equal(thing({}).text,'Zum Lesen antippen');
 assert.equal(thing({documentContent:'x'.repeat(5000)}).text.length,422);
 const letter=thing({presentation:'letter',documentContent:'streng geheim'});assert.equal(letter.kind,'letter');assert.ok(!letter.text.includes('geheim'),'a closed letter shows nothing of its text');assert.match(letter.src,/envelope/);assert.match(thing({presentation:'vision'}).src,/mist/);
 const states=[{key:'closed',fileId:'f1'},{key:'open',fileId:'f2'}],material=(type,afterClose='closed')=>({type,display:'single',effect:{...effect,afterClose},states});
 assert.match(thing({material:material('letter')}).src,/&state=closed/);assert.match(thing({material:material('letter','open')},{opened:()=>true}).src,/&state=open/);assert.match(thing({material:material('letter')},{opened:()=>true}).src,/&state=closed/);
 assert.equal(thing({material:material('image'),media:'image'}).kind,'photo');assert.ok(!thing({material:material('image'),media:'image'}).src.includes('state='));
 assert.equal(thingPicture({...base,item:{itemId:'item.x',holder:'A',category:'',quantity:1,assetPath:'/inventory-art/x.webp'}},sources),'/inventory-art/x.webp');
 assert.equal(thing({visibility:'sl'}).private,true);assert.equal(thing({}).private,false);
 const note={id:'n',kind:'note',title:'Notizzettel',visibility:'private',ownerId:'a',ownerName:'A',content:'',revision:1,rect:{x:.18,y:.18,w:.16,h:.27}};
 for(const color of [...noteColors,undefined])assert.equal(thingOf({...note,color},spot,note.rect,sources).color,color||'gelb');
 assert.equal(thingOf(note,spot,note.rect,sources).private,false);assert.equal(thingOf(note,spot,note.rect,{...sources,viewer:'gm'}).private,true,'the game master sees that a note is private');
});

test('trays: every stored look has all tones, somebody else throws with their colours at my place',()=>{
 const tone=/^#[0-9a-f]{6}$/;
 for(const cloth of [...trayCloths,'#ff8800','#000000','#ffffff','unknown','constructor'])for(const metal of [...trayMetals,'toString'])assert.ok(Object.values(trayTones({cloth,metal})).every(v=>tone.test(v)),cloth+' '+metal);
 assert.deepEqual(trayTones(defaultTrayLook),trayTones({cloth:'?',metal:'?'}));
 assert.deepEqual([Object.keys(clothNames),Object.keys(metalNames),Object.keys(metalTones)],[[...trayCloths],[...trayMetals],[...trayMetals]]);
 const table={tray:{x:-6,z:1},trays:{b:{cloth:'wald',metal:'stahl'}}};
 assert.deepEqual(trayOf(table,'a',undefined),{spot:{x:-6,z:1},look:defaultTrayLook});assert.deepEqual(trayOf(table,'a','a',{cloth:'nacht'}).look,{cloth:'nacht',metal:'kupfer'});
 assert.deepEqual(trayOf(table,'a','b',{cloth:'nacht'}),{spot:{x:-6,z:1},look:{cloth:'wald',metal:'stahl'}});assert.deepEqual(trayOf(table,'a','c').look,defaultTrayLook);assert.deepEqual(trayOf(table,'constructor','toString').look,defaultTrayLook);
});

test('colours follow the seat, so everybody sees the same colour at the same person',()=>{
 assert.equal(new Set(seatColors).size,seatColors.length);assert.equal(seatColor(0),seatColors[0]);assert.equal(seatColor(seatColors.length),seatColors[0]);assert.equal(seatColor(-1),guestColor);
});

const seated=(count,moved=[])=>({version:3,readable:true,seats:count,figures:Object.fromEntries(Array.from({length:count},(_,seat)=>['c'+seat,moved.includes(seat)?{u:.11,v:.22,moved:true,seat}:{u:.3+seat*.05,v:.97,moved:false,seat}])),trays:{},tray:{x:6.35,z:-.6},ownTray:false});

test('figures wait at the front edge only while this viewer sees nothing on the table',()=>{
 assert.equal(played({objects:[]}),false);assert.equal(played({stageSceneId:null,backdrop:null,objects:[]}),false);
 for(const one of [{},{visible:false},{recipients:['b']},{kind:'npc'},{kind:'note'}])assert.equal(played({stageSceneId:null,backdrop:null,objects:lay([one]).objects}),true,'a waiting figure would stand right on it: '+JSON.stringify(one));
 assert.equal(played({stageSceneId:'scene',objects:[]}),true);assert.equal(played({backdrop:{id:'x'},objects:[]}),true);
});

test('no figure stands on the first eight things or the first four notes, however many figures there are',()=>{
 const things=[...objectSpots(lay(Array.from({length:8},()=>({media:'image'}))).objects).values()],notes=[...objectSpots(lay(Array.from({length:4},()=>({kind:'note'}))).objects).values()];
 for(let count=1;count<=8;count++)for(const {u,v} of Object.values(inPlay(seated(count)).figures)){
  for(const p of things)assert.ok(p.v-v>.15||Math.abs(p.u-u)>.15,count+' '+JSON.stringify([u,v,p]));for(const p of notes)assert.ok(p.v-v>.12||Math.abs(p.u-u)>.12,count+' '+JSON.stringify([u,v,p]));
 }
});

test('in play, unmoved figures stand in the middle, the same on every device; moved ones stay exactly where they were put',()=>{
 for(let count=1;count<=16;count++){
  const table=seated(count,[1]),before=structuredClone(table),shown=inPlay(table);assert.deepEqual(table,before,'nothing is changed in place');
  assert.deepEqual(Object.keys(shown.figures),Object.keys(table.figures));if(count>1)assert.deepEqual(shown.figures.c1,table.figures.c1);
  const spots=Object.values(shown.figures);assert.ok(spots.every(p=>p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1));
  spots.forEach((a,i)=>spots.slice(i+1).forEach(b=>assert.ok(Math.hypot(a.u-b.u,a.v-b.v)>.05,count+' '+JSON.stringify([a,b]))));
  // Whoever sees only some of the figures still sees them at the same places.
  const part={...table,figures:{c0:table.figures.c0}};assert.deepEqual(inPlay(part).figures.c0,shown.figures.c0);
 }
 assert.deepEqual(inPlay(seated(0)).figures,{});
});

test('a change shows at once and touches only what it names',()=>{
 const table={...seated(3),trays:{b:{cloth:'violett',metal:'kupfer'}}},before=structuredClone(table);
 const moved=expectedTable(table,'a',[{action:'placeFigure',characterId:'c2',u:.4,v:.5},{action:'setTray',cloth:'petrol'},{action:'setTray',spot:{x:-6,z:1}}]);
 assert.deepEqual(table,before);assert.deepEqual(moved.figures.c2,{u:.4,v:.5,moved:true,seat:2});assert.deepEqual(moved.figures.c0,table.figures.c0);
 assert.deepEqual(moved.trays,{b:table.trays.b,a:{cloth:'petrol',metal:'kupfer'}});assert.deepEqual(moved.tray,{x:-6,z:1});assert.equal(moved.ownTray,true);
 for(const characterId of ['unknown','constructor','__proto__'])assert.deepEqual(expectedTable(table,'a',[{action:'placeFigure',characterId,u:.4,v:.5}]).figures,table.figures);
});
