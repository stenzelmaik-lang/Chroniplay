/* The server rolls. The 3D dice only have to show exactly the stored values, however they fall. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {computeThrow,diceBody,diceKinds,dieRadius,handful,labelTurn,readTop,seedOf,trayShape} from '../app/spielbereich/modules/spieltisch/tabletop/dice-bodies.mjs';
import {diceMarks,seedOf as seedOfList} from '../app/spielbereich/modules/spieltisch/tabletop/use-table-dice.ts';
import {fitTraySpot,freeArea,isTall,openSketch,sheetSize,sketchArea,toShare,toTable,tray} from '../app/spielbereich/modules/spieltisch/tabletop/ground.mjs';

const w10=count=>Array(count).fill('w10'),near=(a,b,e=1e-9)=>Math.abs(a-b)<=e;
const lying=(frame,i)=>new THREE.Quaternion(...frame.slice(i*7+3,i*7+7));

test('every kind of die carries each of its numbers equally often',()=>{
 for(const [name,{max}] of Object.entries(diceKinds)){
  const {sides,faces}=diceBody(name),times=new Map();for(const {value} of sides)times.set(value,(times.get(value)||0)+1);
  assert.deepEqual([...times.keys()].sort((a,b)=>a-b),Array.from({length:max},(_,i)=>i+1),name);assert.equal(new Set(times.values()).size,1,name);
  if(name!=='w4'&&name!=='w3')for(const f of faces){const opposite=faces.reduce((a,b)=>b.normal.dot(f.normal)<a.normal.dot(f.normal)?b:a);assert.equal(f.value+opposite.value,max+1,name+': opposite sides add up');}
 }
});
test('whatever way a die comes to rest, the stored value lies on top',()=>{
 const turn=new THREE.Quaternion(),axis=new THREE.Vector3();
 for(const name of Object.keys(diceKinds))for(const {value} of diceBody(name).sides)for(let k=0;k<12;k++){
  axis.set(Math.sin(k*2.1+value),Math.cos(k*1.7),Math.sin(k*.9+1)).normalize();turn.setFromAxisAngle(axis,k*.83+value*.37);
  assert.equal(readTop(name,turn,labelTurn(name,value,turn)),value,name+' '+value);
 }
 assert.throws(()=>labelTurn('w10',11,new THREE.Quaternion()));
});
test('a thrown handful shows exactly the values the server stored, from one die to thirty',async()=>{
 for(const count of [1,5,12,30]){
  const values=Array.from({length:count},(_,i)=>(i*7+count)%10+1),{frames,radius,tilted}=await computeThrow(w10(count),{seed:count*31}),last=frames.at(-1);
  assert.equal(radius,dieRadius(count));assert.equal(last.length,count*7);
  values.forEach((value,i)=>{const q=lying(last,i);assert.equal(readTop('w10',q,labelTurn('w10',value,q)),value,'die '+i+' of '+count);assert.ok(Math.hypot(last[i*7],last[i*7+2])<trayShape.radius,'die '+i+' stays inside the tray');});
  assert.ok(tilted<=Math.ceil(count/10),tilted+' of '+count+' lean');
 }
});
test('the same seed and run move the dice alike on every device',async()=>{
 const one=await computeThrow(w10(4),{seed:77,attempt:0}),two=await computeThrow(w10(4),{seed:77,attempt:0});
 assert.equal(one.frames.length,two.frames.length);assert.deepEqual(one.frames.at(-1),two.frames.at(-1));
});
test('a throw that is no longer needed can be stopped',async()=>{
 const stop=new AbortController();stop.abort();await assert.rejects(computeThrow(w10(3),{seed:5,signal:stop.signal}));
});
test('dice in the hand lie apart from each other and know their turn',()=>{
 for(const count of [1,2,3,4,7,12,30]){
  const dice=handful(count,9);assert.equal(dice.length,count);const gap=dieRadius(count);
  for(const [i,a] of dice.entries()){assert.ok(a.turn.isQuaternion&&near(a.turn.length(),1,1e-6));for(const b of dice.slice(i+1))assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>gap,count+' dice');}
 }
});
test('marks follow the stored evaluation, not a calculation of their own',()=>{
 const roll={dice:[10,1,7,6,3],target:6};
 assert.deepEqual(diceMarks({roll,result:{cancelledSuccessIndices:[3]}}),['yes','one','yes','gone','no']);
 assert.deepEqual(diceMarks({roll,result:undefined}),['yes','one','yes','yes','no']);
});
test('the animation seed is the same number for every viewer and never zero',()=>{
 for(const list of [[1,2,3,4],[0],[4294967295,7]]){assert.equal(seedOf(list),seedOfList(list));assert.ok(seedOf(list)>0);}
 assert.notEqual(seedOf([1,2]),seedOf([2,1]));
});
test('shares of the table become places on the cloth and back, for each screen and tray side',()=>{
 for(const tall of [true,false])for(const side of [-1,1]){
  const area=freeArea(tall,side);for(const [u,v] of [[0,0],[1,1],[.3,.72]]){const [x,z]=toTable(area,u,v),[a,b]=toShare(area,x,z);assert.ok(near(a,u)&&near(b,v));}
  if(!tall)for(const u of [0,1])assert.ok(Math.abs(toTable(area,u,.5)[0]-side*6.35)>trayShape.radius*tray.scale,'the figures never stand in the tray');
 }
 assert.equal(isTall(390,844),true);assert.equal(isTall(820,1180),true);assert.equal(isTall(1440,900),false);
});
test('the tray lands beside the figures, wherever it is let go',()=>{
 for(const [x,z] of [[0,0],[-1,9],[99,-99],[-7,1]]){const spot=fitTraySpot(x,z);assert.ok(Math.abs(spot.x)>=tray.near&&Math.abs(spot.x)<=tray.far&&spot.z>=tray.back&&spot.z<=tray.front);assert.deepEqual(fitTraySpot(spot.x,spot.z),spot);assert.equal(Math.sign(spot.x),x<0?-1:1);}
});
test('without a scene picture the shared sketch keeps a fixed place',()=>{
 assert.equal(sketchArea(0),openSketch);const {width,depth}=sheetSize(16/9),area=sketchArea(16/9);assert.equal(area.width,width);assert.equal(area.depth,depth);
 assert.ok(sheetSize(.7).width<width,'an upright picture is not wider than the table');
});
