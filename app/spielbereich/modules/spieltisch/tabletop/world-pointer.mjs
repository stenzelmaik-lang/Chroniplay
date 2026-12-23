/** Finger and mouse on the table: move figures and things, throw dice, look around. Keyboard users get buttons in the page instead. */
import * as THREE from 'three';
import {clamp,tray as trayMeasures} from './ground.mjs';
import {hand} from './dice-bodies.mjs';

const {scale}=trayMeasures,far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),rounded=list=>list.map(v=>+v.toFixed(3));

/**
 * @param {object} table shared state of the world
 * @param {{canvas:HTMLCanvasElement,surface:HTMLElement,camera:THREE.Camera,tray:THREE.Group,dice:object,figures:object,things:object,look:object,on:object,resync:()=>void}} parts
 */
export function createPointer(table,{canvas,surface,camera,tray,dice,figures,things,look,on,resync}){
 const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),point=new THREE.Vector2(),fingers=new Map(),stop=new AbortController(),{signal}=stop;let grip=null,over=null;
 const aim=(x,y)=>{const r=canvas.getBoundingClientRect();ray.setFromCamera(point.set((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),camera);};
 const at=(height=0)=>{plane.constant=-height;return ray.ray.intersectPlane(plane,new THREE.Vector3());};
 const hit=()=>ray.intersectObjects(table.pickable,false).find(h=>h.object.userData.root?.visible!==false)?.object.userData||null;
 /** Names in the page belong to their figure or thing: whoever takes hold of a name moves what it names. */
 const named=e=>{const el=e.target instanceof Element?e.target.closest('[data-plate]'):null,{plate:kind,id}=el?.dataset||{},root=kind==='figure'?figures.get(id)?.group:kind==='thing'?things.object(id):null;return root?{kind,id,root}:null;};
 const ready=()=>dice.state==='hand'&&!!look.current?.canThrow;
 const overDice=()=>{const p=ready()?at(hand.y*scale):null;return !!p&&Math.hypot(p.x-tray.position.x-dice.spot[0]*scale,p.z-tray.position.z-dice.spot[1]*scale)<1.5;};
 /** Puts back what is in the air, without a command. */
 function cancel(){const g=grip;grip=null;surface.style.cursor='';if(!g)return;if(g.object&&g.loose){g.object.position.y=g.floor;on.drag?.(false);}if(g.object||g.kind==='throw')resync();}
 function down(e){
  fingers.set(e.pointerId,[e.clientX,e.clientY]);
  if(fingers.size===2){cancel();const [a,b]=[...fingers.values()];grip={kind:'pinch',apart:far(a,b),zoom:look.shift.zoom};return;}
  if(e.button||fingers.size>1||look.view==='above')return;const label=named(e);surface.setPointerCapture(e.pointerId);aim(e.clientX,e.clientY);const start=[e.clientX,e.clientY],found=label||hit();
  if(!label&&ready()&&(overDice()||found?.kind==='tray')){grip={kind:'throw',start,path:[],vx:0,vz:0,turned:0,loose:false};surface.style.cursor='grabbing';return;}
  if(!found){grip={kind:'pan',start,from:at(),loose:false};return;}
  const object=found.root,from=at(object.position.y);if(!from)return;
  grip={kind:found.kind,id:found.id,object,start,offset:object.position.clone().sub(from),floor:object.position.y,free:!!on.canMove?.(found.kind,found.id),loose:false};
 }
 function move(e){
  if(fingers.has(e.pointerId))fingers.set(e.pointerId,[e.clientX,e.clientY]);const g=grip,here=[e.clientX,e.clientY];
  if(g?.kind==='pinch'){const [a,b]=[...fingers.values()];if(b&&look.view==='table'){look.shift.zoom=clamp(g.zoom*far(a,b)/Math.max(1,g.apart),1,2.2);table.wake(false);}return;}
  aim(...here);
  if(g?.kind==='throw')return shakeHand(g,here);
  if(g?.kind==='pan'){
   if(!g.loose&&far(here,g.start)<8)return;g.loose=true;const p=at();if(!p||!g.from||look.view!=='table'||look.shift.zoom<1.02)return;
   look.shift.x=clamp(look.shift.x+g.from.x-p.x,-9,9);look.shift.z=clamp(look.shift.z+g.from.z-p.z,-6,6);look.jump();return;
  }
  if(g){
   if(!g.loose&&far(here,g.start)<(e.pointerType==='touch'?10:7))return;
   // What somebody may not move is no obstacle: the drag looks around instead, and it never counts as a tap.
   if(!g.free){aim(...g.start);grip={kind:'pan',start:g.start,from:at(),loose:true};return;}
   if(!g.loose){g.loose=true;on.drag?.(true);surface.style.cursor='grabbing';}
   const p=at(g.floor);if(!p)return;g.object.position.set(clamp(p.x+g.offset.x,-12.5,12.5),g.floor+.34,clamp(p.z+g.offset.z,-7,7));table.wake();return;
  }
  const label=named(e),found=look.view==='above'?null:label||hit(),next=!label&&overDice()?'dice':found?.kind==='tray'&&look.view==='tray'?null:found?.root||null;
  if(next!==over){over=next;surface.style.cursor=next==='dice'||found?.kind==='tray'&&next?'grab':next?'pointer':'';on.hover?.(next&&next!=='dice'?{kind:found.kind,id:found.id}:null);}
  if(e.pointerType==='mouse'&&look.view==='table'&&!table.still()){look.mouse.x=e.clientX/innerWidth*2-1;look.mouse.y=e.clientY/innerHeight*2-1;table.wake(false);}
 }
 /** The dice follow the hand. Shaking rattles. */
 function shakeHand(g,here){
  const p=at(hand.y*scale);if(!p)return;const x=(p.x-tray.position.x)/scale,z=(p.z-tray.position.z)/scale,t=performance.now(),last=g.path.at(-1);let turn=null;
  if(last){
   const dt=Math.max(4,t-last.t)/1000,vx=(x-last.x)/dt,vz=(z-last.z)/dt;
   if(Math.hypot(vx,vz)>5){if(vx*g.vx+vz*g.vz<-4&&t-g.turned>55){g.turned=t;table.sound.hit(.34,true);setTimeout(()=>table.sound.hit(.2,true),28);table.sound.shake(7);dice.shuffle();}g.vx=vx;g.vz=vz;}
   turn=new THREE.Quaternion().setFromEuler(new THREE.Euler((z-last.z)*.9,0,-(x-last.x)*.9));
  }
  g.path.push({x,z,t});if(g.path.length>30)g.path.shift();if(far(here,g.start)>5)g.loose=true;if(g.loose)dice.hold(clamp(x,-3.4,3.4),clamp(z,-2.6,3.6),turn);
 }
 /** The swing of the last hand movement becomes the throw. */
 function throwDice(g){
  const t=performance.now(),last=g.path.filter(p=>t-p.t<110),a=last[0],b=last.at(-1),{seed}=dice.motion;let pos=[...dice.spot],vel=[0,-4.6];
  if(g.loose&&a&&b&&b.t-a.t>12){const dt=(b.t-a.t)/1000/.42,vx=(b.x-a.x)/dt,vz=(b.z-a.z)/dt,n=Math.hypot(vx,vz);if(n>1){const k=clamp(n,3.4,8.5)/n;vel=[vx*k,vz*k];}else vel=[-pos[0]*1.4,-2.2-pos[1]];}
  const room=2.35-(dice.count>1?dice.radius*1.9:0),n=Math.hypot(...pos);if(n>room){pos=pos.map(v=>v*room/n);vel=[vel[0]-pos[0]*1.6,vel[1]-pos[1]*1.6];}
  on.throw?.({seed,pos:rounded(pos),vel:rounded(vel)});
 }
 function up(e){
  fingers.delete(e.pointerId);const g=grip;if(g?.kind==='pinch'){if(fingers.size<2)grip=null;return;}
  grip=null;surface.style.cursor='';over=null;if(!g)return;
  if(g.kind==='throw')return throwDice(g);
  if(g.kind==='pan'){if(!g.loose)on.empty?.();return;}
  if(!g.loose){on.tap?.({kind:g.kind,id:g.id});return;}
  on.drag?.(false);
  if(g.kind==='tray'){table.sound.shake(12);on.trayMoved?.({x:tray.position.x,z:tray.position.z});return;}
  const place=(g.kind==='figure'?figures:things).drop(g.id);if(place)on.moved?.(g.kind,g.id,...rounded(place));
 }
 surface.style.touchAction='none';
 surface.addEventListener('pointerdown',down,{signal});surface.addEventListener('pointermove',move,{signal});surface.addEventListener('pointerup',up,{signal});
 surface.addEventListener('pointercancel',e=>{fingers.delete(e.pointerId);cancel();},{signal});
 surface.addEventListener('pointerleave',()=>{if(!grip&&over){over=null;on.hover?.(null);}},{signal});
 surface.addEventListener('wheel',e=>{if(look.view!=='table')return;e.preventDefault();look.shift.zoom=clamp(look.shift.zoom*Math.exp(-e.deltaY*.0012),1,2.2);if(look.shift.zoom<1.02)look.shift.x=look.shift.z=0;table.wake(false);},{passive:false,signal});
 return {held:object=>!!grip?.loose&&grip.object===object,busy:()=>!!grip?.loose,cancel,dispose(){stop.abort();grip=null;}};
}
