/**
 * The 3D table of ChroniPlay: seen as from a chair. It only shows what it is given and reports what hands do.
 * It knows no server, no accounts and no rules. It draws only while something moves.
 */
import * as THREE from 'three';
import {clamp,freeArea,isTall,sketchArea,tray as trayMeasures} from './ground.mjs';
import {buildTray,computeThrow,initPhysics} from './dice-bodies.mjs';
import {createDiceSound} from './dice-sound.mjs';
import {createLight,createSketch,createSurface} from './stage-light.mjs';
import {discard} from './table-parts.mjs';
import {createDice} from './world-dice.mjs';
import {createFigures} from './world-figures.mjs';
import {createThings} from './world-things.mjs';
import {createPointer} from './world-pointer.mjs';

const vec=(x,y,z)=>new THREE.Vector3(x,y,z),slowDown=t=>1-(1-t)**3;

/** Decoded pictures by address. A failed address rests for 15 seconds, then it may be tried again. */
function createPictures(){
 const cache=new Map(),timers=new Set();
 return {
  load(src){
   const known=cache.get(src);if(known){cache.delete(src);cache.set(src,known);return known;}
   const waiting=new Promise(resolve=>{const image=new Image();image.decoding='async';image.onload=()=>resolve(image);image.onerror=()=>{const timer=setTimeout(()=>{timers.delete(timer);cache.delete(src);},15000);timers.add(timer);resolve(null);};image.src=src;});
   cache.set(src,waiting);if(cache.size>60)cache.delete(cache.keys().next().value);return waiting;
  },
  known:src=>cache.has(src),
  dispose(){for(const t of timers)clearTimeout(t);cache.clear();},
 };
}

/**
 * @param {HTMLElement} host
 * @param {{frame?:()=>void,throw?:(motion:object)=>void,tap?:(target:{kind:string,id:string})=>void,empty?:()=>void,hover?:(target:object|null)=>void,canMove?:(kind:string,id:string)=>boolean,moved?:(kind:string,id:string,u:number,v:number)=>void,trayMoved?:(spot:{x:number,z:number})=>void,drag?:(active:boolean)=>void,surface?:(aspect:number)=>void,lost?:()=>void}} on
 * @param {{still?:()=>boolean,sound?:ReturnType<typeof createDiceSound>,surface?:HTMLElement}} options `surface` takes the pointer; it may also hold names (`data-plate`, `data-id`)
 */
