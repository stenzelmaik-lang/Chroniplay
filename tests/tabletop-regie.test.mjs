import test from 'node:test';import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {summarizeSceneRow} from '../domain/scene-list.ts';
import {emptyScene,sceneDocumentSchema} from '../domain/story-scene.ts';
import {fromPlan,nameplates,onPlan,picturePlace,planRatio,shortName,sketchPlace,trayPlace} from '../app/spielbereich/modules/spieltisch/tabletop/plan-view.ts';
import {withKnownTable} from '../app/spielbereich/modules/spieltisch/tabletop/tabletop-view.ts';

const near=(a,b,e=1e-9)=>Math.abs(a-b)<=e;

test('the plan: a place and its point belong together, and everything free lies on the plan',()=>{
 for(const u of [0,.25,.5,1])for(const v of [0,.4,1]){
  const point=onPlan({u,v}),back=fromPlan(point);
  assert.ok(near(back.u,u)&&near(back.v,v),'there and back '+u+'/'+v);assert.ok(point.left>0&&point.left<100&&point.top>0&&point.top<100);
 }
 assert.ok(onPlan({u:0,v:.5}).left<onPlan({u:1,v:.5}).left&&onPlan({u:.5,v:0}).top<onPlan({u:.5,v:1}).top,'left stays left, the front edge is below');
 // Dropped beyond the free area: the edge counts, nothing is stored outside 0..1.
 for(const [left,top] of [[-20,50],[140,50],[50,-30],[50,130]]){const {u,v}=fromPlan({left,top});assert.ok(u>=0&&u<=1&&v>=0&&v<=1);}
 assert.ok(planRatio>1.5&&planRatio<2.4,'wider than high');
});

test('the plan: picture, sketch and tray have the proportions they have on the table',()=>{
 const wide=picturePlace(16/9),high=picturePlace(4/3);assert.ok(wide.width>0&&high.height>wide.height*.9);
 const on=sketchPlace(16/9),open=sketchPlace(0);for(const box of [on,open])assert.ok(box.width>0&&box.height>0&&Number.isFinite(box.left+box.top));
 const tray=trayPlace({x:6.35,z:-.6}),middle=tray.left+tray.width/2;assert.ok(middle>onPlan({u:1,v:.5}).left,'the tray lies beside the free area at its usual place');
});

test('names on the plan: alone the whole name, in a crowd short names that take turns above and below',()=>{
 const row=(titles,step,top=50)=>titles.map((title,i)=>({id:String(i),title,left:10+i*step,top}));
 const alone=nameplates(row(['Johann Sebastian von Trauenfels','Raban'],40),420);
 assert.deepEqual([...alone.values()].map(p=>[p.name,p.below]),[['Johann Sebastian von Trauenfels',false],['Raban',false]]);
 const crowd=nameplates(row(['Mira Falkenberg','Johann Sebastian von Trauenfels','Noor el-Amin','Raban'],10),420);
 assert.deepEqual([...crowd.values()].map(p=>p.name),['Mira','Johann','Noor','Raban']);
 assert.deepEqual([...crowd.values()].map(p=>p.below),[false,true,false,true]);
 assert.ok([...crowd.values()].every(p=>p.room>=18),'a name reaches to the next one on the same side');
 // The large plan has room for the whole names at the same places.
 assert.ok([...nameplates(row(['Mira Falkenberg','Johann Sebastian von Trauenfels'],10),1100).values()].every(p=>p.name.includes(' ')));
 // Near the upper edge a name goes below, and no name leaves the plan at the side.
 const edge=nameplates([{id:'a',title:'Herr Schäfer',left:3,top:8}],420).get('a');assert.equal(edge.below,true);assert.ok(edge.room<=6);
 // The row behind keeps its names above at every size, away from the names of the row in front of it.
 for(const width of [280,340,420,760,1100]){
  const npc=nameplates([...row(['Mira Falkenberg','Noor el-Amin','Raban'],8,52),{id:'npc',title:'Herr Schäfer',left:19,top:20}],width).get('npc');
  assert.equal(npc.name,width<340?'Schäfer':'Herr Schäfer','alone in the row, short only where two lines have no room, at '+width);assert.equal(npc.below,false,'above at '+width);assert.ok(npc.lift<=12&&(width>400||npc.lift>0),'may cover a little of the figure at '+width);
 }
 // At the front edge nothing fits below: the second name stands over the first one, and both keep their room.
 for(const width of [280,340,420]){
  const front=[...nameplates(row(['Mira Falkenberg','Noor el-Amin','Raban'],10,88),width).values()];
  assert.deepEqual(front.map(p=>p.below),[false,false,false],'nothing beyond the front edge at '+width);
  assert.ok(front[0].lift===0&&front[1].lift<-12&&front[2].lift===0,'the one in the middle is higher at '+width);assert.ok(front.every(p=>p.room>=18));
 }
 assert.equal(nameplates([],420).size,0);
});

