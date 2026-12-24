/** The dice of one throw: first in the hand, then in the tray. The values always come from outside, motion never decides them. */
import * as THREE from 'three';
import {computeThrow,diceModel,dieRadius,hand,handful,labelTurn,readTop} from './dice-bodies.mjs';
import {painted} from './table-parts.mjs';

const slowDown=t=>1-(1-t)**3;
/** The same throw always reads the same, whoever describes it. Without a place and a swing the dice fall from the middle. */
const whole=({seed,pos=[hand.x,hand.z],vel=[0,-4.6]})=>({seed,pos,vel});
const glow=color=>new THREE.MeshBasicMaterial({map:painted(128,128,g=>{const r=g.createRadialGradient(64,64,16,64,64,64);r.addColorStop(0,color+'ff');r.addColorStop(.45,color+'88');r.addColorStop(1,color+'00');g.fillStyle=r;g.fillRect(0,0,128,128);}),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,toneMapped:false});

/** @param {{animate:Function,wake:Function,arrive:Function,sound:{hit:Function,shake:Function}}} table @param {THREE.Group} tray @param {THREE.BufferGeometry} disc */
export function createDice(table,tray,disc){
 const group=new THREE.Group(),models=new Map(),gold=glow('#ffc65c'),red=glow('#ff4038');tray.add(group);
 const white=new THREE.Color(1,1,1),faded=new THREE.Color(.36,.36,.38),half=new THREE.Color(.62,.56,.5),matrix=new THREE.Matrix4(),turn=new THREE.Quaternion(),place=new THREE.Vector3(),size=new THREE.Vector3();
 /** @type {'empty'|'hand'|'rolling'|'lying'} */
 let state='empty',id=null,kinds=[],piles=[],labels=[],radius=.4,end=null,prepared=null,seed=1,heap=[],spot=[hand.x,hand.z],stop=null;
 const roll=new THREE.Quaternion(),tilt=new THREE.Quaternion();let running=null;
 function clear(){stop?.abort();stop=null;running=null;for(const o of [...group.children]){o.removeFromParent();if(o.isInstancedMesh)o.dispose();}piles=[];state='empty';id=null;end=null;prepared=null;}
 function model(kind){if(!models.has(kind))models.set(kind,diceModel(kind));return models.get(kind);}
 /** One pile of equal dice is a single draw call. */
 function lay(nextId,nextKinds){
  clear();id=nextId;kinds=nextKinds;radius=dieRadius(kinds.length);stop=new AbortController();const byKind=new Map();kinds.forEach((kind,i)=>byKind.set(kind,[...byKind.get(kind)||[],i]));
  piles=[...byKind].map(([kind,list])=>{
   const {geometry,material}=model(kind),mesh=new THREE.InstancedMesh(geometry,material,list.length);
   list.forEach((_,i)=>mesh.setColorAt(i,white));mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;group.add(mesh);return {mesh,list};
  });
  labels=kinds.map(()=>new THREE.Quaternion());table.arrive();
 }
 /** @param {(index:number,position:THREE.Vector3,rotation:THREE.Quaternion)=>void} write */
 function pose(write){size.setScalar(radius);for(const {mesh,list} of piles){list.forEach((i,k)=>{write(i,place,turn);mesh.setMatrixAt(k,matrix.compose(place,turn.multiply(labels[i]),size));});mesh.instanceMatrix.needsUpdate=true;}}
 const poseHand=()=>pose((i,p,q)=>{const h=heap[i];p.set(h.x,h.y,h.z).applyQuaternion(tilt);p.x+=spot[0];p.y+=hand.y;p.z+=spot[1];q.copy(roll).multiply(h.turn);});
 /** Successes glow golden, ones red, the rest steps back. */
 function mark(marks,instant){
  if(!marks)return undefined;const colors=marks.map(m=>m==='gone'?half:m==='no'?faded:white),plain=marks.every(m=>m==='no');
  for(const [material,kind] of [[gold,'yes'],[red,'one']]){
   const list=marks.flatMap((m,i)=>m===kind?[i]:[]);if(!list.length)continue;
   const mesh=new THREE.InstancedMesh(disc,material,list.length);list.forEach((i,k)=>mesh.setMatrixAt(k,matrix.makeScale(radius*4,1,radius*4).setPosition(end[i*7],.03,end[i*7+2])));mesh.renderOrder=2;mesh.frustumCulled=false;group.add(mesh);table.arrive();
  }
  const color=new THREE.Color(),mine=piles; // if the next throw begins within this half second, these dice are no longer ours
  const step=t=>{if(piles!==mine)return;gold.opacity=t*.62;red.opacity=t*.85;if(!plain)for(const {mesh,list} of mine){list.forEach((i,k)=>mesh.setColorAt(k,color.lerpColors(white,colors[i],t)));mesh.instanceColor.needsUpdate=true;}};
  if(instant){step(1);table.wake();return undefined;}
  if(!plain)table.sound.shake([12,40,22]);return table.animate(.45,step);
 }
 return {
  group,clear,
  get state(){return state;},get id(){return id;},get radius(){return radius;},get end(){return end;},get count(){return kinds.length;},get spot(){return spot;},
  /** What a throw without a flick looks like: button, keyboard and screen reader use it. */
  get motion(){return {seed,pos:[...spot],vel:[0,-4.6]};},
  /** A die nobody sees: its look can be prepared before the first throw. */
  sample(){const {geometry,material}=model('w10'),mesh=new THREE.InstancedMesh(geometry,material,1);mesh.setColorAt(0,white);return mesh;},
  /** Puts the dice into the hand. @param {string} nextId @param {string[]} nextKinds @param {number} nextSeed */
  take(nextId,nextKinds,nextSeed){
   if(id===nextId&&state!=='empty')return;lay(nextId,nextKinds);state='hand';seed=nextSeed;heap=handful(kinds.length,seed);spot=[hand.x,hand.z];roll.identity();tilt.identity();
   table.animate(.4,t=>{if(id!==nextId||state!=='hand')return;spot[1]=hand.z+(1-slowDown(t))*1.8;poseHand();});
  },
  /** The dice follow the hand. */
  hold(x,z,rollBy){if(rollBy)roll.premultiply(rollBy);if(x!==undefined)spot=[x,z];poseHand();table.wake();},
  shuffle(){tilt.setFromEuler(new THREE.Euler((Math.random()-.5)*.8,Math.random()*6,(Math.random()-.5)*.8));},
  /** Calculates the motion ahead while the server still answers. */
  async prepare(given){const motion=whole(given),mine=id,signal=stop?.signal;try{const result=await computeThrow(kinds,{...motion,signal});if(id===mine)prepared={result,key:JSON.stringify(motion)};}catch{/* The throw itself calculates again and reports. */}},
  /**
   * Plays a throw whose result is already known and checks that every lying side shows the right value.
   * @param {{id:string,kinds:string[],values:number[],marks?:string[],motion:{seed:number,pos?:number[],vel?:number[]},instant?:boolean}} t
   */
  async roll({id:nextId,kinds:nextKinds,values,marks,motion:given,instant}){
   const motion=whole(given);
   if(id!==nextId||state==='empty')lay(nextId,nextKinds);const signal=stop.signal,result=prepared?.key===JSON.stringify(motion)?prepared.result:await computeThrow(kinds,{...motion,signal});if(id!==nextId||signal.aborted)return null;
   state='rolling';const {frames,sounds,tilted}=result,a=new THREE.Quaternion(),b=new THREE.Quaternion();end=frames.at(-1);
   kinds.forEach((kind,i)=>{a.fromArray(end,i*7+3);labels[i]=labelTurn(kind,values[i],a);if(readTop(kind,a,labels[i])!==values[i])throw Error('Dice picture does not match the result');});
   const show=at=>{const m=Math.min(frames.length-1,Math.floor(at)),n=Math.min(frames.length-1,m+1),u=at-m,from=frames[m],to=frames[n];pose((i,p,q)=>{const o=i*7;p.set(from[o]+(to[o]-from[o])*u,from[o+1]+(to[o+1]-from[o+1])*u,from[o+2]+(to[o+2]-from[o+2])*u);q.fromArray(from,o+3).slerp(b.fromArray(to,o+3),u);});};
   const seconds=(frames.length-1)/60;let heard=0;
   if(instant){show(frames.length-1);table.wake();}
   else{show(0);running=table.animate(seconds,t=>{if(id!==nextId||state!=='rolling')return;show(t*(frames.length-1));while(heard<sounds.length&&sounds[heard].t<=t*seconds){const s=sounds[heard++];table.sound.hit(s.v*.5,s.hard);if(s.v>.55)table.sound.shake(8);}});await running;running=null;}
   if(id!==nextId||state!=='rolling')return null;state='lying';mark(marks,instant);return {tilted,seconds};
  },
  /** Jumps to the end of a running throw. */
  finish(){running?.finish();},
  dispose(){clear();for(const {geometry,material} of models.values()){geometry.dispose();material.map?.dispose();material.bumpMap?.dispose();material.dispose();}models.clear();for(const m of [gold,red]){m.map.dispose();m.dispose();}},
 };
}
