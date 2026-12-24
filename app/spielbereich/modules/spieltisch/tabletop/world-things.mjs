/** Pictures, papers, notes and devices on the table. They lie on each other, never inside each other. */
import {toShare,toTable} from './ground.mjs';
import {buildThing} from './table-parts.mjs';

const slowDown=t=>1-(1-t)**3,ease=t=>t*t*(3-2*t);

export function createThings(table,make=buildThing){
 const things=new Map();let last=0;
 /**
  * What came later lies on top, on every device, however long its picture takes. Notes start above the papers, which
  * would hide them. What somebody puts down lies above everything. All of it stays below film and tray.
  */
 const layer=floor=>floor+.0001*++last;
 const spotOf=thing=>toTable(table.area(),thing.u,thing.v),flat=e=>table.tall()?.92*e.thing.scale:e.thing.scale;
 const outside=()=>{const {x,z,width,depth}=table.area();return [x+width*.6,z+depth+3];};
 /** What lies below is pressed flat. The dice tray stands on top of everything, or a paper would show through its floor. */
 function stack(){
  const list=[...things.values()].filter(e=>e.object).sort((a,b)=>a.object.renderOrder-b.object.renderOrder);
  const boxes=list.map(e=>{const {width,height}=e.object.geometry.parameters,c=Math.abs(Math.cos(e.thing.rotation)),s=Math.abs(Math.sin(e.thing.rotation)),[x,z]=spotOf(e.thing),k=flat(e);return {x,z,width:(width*c+height*s)/2*k-.06,depth:(height*c+width*s)/2*k-.06,level:0};});
  const tray=table.trayArea();let under=0;
  list.forEach((e,i)=>{
   const a=boxes[i],apart=b=>Math.abs(a.x-b.x)>=a.width+b.width||Math.abs(a.z-b.z)>=a.depth+b.depth;let covered=false;
   boxes.forEach((b,j)=>{if(i===j||apart(b))return;if(j<i)a.level=Math.max(a.level,b.level+1);else covered=true;});
   e.y=.014+a.level*.018;if(!apart(tray)){covered=true;under=Math.max(under,e.y+.018);}e.object.scale.y=covered?.06:1;if(!table.held(e.object)&&e.object.position.y<.3)e.object.position.y=e.y;
  });
  table.raiseTray(under);
 }
 /** To its place, from wherever it lies. What is still falling lands there by itself. */
 function travel(e){
  const [x,z]=spotOf(e.thing),goal=x+'|'+z;if(table.held(e.object)||e.goal===goal)return;
  e.goal=goal;const from=e.object.position.clone();if(e.falling||Math.hypot(from.x-x,from.z-z)<.02)return;
  table.animate(.3,t=>{if(e.goal!==goal||table.held(e.object))return;const q=ease(t);e.object.position.set(from.x+(x-from.x)*q,Math.sin(t*Math.PI)*.3+e.y,from.z+(z-from.z)*q);});
 }
 function look(e){const {object,thing}=e;object.material.opacity=thing.private?.6:1;object.material.transparent=e.clear||thing.private;const k=flat(e);object.scale.x=object.scale.z=k;}
 function vanish(object){const y=object.position.y,{x,z}=object.scale;table.forget(object);table.animate(.28,t=>{object.position.y=y+t*2.2;object.scale.x=x*(1-t*.6);object.scale.z=z*(1-t*.6);}).then(()=>{table.discard(object);table.wake();});}
 async function build(e,thing){
  const object=await make(thing,table.load);if(things.get(thing.id)!==e||table.closed()){table.discard(object);return;}
  const before=e.object;e.object=object;e.clear=object.material.transparent;e.missing=!!thing.src&&!table.known(thing.src);object.renderOrder=e.order;object.castShadow=object.receiveShadow=true;object.rotation.y=-e.thing.rotation;
  object.userData={kind:'thing',id:thing.id,root:object};look(e);table.add(object);
  if(before){object.position.copy(before.position);table.discard(before);stack();travel(e);table.wake();return;}
  const [x,z]=spotOf(e.thing),from=outside();e.goal=x+'|'+z;e.falling=true;stack();object.position.set(x,e.y,z);
  // It lands where it belongs by then, even if it got another place or another picture on the way. A hand takes it out of the air.
  await table.animate(.55,t=>{
   const o=e.object;if(table.held(o))e.falling=false;if(!e.falling)return;const [x,z]=spotOf(e.thing),q=slowDown(t);
   o.position.set(x+(1-q)*(from[0]-x)*.18,e.y+3.4*(1-q)**2,z+(1-q)*2.4);o.rotation.y=-e.thing.rotation+(1-q)*.7;
  });e.falling=false;
  if(!table.closed())table.sound.hit(.16,false);
 }
 return {
  /** @param {{id:string,kind:string,src:string,title:string,text:string,color?:string,u:number,v:number,rotation:number,scale:number,private:boolean}[]} list */
  set(list){
   const wanted=new Set(list.map(t=>t.id));for(const [id,e] of things)if(!wanted.has(id)){things.delete(id);if(e.object)vanish(e.object);}
   for(const thing of list){
    const key=[thing.kind,thing.src,thing.title,thing.text,thing.color].join('|'),known=things.get(thing.id);
    if(!known){const e={key,thing,object:null,order:layer(thing.kind==='note'?.4:0),y:.014,goal:'',clear:false,missing:false,falling:false};things.set(thing.id,e);build(e,thing);continue;}
    const turned=known.thing.rotation!==thing.rotation;known.thing=thing;
    if(known.key!==key||known.missing&&!table.known(thing.src)){known.key=key;known.missing=false;build(known,thing);continue;} // the picture changed or may be tried again
    if(!known.object)continue;
    look(known);if(turned)known.object.rotation.y=-thing.rotation;travel(known);
   }
   stack();
  },
  /** The dice tray has a new place. */
  settle:stack,
  /** After the arrangement of the screen changed: everything to its place at once. */
  replace(){for(const e of things.values()){if(!e.object)continue;const [x,z]=spotOf(e.thing);e.goal=x+'|'+z;look(e);e.object.position.set(x,e.y,z);}stack();},
  /** Whoever puts something down last puts it on top. Gives the place as shares. */
  drop(id){
   const e=things.get(id);if(!e?.object)return null;e.object.renderOrder=e.order=layer(.8);const {x,z}=e.object.position;e.goal='';const y=e.object.position.y;stack();
   table.animate(.16,t=>{if(!table.held(e.object))e.object.position.y=y+(e.y-y)*t*t;}).then(()=>{if(!table.closed()){table.sound.hit(.35,false);table.sound.shake(10);}});
   return toShare(table.area(),x,z);
  },
  object:id=>things.get(id)?.object||null,
  /** Four corners on the table. */
  corners(id){
   const object=things.get(id)?.object;if(!object)return null;const {width,height}=object.geometry.parameters,k=object.scale,c=Math.cos(object.rotation.y),s=Math.sin(object.rotation.y);
   return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const x=a*width/2*k.x,z=b*height/2*k.z;return [object.position.x+x*c+z*s,object.position.y,object.position.z-x*s+z*c];});
  },
 };
}