test('short names stay clear when two people share the first word',()=>{
 const all=['SYNTHETISCH – Regiecharakter A','SYNTHETISCH – Regiecharakter B','Mira Falkenberg','Raban'];
 assert.deepEqual(all.map(name=>shortName(name,all)),['SYNTHETISCH A','SYNTHETISCH B','Mira','Raban']);
 assert.equal(shortName('  ',['  ']),'  ');
 // "Herr" alone says nothing: the surname stays, and the whole name where that would be unclear.
 const polite=['Herr Schäfer','Dr. Anna Weber','Frau Müller','Herr Müller'];assert.deepEqual(polite.map(name=>shortName(name,polite)),['Schäfer','Weber','Frau Müller','Herr Müller']);
});

test('answers without places keep the known table; a real answer always wins',()=>{
 const table={version:4,readable:true},scene=(id,image)=>({id,title:id,image,version:1,storyId:''});
 const before={tabletop:table,scenes:[scene('s1','bild-1'),scene('s2','')],moreScenes:[scene('s3','bild-3')]};
 const command={catalogIncluded:true,scenes:[scene('s1',''),scene('s2','')],moreScenes:[scene('s3',''),scene('neu','')]};
 const shown=withKnownTable(command,before);
 assert.equal(shown.tabletop,table);assert.deepEqual(shown.scenes.map(s=>s.image),['bild-1','']);assert.deepEqual(shown.moreScenes.map(s=>s.image),['bild-3','']);
 assert.equal(command.scenes[0].image,'','the answer itself is not changed');
 const fresh={...command,tabletop:{version:5,readable:true}};assert.equal(withKnownTable(fresh,before),fresh);
 const first={catalogIncluded:false,scenes:[]};assert.equal(withKnownTable(first,null),first);
 // Players get no scenes; the empty list stays as it came.
 const player={catalogIncluded:false,scenes:[]};assert.equal(withKnownTable(player,{tabletop:table,scenes:[]}).scenes,player.scenes);
});

test('scene cards get their picture only where they ask for it',()=>{
 const document=extra=>sceneDocumentSchema.parse({...emptyScene(''),title:'Szene',...extra});
 const row=doc=>({id:'scene-a',version:1,updated_at:'2026-12-23T10:00:00.000Z',title:doc.title,gm_body:JSON.stringify(doc),content:JSON.stringify({documentKind:'story_scene',runs:[],publications:[]})});
 const pictured=row(document({backdropFileId:'datei-1'})),plain=row(document({}));
 assert.equal('backdropFileId' in summarizeSceneRow(pictured),false);assert.equal('backdropFileId' in summarizeSceneRow(pictured,{search:false}),false);
 assert.equal(summarizeSceneRow(pictured,{search:false,backdrop:true}).backdropFileId,'datei-1');assert.equal('backdropFileId' in summarizeSceneRow(plain,{backdrop:true}),false);
 const {backdropFileId,...rest}=summarizeSceneRow(pictured,{backdrop:true});assert.equal(backdropFileId,'datei-1');assert.deepEqual(rest,summarizeSceneRow(pictured));
});

