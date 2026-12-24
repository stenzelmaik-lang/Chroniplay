/* Pictures arrive when they arrive: also while a figure or a paper is still falling onto the table. It has to land all the same, and where it belongs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createFigures} from '../app/spielbereich/modules/spieltisch/tabletop/world-figures.mjs';
import {createThings} from '../app/spielbereich/modules/spieltisch/tabletop/world-things.mjs';
import {freeArea,toTable} from '../app/spielbereich/modules/spieltisch/tabletop/ground.mjs';

/** The table without renderer and screen. Time passes in pictures of 20 ms, promises get their turn in between. */
function tableForTests(){
 let now=0;const running=[],area=freeArea(false,1);
 const table={area:()=>area,tall:()=>false,held:()=>false,still:()=>false,closed:()=>false,known:()=>true,load:async()=>null,add(){},forget(){},discard(){},wake(){},sound:{hit(){},shake(){}},trayArea:()=>({x:99,z:99,width:1,depth:1}),raiseTray(){},
  animate:(seconds,step)=>new Promise(resolve=>{running.push({begun:now,seconds,step,resolve});})};
 const breathe=()=>new Promise(resolve=>setImmediate(resolve));
 async function pass(ms){
  await breathe();
  for(const end=now+ms;now<end;){now+=20;for(const a of [...running].reverse()){const t=(now-a.begun)/1000/a.seconds;if(t<1){a.step(t);continue;}running.splice(running.indexOf(a),1);a.step(1);a.resolve();}await breathe();}
 }
 const at=(object,u,v,height,text)=>{const [x,z]=toTable(area,u,v),p=object.position;assert.ok(Math.abs(p.x-x)<.03&&Math.abs(p.z-z)<.03,text+': place '+[p.x,p.z].map(n=>n.toFixed(2)));assert.ok(Math.abs(p.y-height)<.001,text+': height '+p.y.toFixed(3));};
 return {table,pass,at};
}
const kit=()=>({rings:{},disc:null,dispose(){},build:async()=>({group:new THREE.Group(),body:new THREE.Group(),halo:new THREE.Object3D(),board:new THREE.Object3D(),foot:new THREE.Object3D(),height:1.95})});
const person={id:'a',name:'Mila',src:'',portrait:false,color:'#789',u:.3,v:.6,ring:null,size:1},paper={id:'p',kind:'image',src:'eins',title:'Foto',text:'',u:.2,v:.3,rotation:.1,scale:1,private:false};
const moments=[20,60,140,220,300,380,420,500,900];

test('a figure whose picture arrives on the way lands on the table',async()=>{
 for(const moment of moments){
  const {table,pass,at}=tableForTests(),figures=createFigures(table,kit());figures.set([person]);await pass(moment);
  figures.set([{...person,src:'bild'}]);await pass(1600);
  const {group,scale}=figures.get('a');at(group,.3,.6,0,'after '+moment+' ms');assert.equal(group.scale.x,scale);
 }
});
test('a figure that gets a picture and another place at once goes there',async()=>{
 for(const moment of moments){
  const {table,pass,at}=tableForTests(),figures=createFigures(table,kit());figures.set([person]);await pass(moment);
  figures.set([{...person,src:'bild',u:.8,v:.2}]);await pass(2600);at(figures.get('a').group,.8,.2,0,'after '+moment+' ms');
 }
});
test('a figure on its way to another place arrives there with its new picture',async()=>{
 for(const moment of moments){
  const {table,pass,at}=tableForTests(),figures=createFigures(table,kit());figures.set([person]);await pass(1200);
  figures.set([{...person,u:.8,v:.2}]);await pass(moment);figures.set([{...person,src:'bild',u:.8,v:.2}]);await pass(2600);at(figures.get('a').group,.8,.2,0,'after '+moment+' ms');
 }
});
const sheet=async()=>new THREE.Mesh(new THREE.PlaneGeometry(2,2.7),new THREE.MeshBasicMaterial());
test('a paper lands where it belongs by then, with whatever picture it has by then',async()=>{
 for(const moment of moments)for(const change of [{src:'zwei'},{u:.7,v:.7},{src:'zwei',u:.7,v:.7},{rotation:.9}]){
  const {table,pass,at}=tableForTests(),things=createThings(table,sheet);things.set([paper]);await pass(moment);
  const next={...paper,...change};things.set([next]);await pass(1600);
  const object=things.object('p');at(object,next.u,next.v,.014,'after '+moment+' ms '+JSON.stringify(change));assert.ok(Math.abs(object.rotation.y+next.rotation)<1e-9,'turned as arranged');
 }
});
test('what lies on top follows the list, however late a picture arrives; notes start above the papers, what was put down last lies above everything',async()=>{
 const {table,pass}=tableForTests(),arrive=new Map(),things=createThings(table,thing=>new Promise(resolve=>arrive.set(thing.id,()=>resolve(sheet())))),list=[{...paper,id:'note',kind:'note'},{...paper,id:'one'},{...paper,id:'two'}];
 const pile=()=>list.map(t=>t.id).sort((a,b)=>things.object(a).position.y-things.object(b).position.y);
 things.set(list);for(const id of ['two','note','one'])arrive.get(id)();await pass(1600);assert.deepEqual(pile(),['one','two','note']);
 things.drop('one');await pass(400);assert.deepEqual(pile(),['two','note','one']);
 things.set(list.map(t=>t.id==='two'?{...t,src:'neu'}:t));arrive.get('two')();await pass(400);assert.deepEqual(pile(),['two','note','one'],'another picture does not lift it');
});
