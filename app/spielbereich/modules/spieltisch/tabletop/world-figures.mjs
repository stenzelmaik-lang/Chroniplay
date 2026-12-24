/** The cardboard figures on the table. They stand in their places, hop when they are moved and turn around for a new picture. */
import {toShare,toTable} from './ground.mjs';
import {figureKit} from './table-parts.mjs';

const slowDown=t=>1-(1-t)**3,ease=t=>t*t*(3-2*t);

export function createFigures(table,kit=figureKit()){
 const figures=new Map();
 const spotOf=figure=>toTable(table.area(),figure.u,figure.v),sizeOf=figure=>(figure.size||1)*(table.tall()?1.4:1.95);
 function settle(e){
  const f=e.figure,[x,z]=spotOf(f),goal=x+'|'+z;e.halo.visible=!!f.ring;if(f.ring)e.halo.material=kit.rings[f.ring];
  const scale=sizeOf(f);if(e.scale!==scale){e.scale=scale;e.group.scale.setScalar(scale);}
  if(e.goal===goal||table.held(e.group))return;const from=e.group.position.clone(),far=Math.hypot(from.x-x,from.z-z);e.goal=goal;if(far<.02)return;
  const hops=Math.max(1,Math.round(far/1.1));
  table.animate(Math.min(1.3,Math.max(.28,far/6.5)),t=>{if(e.goal!==goal||table.held(e.group))return;const q=ease(t);e.group.position.set(from.x+(x-from.x)*q,Math.abs(Math.sin(t*Math.PI*hops))*.16*(t<1),from.z+(z-from.z)*q);}).then(()=>{if(e.goal===goal&&!table.closed())table.sound.hit(.24,false);});
 }
 function leave(e){const {group}=e,scale=e.scale,y=group.position.y;table.forget(group);table.animate(.35,t=>{group.position.y=y+t*t*5;group.scale.setScalar(scale*(1-t*.5));}).then(()=>{table.discard(group);table.wake();});}
 async function build(e,figure,delay){
  const parts=await kit.build(figure,table.load);if(figures.get(figure.id)!==e||e.key!==keyOf(figure)||table.closed()){table.discard(parts.group);return;}
  const before=e.group?{group:e.group}:null;Object.assign(e,parts);e.missing=!!figure.src&&!table.known(figure.src);
  for(const part of [parts.foot,parts.board])Object.assign(part.userData,{kind:'figure',id:figure.id,root:parts.group});
  const [x,z]=spotOf(e.figure);if(!before)e.goal=x+'|'+z;e.scale=sizeOf(e.figure);parts.group.scale.setScalar(e.scale);parts.group.visible=false;table.add(parts.group,[parts.board,parts.foot]);
  if(before){ // the same figure with a new picture turns around on its base; if the old one was still on its way, the new one goes on
   const old=before.group,scale=e.scale;parts.group.position.set(old.position.x,0,old.position.z);table.forget(old);await table.animate(.2,t=>old.scale.set(scale*Math.max(.02,1-ease(t)),scale,scale));table.discard(old);if(table.closed()||e.group!==parts.group)return;parts.group.visible=true;
   await table.animate(.32,t=>{if(e.group===parts.group)parts.group.scale.set(e.scale*Math.max(.02,slowDown(t)),e.scale,e.scale);parts.body.position.y=Math.sin(t*Math.PI)*.22;});if(!table.closed()){parts.body.position.y=0;table.sound.hit(.2,false);if(e.group===parts.group)settle(e);}return;
  }
  parts.group.position.set(x,0,z);if(delay&&!table.still())await new Promise(resolve=>setTimeout(resolve,delay));if(table.closed()||e.group!==parts.group)return;
  const [nowX,nowZ]=spotOf(e.figure);e.goal=nowX+'|'+nowZ;parts.group.position.set(nowX,0,nowZ);parts.group.visible=true;settle(e);
  // The picture often arrives while the silhouette is still falling: the figure that takes its place falls on.
  await table.animate(.42,t=>{for(const g of new Set([parts.group,e.group]))if(!table.held(g))g.position.y=4*(1-t)**2*(1-t*.3);});if(!table.closed()&&figures.get(figure.id)===e)table.sound.hit(.32,false);
 }
 const keyOf=f=>[f.src||f.name,f.portrait,f.color].join('|');
 return {
  disc:kit.disc,
  /** @param {{id:string,name:string,src:string,portrait:boolean,color:string,u:number,v:number,ring:null|'turn'|'selected',size:number}[]} list */
  set(list){
   const wanted=new Set(list.map(f=>f.id));for(const [id,e] of figures)if(!wanted.has(id)){figures.delete(id);if(e.group)leave(e);}
   let fresh=0;
   for(const figure of list){
    const key=keyOf(figure),known=figures.get(figure.id);
    if(!known){const e={key,figure,group:null,goal:'',scale:1,missing:false};figures.set(figure.id,e);build(e,figure,fresh++*90);continue;}
    known.figure=figure;if(known.key!==key||known.missing&&!table.known(figure.src)){known.key=key;known.missing=false;build(known,figure,0);continue;}
    if(known.group)settle(known);
   }
  },
  replace(){for(const e of figures.values()){if(!e.group)continue;const [x,z]=spotOf(e.figure);e.goal=x+'|'+z;e.scale=sizeOf(e.figure);e.group.scale.setScalar(e.scale);e.group.position.set(x,0,z);}},
  drop(id){const e=figures.get(id);if(!e?.group)return null;const {x,y,z}=e.group.position;e.goal='';table.animate(.16,t=>{if(!table.held(e.group))e.group.position.y=y*(1-t*t);}).then(()=>{if(!table.closed()){table.sound.hit(.35,false);table.sound.shake(10);}});return toShare(table.area(),x,z);},
  /** Seen from above, figures at the edge seem to fall outwards. A slight lean to the middle keeps them upright. */
  straighten(camera,target){const away=Math.hypot(camera.position.y,camera.position.z-target.z);for(const e of figures.values())if(e.board)e.board.rotation.z=Math.max(-.2,Math.min(.2,(e.group.position.x-camera.position.x)/away*camera.position.y/away*.8));},
  get:id=>{const e=figures.get(id);return e?.group?.visible?e:null;},
  shown:()=>[...figures.values()].filter(e=>e.group?.visible),
  dispose(){kit.dispose();},
 };
}