test('view choices stay on the device and survive a browser without storage',async()=>{
 const store=new Map(),had=Object.getOwnPropertyDescriptor(globalThis,'window');
 const browser=localStorage=>Object.defineProperty(globalThis,'window',{configurable:true,writable:true,value:{localStorage}});
 try{
  browser({getItem:key=>store.has(key)?store.get(key):null,setItem:(key,value)=>void store.set(key,String(value))});
  const view=await import('../app/spielbereich/modules/spieltisch/tabletop/view-choice.ts');
  assert.deepEqual([view.storedTableView(),view.storedRegieView(),view.storedPlanOpen(),view.storedRoundOpen(),view.storedDiceSound()],['neu','neu',true,null,true]);
  assert.equal(view.wantsTable3d(),false,'nobody has chosen yet: a device without a graphics card keeps the flat stage');
  view.storeTableView('bisher');assert.deepEqual([view.storedTableView(),view.storedRegieView(),view.wantsTable3d()],['bisher','neu',false],'table and Regie are chosen apart');
  view.storeRegieView('bisher');view.storeTableView('neu');assert.deepEqual([view.storedTableView(),view.storedRegieView(),view.wantsTable3d()],['neu','bisher',true]);
  view.storePlanOpen(false);view.storeRoundOpen(false);assert.deepEqual([view.storedPlanOpen(),view.storedRoundOpen()],[false,false]);view.storeRoundOpen(true);assert.equal(view.storedRoundOpen(),true);
  store.set('chroniplay:tisch-ansicht','irgendwas');store.set('chroniplay:wuerfelschale','{kaputt');assert.equal(view.storedTableView(),'neu');assert.deepEqual(view.storedTray(),{});
  browser({getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}});
  view.storeTableView('bisher');view.storeTray({cloth:'gruen'});assert.deepEqual([view.storedTableView(),view.storedRoundOpen(),view.storedTray()],['neu',null,{}]);
 }finally{if(had)Object.defineProperty(globalThis,'window',had);else delete globalThis.window;}
});

test('without a graphics card the 3D table starts only where somebody chose it',()=>{
 // The processor would have to draw the table: measured, the whole page stands still most of the time. The flat stage stays instead.
 const read=name=>readFileSync(new URL('../app/spielbereich/modules/spieltisch/tabletop/'+name,import.meta.url),'utf8');
 assert.match(read('world.mjs'),/failIfMajorPerformanceCaveat:!software/);assert.match(read('tabletop.tsx'),/software:wantsTable3d\(\)/);
});

test('at the 3D table the game master folds the narration away for themself; the round keeps it',()=>{
 const read=name=>readFileSync(new URL('../app/spielbereich/modules/spieltisch/'+name,import.meta.url),'utf8'),card=read('narration.tsx');
 assert.match(card,/fold=\(\)=>setCollapsed\(/); // a state of this window, no command
 assert.match(card,/\{gm&&foldable&&<button aria-expanded=\{open\}[^>]*onClick=\{fold\}/);
 assert.match(card,/open=collapsed!==eventId\|\|gm&&!foldable/); // back in the previous view the whole text is there again
 assert.match(read('stage.tsx'),/<StageNarration [^>]*foldable=\{newView\}/);
});

test('dialogs of other modules open in the layer of the table and lie above it',()=>{
 // Behind the table nobody saw them, and until Escape was pressed nothing at the table could be touched.
 const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
 for(const name of ['dialog','alert-dialog'])assert.match(read(`components/ui/${name}.tsx`),/const target = useDialogPortalTarget\(\)[^}]*container=\{target\}/);
 assert.match(read('app/spielbereich/modules/spieltisch/stage.module.css'),/:global\(\[data-chroniplay-stage\]\)>\.app\{z-index:0\}/);
});