export function createWorld(host,on={},{still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches,sound=createDiceSound(),surface:touch}={}){
 const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'}),canvas=renderer.domElement,scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(29,1,.5,160),pictures=createPictures();
 canvas.setAttribute('aria-hidden','true');canvas.style.display='block';host.append(canvas);
 let closed=false,frame=0,last=0,dirty=true,shadows=true,first=true,tall=null,side=1;const moving=[],timers=new Set(),pickable=[],stats={frames:0,time:0,longest:0};
 const start=()=>{if(!frame&&!closed){last=performance.now();frame=requestAnimationFrame(draw);}};
 const wake=(withShadows=true)=>{dirty=true;if(withShadows)shadows=true;start();};
 /** Runs by the clock, not by frames: it ends on time on slow devices and in background tabs. `finish` jumps to the end. */
 function animate(seconds,step){
  let end=()=>{};
  const done=new Promise(resolve=>{
   if(closed)return resolve();if(!seconds||still()||look.current?.instant){step(1);wake();return resolve();}
   const begun=performance.now();let over=false,timer=0;end=()=>{if(over)return;over=true;clearTimeout(timer);timers.delete(timer);if(!closed){step(1);wake();}resolve();};
   timer=setTimeout(end,seconds*1000+250);timers.add(timer);moving.push(()=>{if(over)return true;const t=(performance.now()-begun)/1000/seconds;if(t>=1){end();return true;}step(t);return false;});start();
  });
  return Object.assign(done,{finish:()=>end()});
 }
 const look={view:'table',focus:null,current:null,mouse:{x:0,y:0},shift:{x:0,z:0,zoom:1},margin:{left:0,right:0,top:0,bottom:0},jump(){first=true;wake(false);}};
 const table={
  animate,wake,sound,still,pickable,load:pictures.load,known:pictures.known,closed:()=>closed,tall:()=>tall===true,area:()=>freeArea(tall===true,side),held:object=>!!pointer?.held(object),
  add(object,parts=[object]){scene.add(object);pickable.push(...parts);wake();},
  forget(object){object.traverse(o=>{const i=pickable.indexOf(o);if(i>=0)pickable.splice(i,1);});},
  discard(object){table.forget(object);discard(object);},
 };
 const light=createLight(renderer,scene),surface=createSurface(scene,light.lamp,{animate,load:pictures.load}),sketch=createSketch(scene),tray=buildTray(),figures=createFigures(table),things=createThings(table),dice=createDice(table,tray,figures.disc);
 tray.scale.setScalar(trayMeasures.scale);tray.position.set(6.35,.02,-.6);scene.add(tray);
 tray.traverse(o=>{if(!o.isMesh||o.isInstancedMesh)return;o.userData={kind:'tray',id:'tray',root:tray};pickable.push(o);});
 let trayGoal='',clothGoal='',sketchShown='';
 const pointer=createPointer(table,{canvas,surface:touch||canvas,camera,tray,dice,figures,things,look,on,resync:()=>{trayGoal='';if(look.current)set(look.current);}});

 /** The tray glides to its new place. */
 function moveTray({x,z}){
  const goal=x+'|'+z;if(goal===trayGoal||table.held(tray))return;const from=tray.position.clone(),fresh=!trayGoal,distance=Math.hypot(from.x-x,from.z-z);trayGoal=goal;if(fresh||distance<.02){tray.position.set(x,.02,z);wake();return;}
  animate(distance>9?.95:.45,t=>{if(trayGoal!==goal||table.held(tray))return;const q=slowDown(t);tray.position.set(from.x+(x-from.x)*q,.02+Math.max(0,from.y-.02)*(1-q),from.z+(z-from.z)*q);}).then(()=>{if(trayGoal===goal&&!closed)sound.hit(.2,false);});
 }
 /** Everybody has an own tray. The velvet changes its colour when somebody else throws. */
 function dress(cloth){
  const goal=JSON.stringify(cloth);if(goal===clothGoal)return;const fresh=!clothGoal,m=tray.userData.materials;clothGoal=goal;
  const pairs=[[m.velvet.color,cloth.base],[m.velvet.sheenColor,cloth.sheen],[m.leather.color,cloth.leather],[m.thread.color,cloth.thread],[m.metal.color,cloth.metal]].map(([c,to])=>[c,c.clone(),new THREE.Color(to)]);
  animate(fresh?0:.55,t=>{if(clothGoal===goal)for(const [c,a,b] of pairs)c.lerpColors(a,b,t);});
 }
 function showSketch(){const s=look.current?.sketch,key=s?[s.revision,s.fitted?surface.aspect:0].join('|'):'';sketch.hide(look.view==='above');if(key===sketchShown)return;sketchShown=key;sketch.show(s?.canvas||null,s?.fitted?surface.aspect:null);wake(false);}
 const sketchNow=()=>sketchArea(look.current?.sketch?.fitted===false||!look.current?.fitted?null:surface.aspect);

 /** Brings the whole table in line with the given state. */
 function set(next){
  const turned=look.current&&side!==(next.tray.x<0?-1:1);look.current=next;side=next.tray.x<0?-1:1;look.view=next.view||'table';look.focus=next.focus||null;
  dress(next.cloth);moveTray(next.tray);surface.lay(next.surface,next.transition).then(()=>{if(closed)return;showSketch();on.surface?.(surface.aspect);});showSketch();figures.set(next.figures);things.set(next.things);
  if(next.hand)dice.take(next.hand.id,next.hand.kinds,next.hand.seed);else if(dice.state==='hand'||!next.dice&&dice.state!=='empty')dice.clear();if(turned)wake();wake();
 }

 /* Camera: sitting at the table */
 const target=vec(0,0,0),offset={x:0,y:0},fov=Math.tan(camera.fov*Math.PI/360);
 function cameraGoal(){
  const w=host.clientWidth,h=host.clientHeight,phone=isTall(w,h),{margin,shift}=look,freeWidth=Math.max(120,w-margin.left-margin.right),freeHeight=Math.max(120,h-margin.top-margin.bottom);
  let at=vec(side<0?-.4:.2,0,-.62),wide=21.4,deep=11.7,angle=57;
  if(phone||freeWidth/freeHeight<.8){at=vec(phone?0:-2.9*side,0,-1.1);wide=phone?11.3:13;deep=13;} // on phones and beside an open drawer the figures move to the middle
  if(look.view==='tray'){at=vec(tray.position.x,.5,tray.position.z+.3);wide=6.6;deep=6.4;angle=62;}
  else if(look.view==='above'){const area=sketchNow();at=vec(area.x,0,area.z);wide=area.width;deep=area.depth;angle=89.95;} // straight down: the drawing keeps its shape
  const a=THREE.MathUtils.degToRad(angle);let distance=Math.min(130,Math.max(wide/2/(fov*freeWidth/h),deep*Math.sin(a)/2/(fov*freeHeight/h)));
  const e=look.focus&&figures.get(look.focus);if(e&&look.view==='table'){at.lerp(vec(e.group.position.x,.4,e.group.position.z-.3),phone?.4:.26);distance*=.93;}
  if(look.view==='table'){distance/=shift.zoom;at.x+=shift.x;at.z+=shift.z;}
  let down=(margin.bottom-margin.top)/2;
  if(look.view==='table'&&shift.zoom===1&&!shift.x&&!shift.z){ // heads should not hide behind the upper bar, but the picture only moves as far as there is room below
   const line=(height,z)=>{const Y=height-at.y,Z=z-at.z;return h/2-down-(Y*Math.cos(a)-Z*Math.sin(a))/(distance-Y*Math.sin(a)-Z*Math.cos(a))/fov*h/2;};let top=1e9,bottom=-1e9;
   for(const f of figures.shown()){const {z}=f.group.position;top=Math.min(top,line(f.height*f.scale,z));bottom=Math.max(bottom,line(0,z+.52*f.scale)+34);}
   const missing=margin.top+24-top;if(missing>0&&bottom>-1e9)down-=Math.min(missing,Math.max(missing/3,h-margin.bottom-bottom));
  }
  const calm=look.view==='table'?1:0;return {at,position:at.clone().add(vec(look.mouse.x*.3*calm,Math.sin(a)*distance,Math.cos(a)*distance+look.mouse.y*.2*calm)),x:(margin.right-margin.left)/2,y:down};
 }
 /* When it stutters, sharpness sinks in steps to 75 %. When it runs smoothly again, it comes back. Measured against the screen's own beat. */
 let sharpness=1,beat=99,gaps=[],smooth=0,patience=6;
 function regulate(gap){
  if(gap<=0||gap>150){gaps=[];return;}gaps.push(gap);if(gaps.length<24)return;const middle=gaps.sort((a,b)=>a-b)[12];gaps=[];beat=Math.min(beat,middle);
  if(middle>Math.max(23,beat*1.45)){smooth=0;if(sharpness>.75){sharpness=Math.max(.75,sharpness-.125);patience*=2;fit();}}else if(sharpness<1&&++smooth>=patience){smooth=0;sharpness=Math.min(1,sharpness+.125);fit();}
 }
 function render(){const begun=performance.now();if(shadows){renderer.shadowMap.needsUpdate=true;shadows=false;}renderer.render(scene,camera);dirty=false;on.frame?.();const took=performance.now()-begun;stats.frames++;stats.time+=took;stats.longest=Math.max(stats.longest,took);}
 function draw(now){
  frame=0;if(closed)return;regulate(now-last);const dt=clamp((now-last)/1000,0,.05);last=now;let more=false;
  for(let i=moving.length-1;i>=0;i--){more=shadows=true;if(moving[i]())moving.splice(i,1);}
  const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
  const goal=cameraGoal(),q=first||still()?1:1-Math.exp(-dt*5.2);first=false;target.lerp(goal.at,q);camera.position.lerp(goal.position,q);offset.x+=(goal.x-offset.x)*q;offset.y+=(goal.y-offset.y)*q;
  if(camera.position.distanceTo(goal.position)>.004||target.distanceTo(goal.at)>.004||Math.abs(offset.x-goal.x)+Math.abs(offset.y-goal.y)>.4)more=dirty=true;
  camera.lookAt(target);camera.setViewOffset(w,h,offset.x,offset.y,w,h);if(dirty||more){figures.straighten(camera,target);render();}if((more||dirty||moving.length)&&!frame)frame=requestAnimationFrame(draw);
 }
 function fit(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setPixelRatio(Math.min(devicePixelRatio,w<700?1.75:1.6)*sharpness);renderer.setSize(w,h);camera.aspect=w/h;first=true;wake(false);}
 const watcher=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;fit();const now=isTall(w,h),changed=tall!==null&&tall!==now;tall=now;if(changed){figures.replace();things.replace();wake();}});
 tall=host.clientWidth&&host.clientHeight?isTall(host.clientWidth,host.clientHeight):null;fit();watcher.observe(host);
 const lost=e=>{e.preventDefault();if(!closed)on.lost?.();},shown=()=>{if(!document.hidden){gaps=[];first=true;wake();}};canvas.addEventListener('webglcontextlost',lost);document.addEventListener('visibilitychange',shown);
 /** Point on the table → pixels inside the host. */
 const toScreen=p=>{p.project(camera);return {x:(p.x+1)/2*host.clientWidth,y:(1-p.y)/2*host.clientHeight};};
 const box=points=>{const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);return {x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y};};
 // Calculate once while nothing happens, otherwise the first throw stutters.
 const warm=()=>{if(!closed)computeThrow(Array(5).fill('w10'),{seed:3}).catch(()=>undefined);},timer=setTimeout(()=>{timers.delete(timer);initPhysics().then(()=>{if(!closed)(window.requestIdleCallback||setTimeout)(warm);}).catch(()=>undefined);},1200);timers.add(timer);

 return {
  set,canvas,
  /** Space the interface covers at each edge. */
  margins(next){const m=look.margin;if(m.left===next.left&&m.right===next.right&&m.top===next.top&&m.bottom===next.bottom)return;Object.assign(m,next);wake(false);},
  /** Back to the normal seat. */
  recenter(){Object.assign(look.shift,{x:0,z:0,zoom:1});wake(false);},
  get zoomed(){return look.shift.zoom>1.02;},
  /** Moves the camera to its goal at once, so places on the screen can be measured right away. */
  jump(){if(closed)return;first=dirty=true;cancelAnimationFrame(frame);frame=0;last=performance.now();draw(performance.now());},
  dragging:()=>pointer.busy(),cancelDrag:()=>pointer.cancel(),
  /** Dice */
  prepare:motion=>dice.prepare(motion),roll:t=>dice.roll(t),finishRoll:()=>dice.finish(),clearDice:()=>{dice.clear();wake();},get motion(){return dice.motion;},get diceState(){return dice.state;},get diceId(){return dice.id;},
  dieSpot(i){return dice.end&&i<dice.count?toScreen(dice.group.localToWorld(vec(dice.end[i*7],dice.radius*1.6,dice.end[i*7+2]))):null;},
  traySpot:()=>toScreen(vec(tray.position.x,.5,tray.position.z)),
  trayBox:()=>box([[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>toScreen(vec(tray.position.x+a*2.35,.4,tray.position.z+b*2.1)))),
  /** Screen place of a figure: at its foot or its head. */
  figureSpot(id,where='foot'){const e=figures.get(id);if(!e)return null;const p=e.group.position.clone();if(where==='foot')p.z+=.52*e.scale;else p.y+=e.height*e.scale;return toScreen(p);},
  figureBox(id){const e=figures.get(id);if(!e)return null;const p=e.group.position,half=.52*e.scale;return box([toScreen(vec(p.x-half,p.y,p.z+half)),toScreen(vec(p.x+half,p.y,p.z+half)),toScreen(vec(p.x,p.y+e.height*e.scale,p.z))]);},
  thingBox(id){const corners=things.corners(id);return corners?box(corners.map(c=>toScreen(vec(...c)))):null;},
  /** Where the shared sketch lies on the screen while looking straight down. */
  sketchFrame(){const {x,z,width,depth}=sketchNow(),a=toScreen(vec(x-width/2,0,z-depth/2)),b=toScreen(vec(x+width/2,0,z+depth/2));return {left:a.x,top:a.y,width:b.x-a.x,height:b.y-a.y};},
  sketchSize(){const {width,depth}=sketchNow();return {width,height:depth};},
  sound,
  get tall(){return tall===true;},get side(){return side;},ready:()=>!!surface.source&&figures.ready()&&things.ready(),stats:()=>({...stats,sharpness,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures}),
  dispose(){
   if(closed)return;closed=true;cancelAnimationFrame(frame);frame=0;for(const t of timers)clearTimeout(t);timers.clear();moving.length=0;watcher.disconnect();pointer.dispose();canvas.removeEventListener('webglcontextlost',lost);document.removeEventListener('visibilitychange',shown);
   dice.dispose();const materials=new Set(),geometries=new Set();scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of [o.material||[]].flat())materials.add(m);});
   for(const g of geometries)g.dispose();for(const m of materials){for(const value of Object.values(m))if(value?.isTexture)value.dispose();m.dispose();}
   surface.dispose();sketch.dispose();figures.dispose();light.dispose();pictures.dispose();sound.dispose?.();renderer.dispose();renderer.forceContextLoss();canvas.remove();
  },
 };
}
