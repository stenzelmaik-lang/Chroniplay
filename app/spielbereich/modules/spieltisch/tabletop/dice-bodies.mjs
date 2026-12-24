/**
 * Pen-and-paper dice: bodies, numerals, tray and physics.
 * The result is fixed before anything moves and the physics never knows it. Before the first frame the numerals are
 * turned on the body so that the side that will lie on top shows the given value. Nothing here can change a result.
 */
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const vec=(x,y,z)=>new THREE.Vector3(x,y,z),golden=(1+5**.5)/2,signs=[-1,1].flatMap(a=>[-1,1].map(b=>[a,b]));
const cube=[-1,1].flatMap(x=>signs.map(([y,z])=>[x,y,z])),c5=Math.cos(Math.PI/5),pole=1.04,belt=pole*(1-c5)/(1+c5);
const kite=[[0,0,pole],[0,0,-pole],...Array.from({length:10},(_,i)=>[Math.cos(i*Math.PI/5),Math.sin(i*Math.PI/5),belt*(i%2?1:-1)])];
const icosahedron=signs.flatMap(([a,b])=>[[0,a,b*golden],[a,b*golden,0],[b*golden,0,a]]),dodecahedron=[...cube,...signs.flatMap(([a,b])=>[[0,a/golden,b*golden],[a/golden,b*golden,0],[b*golden,0,a/golden]])];
/** All pen-and-paper dice. The game rolls W10; a new kind is one more entry. */
export const diceKinds={
 w3:{points:cube,size:.94,max:3,font:.62,bevel:.17,dark:[22,74,66],light:[92,158,138],ink:'#f3ead2'},
 w4:{points:[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],size:1.12,max:4,font:.34,bevel:.09,dark:[24,54,84],light:[104,152,184],ink:'#f6efdc'},
 w6:{points:cube,size:.94,max:6,font:.62,bevel:.17,dark:[74,8,18],light:[176,38,48],ink:'#f8ecd4'},
 w8:{points:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],size:1.02,max:8,font:.44,bevel:.1,dark:[132,70,14],light:[222,154,62],ink:'#22150a'},
 w10:{points:kite,size:1,max:10,font:.4,bevel:.09,dark:[214,196,160],light:[240,229,205],ink:'#241a12'},
 w12:{points:dodecahedron,size:1,max:12,font:.38,bevel:.11,dark:[54,32,86],light:[146,112,184],ink:'#f7eede'},
 w20:{points:icosahedron,size:1.04,max:20,font:.27,bevel:.1,dark:[14,14,17],light:[78,70,68],ink:'#e2b25e'},
 w100:{points:kite,size:1,max:10,font:.38,bevel:.09,dark:[52,60,66],light:[132,142,146],ink:'#f6efdf'},
};

/** Corner points and flat faces of a body, each face with its reading direction. */
function solid(kind){
 const longest=Math.max(...kind.points.map(p=>Math.hypot(...p))),corners=kind.points.map(p=>vec(...p).multiplyScalar(kind.size/longest)),faces=[];
 for(let i=0;i<corners.length;i++)for(let j=i+1;j<corners.length;j++)for(let k=j+1;k<corners.length;k++){
  const n=corners[j].clone().sub(corners[i]).cross(corners[k].clone().sub(corners[i]));if(n.length()<1e-4)continue;
  n.normalize();let distance=n.dot(corners[i]);if(distance<0){n.negate();distance=-distance;}
  if(corners.some(p=>p.dot(n)>distance+1e-4)||faces.some(f=>f.normal.dot(n)>.9999))continue;
  const rim=corners.map((_,q)=>q).filter(q=>corners[q].dot(n)>distance-1e-4);
  faces.push({normal:n,rim,center:rim.reduce((sum,q)=>sum.add(corners[q]),vec(0,0,0)).divideScalar(rim.length)});
 }
 for(const f of faces){
  let up;
  if(f.rim.length===4&&kind.points===kite){
   const top=f.rim.find(q=>q<2),far=f.rim.reduce((m,q)=>corners[q].distanceTo(corners[top])>corners[m].distanceTo(corners[top])?q:m,top);
   up=corners[top].clone().sub(f.center);f.at=corners[top].clone().lerp(corners[far],.63);
  }else if(f.rim.length===4){
   const next=f.rim.slice(1).sort((a,b)=>corners[a].distanceTo(corners[f.rim[0]])-corners[b].distanceTo(corners[f.rim[0]]))[0];
   up=corners[f.rim[0]].clone().add(corners[next]).multiplyScalar(.5).sub(f.center);
  }else up=corners[f.rim[0]].clone().sub(f.center);
  f.up=up.normalize();f.right=f.up.clone().cross(f.normal).normalize();f.at??=f.center;
  const angle=q=>{const p=corners[q].clone().sub(f.center);return Math.atan2(p.dot(f.up),p.dot(f.right));};f.rim.sort((a,b)=>angle(a)-angle(b));
 }
 return {corners,faces};
}
/** Opposite sides add up, as on real dice. */
function numberFaces(kind,name,faces){
 const count=faces.length,free=faces.map((_,i)=>i);let low=1,seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 while(free.length){
  const a=free.splice(Math.floor(random()*free.length),1)[0],b=free.reduce((m,q)=>faces[q].normal.dot(faces[a].normal)<faces[m].normal.dot(faces[a].normal)?q:m,free[0]);
  free.splice(free.indexOf(b),1);const swap=random()<.5;faces[a].value=swap?low:count+1-low;faces[b].value=swap?count+1-low:low;low++;
 }
 if(name==='w3')for(const f of faces)f.value=Math.min(f.value,7-f.value);
}
const bodies=new Map();
/** Body without any picture: corners, faces, hull for the physics and the readable sides. */
export function diceBody(name){
 if(bodies.has(name))return bodies.get(name);
 const kind=diceKinds[name];if(!kind)throw Error('Unbekannte Würfelart: '+name);
 const {corners,faces}=solid(kind),basis=(right,up,normal)=>new THREE.Matrix4().makeBasis(right,up,normal);
 let sides;
 if(name==='w4')sides=corners.map((p,i)=>{const normal=p.clone().normalize(),up=corners[(i+1)%4].clone();up.addScaledVector(normal,-up.dot(normal)).normalize();return {value:i+1,normal,turn:basis(up.clone().cross(normal),up,normal)};});
 else{numberFaces(kind,name,faces);sides=faces.map(f=>({value:f.value,normal:f.normal,turn:basis(f.right,f.up,f.normal)}));}
 const body={kind,corners,faces,sides,hull:new Float32Array(corners.flatMap(p=>p.toArray()))};bodies.set(name,body);return body;
}
const height=(side,...turns)=>turns.reduce((n,q)=>n.applyQuaternion(q),side.normal.clone()).y;
const topSide=(sides,...turns)=>sides.reduce((a,b)=>height(b,...turns)>height(a,...turns)?b:a);
/** Turns the numerals so that the side lying on top shows the fixed value. */
export function labelTurn(name,value,lying){
 const {sides}=diceBody(name),top=topSide(sides,lying),wanted=sides.find(s=>s.value===value);if(!wanted)throw Error('Diese Seite hat der Würfel nicht.');
 return new THREE.Quaternion().setFromRotationMatrix(top.turn.clone().multiply(wanted.turn.clone().transpose()));
}
/** The value that is really on top in this position. */
export const readTop=(name,lying,labels)=>topSide(diceBody(name).sides,labels,lying).value;

/** Marbled body with rounded edges and engraved numerals. Needs a browser. The caller disposes geometry and material. */
export function diceModel(name){
 const {kind,corners,faces}=diceBody(name),count=faces.length,columns=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/columns),px=count>12?168:count>6?224:256;
 const sheetCanvas=()=>{const c=document.createElement('canvas');c.width=columns*px;c.height=rows*px;return c;},colorCanvas=sheetCanvas(),depthCanvas=sheetCanvas(),color=colorCanvas.getContext('2d'),depth=depthCanvas.getContext('2d');
 depth.fillStyle='#fff';depth.fillRect(0,0,depthCanvas.width,depthCanvas.height);
 const reach=Math.max(...faces.flatMap(f=>f.rim.map(q=>corners[q].distanceTo(f.center))))*1.1,cells=[];
 // The marbling is soft: worked out at half size and drawn larger it looks the same and takes a quarter of the time.
 const half=px/2,marble=document.createElement('canvas');marble.width=marble.height=half;const veins=marble.getContext('2d',{willReadFrequently:true}),data=veins.createImageData(half,half);color.imageSmoothingQuality='high';
 faces.forEach((f,i)=>{
  const ox=i%columns*px,oy=Math.floor(i/columns)*px;cells[i]=[ox,oy];
  for(let y=0;y<half;y++)for(let x=0;x<half;x++){
   const a=((x+.5)/half*2-1)*reach,b=(1-(y+.5)/half*2)*reach,X=f.center.x+f.right.x*a+f.up.x*b,Y=f.center.y+f.right.y*a+f.up.y*b,Z=f.center.z+f.right.z*a+f.up.z*b;
   const q=Math.sin(X*2.6+1.7*Math.sin(Y*3.1+Z*1.3)),w=Math.sin(Y*3.4+2.1*q+1.4*Math.sin(Z*4.2+X*2)),e=Math.sin(Z*5.1+2.6*w+q);
   let m=.5+.32*w+.2*e+.05*Math.sin(X*31+Y*23+9*e);m=Math.max(0,Math.min(1,m));m=m*m*(3-2*m);
   const o=(y*half+x)*4;for(let c=0;c<3;c++)data.data[o+c]=kind.dark[c]+(kind.light[c]-kind.dark[c])*m;data.data[o+3]=255;
  }
  veins.putImageData(data,0,0);color.drawImage(marble,ox,oy,px,px);
  const write=(text,at,up)=>{
   const p=at.clone().sub(f.center),x=ox+(p.dot(f.right)/reach+1)*px/2,y=oy+(1-p.dot(f.up)/reach)*px/2,turn=Math.atan2(up.dot(f.right),up.dot(f.up)),size=kind.font/reach*px;
   for(const [g,ink] of [[color,kind.ink],[depth,'#333']]){
    g.save();g.translate(x,y);g.rotate(turn);g.font=`600 ${size*(text.length>1&&name!=='w20'&&name!=='w100'?.86:1)}px Spectral,Georgia,serif`;g.textAlign='center';g.textBaseline='middle';if(g===depth)g.filter='blur(1px)';
    g.fillStyle=ink;g.fillText(text,0,size*.05);if((text==='6'||text==='9')&&kind.max>6)g.fillRect(-size*.2,size*.42,size*.4,size*.06);g.restore();
   }
  };
  if(name==='w4')for(const q of f.rim)write(String(q+1),f.center.clone().lerp(corners[q],.48),corners[q].clone().sub(f.center).normalize());
  else write(name==='w100'?String(f.value*10-10).padStart(2,'0'):String(f.value),f.at,f.up);
 });
 const position=[],normal=[],uv=[];
 const place=(p,i)=>{const f=faces[i],q=p.clone().sub(f.center);return [(cells[i][0]+(q.dot(f.right)/reach+1)*px/2)/colorCanvas.width,1-(cells[i][1]+(1-q.dot(f.up)/reach)*px/2)/colorCanvas.height];};
 const triangle=(points,normals,i)=>{
  const n=points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])),middle=points[0].clone().add(points[1]).add(points[2]);
  for(const k of n.dot(middle)<0?[0,2,1]:[0,1,2]){position.push(...points[k].toArray());normal.push(...normals[k].toArray());uv.push(...place(points[k],i));}
 };
 const inner=faces.map(f=>f.rim.map(q=>corners[q].clone().lerp(f.center,kind.bevel)));
 faces.forEach((f,i)=>{for(let k=1;k<f.rim.length-1;k++)triangle([inner[i][0],inner[i][k],inner[i][k+1]],[f.normal,f.normal,f.normal],i);});
 const edges={};
 faces.forEach((f,i)=>f.rim.forEach((q,k)=>{
  const other=f.rim[(k+1)%f.rim.length],id=Math.min(q,other)+':'+Math.max(q,other),edge=edges[id],a=inner[i][k],b=inner[i][(k+1)%f.rim.length];
  if(!edge){edges[id]={face:f,index:i,q,a,b};return;}
  const [c,d]=edge.q===q?[a,b]:[b,a];
  triangle([edge.a,edge.b,c],[edge.face.normal,edge.face.normal,f.normal],edge.index);triangle([edge.b,d,c],[edge.face.normal,f.normal,f.normal],edge.index);
 }));
 corners.forEach((p,q)=>{
  const around=faces.map((f,i)=>({f,i,k:f.rim.indexOf(q)})).filter(x=>x.k>=0).map(x=>({f:x.f,i:x.i,p:inner[x.i][x.k]})),n=p.clone().normalize();
  const t=around[0].p.clone().addScaledVector(n,-around[0].p.dot(n)).normalize(),b=n.clone().cross(t),middle=around.reduce((sum,x)=>sum.add(x.p),vec(0,0,0)).divideScalar(around.length),angle=x=>Math.atan2(x.p.dot(b),x.p.dot(t));
  around.sort((x,y)=>angle(x)-angle(y));around.forEach((x,i)=>{const y=around[(i+1)%around.length];triangle([middle,x.p,y.p],[n,x.f.normal,y.f.normal],around[0].i);});
 });
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 const map=new THREE.CanvasTexture(colorCanvas),bumpMap=new THREE.CanvasTexture(depthCanvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=bumpMap.anisotropy=8;
 return {geometry,material:new THREE.MeshPhysicalMaterial({map,bumpMap,bumpScale:2.2,roughness:.34,clearcoat:.85,clearcoatRoughness:.16,envMapIntensity:.75})};
}

/** The tray after the owner's photo: six velvet walls, leather, decorative seam, corners closed with metal caps. */
export const trayShape={sides:6,radius:2.5,height:.92,lean:.36,turn:.12};
const {sides:SIDES,radius:FLOOR,height:WALL,lean:LEAN,turn:TURN}=trayShape,cosine=Math.cos(Math.PI/SIDES),apothem=FLOOR*cosine,toCorner=i=>vec(Math.cos(TURN+i*2*Math.PI/SIDES),0,Math.sin(TURN+i*2*Math.PI/SIDES));
function grain(size,value){
 const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),d=g.createImageData(size,size);
 for(let i=0;i<size*size;i++){const v=value(i%size,Math.floor(i/size));for(let k=0;k<3;k++)d.data[i*4+k]=v;d.data[i*4+3]=255;}
 g.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;
}
/** Builds the tray. `userData.materials` {velvet, leather, metal, thread} can be recoloured. */
export function buildTray(){
 const group=new THREE.Group();
 const pile=grain(256,(x,y)=>{const s=(a,b,p)=>Math.sin(a*Math.PI*2*x/256+b*Math.PI*2*y/256+p);return 200+9*s(2,1,1+s(1,-2,0))+7*s(-3,4,s(2,2,2))+Math.random()*38;}),hide=grain(256,()=>110+Math.random()*145);
 pile.colorSpace=THREE.SRGBColorSpace;pile.repeat.set(1.2,1.2);hide.repeat.set(5,5);
 const velvet=new THREE.MeshPhysicalMaterial({color:0x2b2370,map:pile,bumpMap:pile,bumpScale:.6,roughness:.95,sheen:1,sheenColor:new THREE.Color(0x6257cf),sheenRoughness:.42,envMapIntensity:.25,vertexColors:true,side:THREE.DoubleSide});
 const leather=new THREE.MeshStandardMaterial({color:0x171b3a,bumpMap:hide,bumpScale:.7,roughness:.5,envMapIntensity:.6,side:THREE.DoubleSide}),metal=new THREE.MeshStandardMaterial({color:0xc27a4a,metalness:1,roughness:.27,envMapIntensity:1.5}),thread=new THREE.MeshStandardMaterial({color:0x8d8ac4,roughness:.8});
 const cornerAt=(v,o=0)=>(apothem+LEAN*v+o)/cosine,add=(geometry,material)=>{const m=new THREE.Mesh(geometry,material);m.castShadow=m.receiveShadow=true;group.add(m);return m;},rise=u=>1+.13*Math.abs(2*u-1)**5;
 const wall=(i,profile)=>{
  const steps=24,pos=[],uv=[],col=[],index=[],a=toCorner(i),b=toCorner(i+1);
  profile.forEach(([out,y,shade],r)=>{for(let k=0;k<=steps;k++){
   const u=k/steps,p=a.clone().multiplyScalar((apothem+out)/cosine).lerp(b.clone().multiplyScalar((apothem+out)/cosine),u);
   pos.push(p.x,y*rise(u),p.z);uv.push(u*1.6,r*.12);const s=shade*(1-.35*Math.abs(2*u-1)**12);col.push(s,s,s);
   if(r&&k){const q=r*(steps+1)+k;index.push(q-steps-2,q-steps-1,q-1,q-steps-1,q,q-1);}
  }});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(index);g.computeVertexNormals();return g;
 };
 const inside=Array.from({length:8},(_,r)=>{const v=r/7;return [LEAN*v,WALL*v*.97,.5+.5*Math.min(1,v*2.2)];}),brim=Array.from({length:7},(_,r)=>{const t=Math.PI*r/6;return [LEAN+.055-.055*Math.cos(t),WALL*.97+.055*Math.sin(t),1];}),outside=[[LEAN+.11,WALL*.97,1],[.11,-.02,1]];
 const stitches=[],turn=new THREE.Quaternion(),matrix=new THREE.Matrix4();
 for(let i=0;i<SIDES;i++){
  add(wall(i,inside),velvet);add(wall(i,[...brim,...outside]),leather);
  const a=toCorner(i).multiplyScalar(cornerAt(.9)-.012),b=toCorner(i+1).multiplyScalar(cornerAt(.9)-.012),along=b.clone().sub(a);turn.setFromUnitVectors(vec(1,0,0),along.clone().normalize());
  for(let k=1;k<30;k++){const u=(k+.5)/31,p=a.clone().lerp(b,u);p.y=WALL*.885*rise(u);stitches.push(matrix.clone().compose(p,turn,vec(1,1,1)));}
  // Corner: folded leather, riveted outside, a metal cap on top.
  const r0=cornerAt(0),r1=cornerAt(1),t=WALL*1.12,s=new THREE.Shape();s.moveTo(r0+.03,0);s.lineTo(r1-.02,t*.96);s.quadraticCurveTo(r1+.2,t,r1+.46,t*1.16);s.quadraticCurveTo(r1+.6,t*1.16,r1+.53,t*.98);s.quadraticCurveTo(r1+.3,t*.45,r0+.3,0);s.closePath();
  const fin=new THREE.ExtrudeGeometry(s,{depth:.1,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:3,curveSegments:10});fin.translate(0,0,-.05);const fold=add(fin,leather);fold.rotation.y=-(TURN+i*2*Math.PI/SIDES);
  const part=(g,x,y,z,rx=0,rz=0)=>{const m=add(g,metal);m.position.set(x,y,z);m.rotation.set(rx,0,rz);fold.add(m);};
  for(const z of [-1,1]){part(new THREE.CylinderGeometry(.115,.13,.035,28),r1+.16,t*.74,z*.095,z*Math.PI/2);part(new THREE.SphereGeometry(.075,20,10,0,7,0,Math.PI/2),r1+.16,t*.74,z*.108,z*Math.PI/2);}
  const cap=new THREE.Shape();cap.absarc(0,0,.13,0,Math.PI);cap.lineTo(-.13,-.2);cap.lineTo(.13,-.2);cap.closePath();
  const capBody=new THREE.ExtrudeGeometry(cap,{depth:.2,bevelEnabled:true,bevelSize:.02,bevelThickness:.02,bevelSegments:3});capBody.translate(0,0,-.1);capBody.rotateY(Math.PI/2);part(capBody,r1+.02,t*.93,0,0,.1);
 }
 const seam=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.011,.055,3,6).rotateZ(Math.PI/2),thread,stitches.length);stitches.forEach((m,i)=>seam.setMatrixAt(i,m));
 const floorShape=new THREE.Shape(Array.from({length:SIDES},(_,i)=>{const p=toCorner(i).multiplyScalar(FLOOR*1.004);return new THREE.Vector2(p.x,-p.z);})),floor=new THREE.ShapeGeometry(floorShape,1).rotateX(-Math.PI/2),n=floor.attributes.position.count,floorUv=floor.attributes.uv;
 floor.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(n*3).fill(.86),3));for(let i=0;i<n;i++)floorUv.setXY(i,floorUv.getX(i)*.42,floorUv.getY(i)*.42);
 add(floor,velvet).position.y=.012;
 // Some fifty parts become three: one draw call per material.
 group.updateMatrixWorld(true);const byMaterial=new Map([[velvet,[]],[leather,[]],[metal,[]]]);
 group.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.clone().applyMatrix4(o.matrixWorld);for(const k of Object.keys(g.attributes))if(!['position','normal','uv',...(o.material===velvet?['color']:[])].includes(k))g.deleteAttribute(k);byMaterial.get(o.material).push(g.index?g.toNonIndexed():g);o.geometry.dispose();});
 const done=new THREE.Group();for(const [material,parts] of byMaterial){const m=new THREE.Mesh(mergeGeometries(parts),material);m.castShadow=m.receiveShadow=true;done.add(m);for(const g of parts)g.dispose();}
 done.add(seam);done.userData.materials={velvet,leather,metal,thread};return done;
}

/** Physics: one run in advance, afterwards only playback. Same seed, same motion, in every window. */
let engine,loading;
export const initPhysics=()=>loading??=import('@dimforge/rapier3d-compat').then(async m=>{engine=m.default;await engine.init();}).catch(error=>{loading=undefined;throw error;}); // a dropped line must not spoil the next throw
export const dieRadius=count=>count<=5?.46:count<=8?.41:count<=12?.35:count<=16?.31:.28;
export const randomFrom=seed=>{let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
/** One number out of the shared animation seed of a roll, so every window moves the dice alike. */
export const seedOf=parts=>[...parts].reduce((hash,n)=>Math.imul(hash^(n>>>0),16777619)>>>0,2166136261)||1;
/** How the dice lie in the hollow hand: distance to the middle and turn. */
export function handful(count,seed){
 const random=randomFrom(seed^0x5bd1e995),gap=dieRadius(count)*1.93,layer=count<=1?1:count<=3?3:count<=4?4:7;
 return Array.from({length:count},(_,i)=>{
  const level=Math.floor(i/layer),k=i%layer,here=Math.min(layer,count-level*layer);let x=0,z=0;
  if(layer===7){if(k){const w=(k-1)*Math.PI/3+level*.5;x=Math.cos(w)*gap;z=Math.sin(w)*gap;}}
  else if(here>1){const w=k*2*Math.PI/here+.4,r=gap/2/Math.sin(Math.PI/here);x=Math.cos(w)*r;z=Math.sin(w)*r;}
  const turn=new THREE.Quaternion(random()-.5,random()-.5,random()-.5,random()-.5).normalize();
  return {x:x+(random()-.5)*.04,y:level*gap*.96+(random()-.5)*.05,z:z+(random()-.5)*.04,turn};
 });
}
export const hand={x:0,y:2.15,z:.75};
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
/**
 * Computes a throw. `attempt` replays one particular run; without it the calmest of a few runs is taken.
 * @param {string[]} kinds
 * @param {{seed?:number,pos?:number[],vel?:number[],attempt?:number|null,signal?:AbortSignal}} [options]
 */
export async function computeThrow(kinds,{seed=1,pos=[hand.x,hand.z],vel=[0,-4.6],attempt=null,signal}={}){
 await initPhysics();const count=kinds.length,r=dieRadius(count),begun=performance.now(),start=handful(count,seed),probe=new THREE.Quaternion();let best=null;
 for(let run=attempt??0;run<(attempt===null?10:attempt+1);run++){
  if(run&&attempt===null){if(performance.now()-begun>(best.tilted?230:110))break;await pause();}
  signal?.throwIfAborted();
  const world=new engine.World({x:0,y:-30,z:0}),events=new engine.EventQueue(true),random=randomFrom(seed+run*7919),box=engine.ColliderDesc;world.timestep=1/120;world.numSolverIterations=8;
  try{
   world.createCollider(box.cuboid(6,.5,6).setTranslation(0,-.488,0).setFriction(.7).setRestitution(.22));
   for(let i=0;i<SIDES;i++){
    const a=TURN+(i+.5)*2*Math.PI/SIDES,tilt=Math.atan2(LEAN,WALL),q=new THREE.Quaternion().setFromAxisAngle(vec(0,1,0),-a).multiply(new THREE.Quaternion().setFromAxisAngle(vec(0,0,1),-tilt)),o=vec(apothem+.25,0,0).applyAxisAngle(vec(0,1,0),-a);
    world.createCollider(box.cuboid(.25,2.6,2).setTranslation(o.x,0,o.z).setRotation({x:q.x,y:q.y,z:q.z,w:q.w}).setFriction(.55).setRestitution(.25));
    const h=vec(apothem+1.05,0,0).applyAxisAngle(vec(0,1,0),-a);world.createCollider(box.cuboid(.1,4,2.2).setTranslation(h.x,4,h.z).setRotation({x:0,y:Math.sin(-a/2),z:0,w:Math.cos(-a/2)}).setRestitution(.1));
   }
   const byHandle=new Map(),dice=kinds.map((kind,i)=>{
    const h=start[i],s=.9+random()*.25;
    const b=world.createRigidBody(engine.RigidBodyDesc.dynamic().setTranslation(pos[0]+h.x,hand.y+h.y,pos[1]+h.z).setRotation({x:h.turn.x,y:h.turn.y,z:h.turn.z,w:h.turn.w})
     .setLinvel(vel[0]*s*1.25+h.x*3.2+(random()-.5),-1.5-random()*2,vel[1]*s*1.25+h.z*3.2+(random()-.5)).setAngvel({x:vel[1]*(1.4+random()*1.8)+(random()-.5)*9,y:(random()-.5)*15,z:-vel[0]*(1.4+random()*1.8)+(random()-.5)*9})
     .setAngularDamping(.3).setLinearDamping(.12).setCcdEnabled(true));
    byHandle.set(world.createCollider(box.convexHull(diceBody(kind).hull.map(v=>v*r)).setMass(.08).setFriction(.42).setRestitution(.3).setActiveEvents(engine.ActiveEvents.COLLISION_EVENTS),b).handle,i);return b;
   });
   const frames=[],sounds=[],capture=()=>{const f=new Float32Array(count*7);dice.forEach((b,i)=>{const p=b.translation(),q=b.rotation();f.set([p.x,p.y,p.z,q.x,q.y,q.z,q.w],i*7);});frames.push(f);};capture();
   // Only a die that lies flat, single and inside counts. The others get a small nudge.
   const slanted=()=>dice.map((b,i)=>{const p=b.translation(),q=b.rotation();probe.set(q.x,q.y,q.z,q.w);const up=Math.max(...diceBody(kinds[i]).sides.map(s=>height(s,probe)));return up>.985&&Math.hypot(p.x,p.z)<FLOOR&&p.y<r*1.12?-1:i;}).filter(i=>i>=0);
   let calm=0,nudges=0,tilted=[],breath=performance.now();
   for(let step=1;step<1300;step++){
    if(step%24===0&&performance.now()-breath>9){await pause();signal?.throwIfAborted();breath=performance.now();} // Weak devices keep drawing meanwhile.
    const speeds=dice.map(b=>{const v=b.linvel();return Math.hypot(v.x,v.y,v.z);});world.step(events);
    events.drainCollisionEvents((a,b,on)=>{if(!on)return;const i=byHandle.get(a)??byHandle.get(b),v=speeds[i]||0;if(v>.7)sounds.push({t:step/120,v:Math.min(1,v/9),hard:byHandle.has(a)&&byHandle.has(b)});});
    if(step%2===0)capture();
    if(step===100)for(const b of dice){b.setAngularDamping(1.6);b.setLinearDamping(1.1);}
    calm=dice.every(b=>{const l=b.linvel(),a=b.angvel();return Math.hypot(l.x,l.y,l.z)<.03&&Math.hypot(a.x,a.y,a.z)<.05;})?calm+1:0;
    if(calm<=9)continue;
    tilted=slanted();if(!tilted.length||nudges++>4)break;calm=0;
    for(const i of tilted){ // Away from the neighbours, from the rim back to the middle.
     const p=dice[i].translation(),k=Math.hypot(p.x,p.z)||1;let x=0,z=0;
     dice.forEach((b,j)=>{if(j===i)return;const o=b.translation(),X=p.x-o.x,Z=p.z-o.z,d=Math.hypot(X,Z)||.01;if(d>=r*2.7)return;x+=X/d;z+=Z/d;const v=b.linvel();b.setLinvel({x:v.x-X/d*.9,y:v.y+.4,z:v.z-Z/d*.9},true);});
     const m=k>1.35?(k-1.1)*1.5:0;x-=p.x/k*m;z-=p.z/k*m;const l=Math.hypot(x,z)||1,force=1.5+random()*.8+nudges*.3;
     dice[i].setLinvel({x:x/l*force+(random()-.5)*.6,y:2.4+random()*.8,z:z/l*force+(random()-.5)*.6},true);dice[i].setAngvel({x:(random()-.5)*13,y:(random()-.5)*8,z:(random()-.5)*13},true);
    }
   }
   tilted=slanted();const found={frames,sounds:sounds.slice(0,110),radius:r,tilted:tilted.length,nudges,attempt:run};
   if(!best||found.tilted<best.tilted||found.tilted===best.tilted&&found.frames.length<best.frames.length)best=found;
   if(!found.tilted&&found.nudges<=1)break;
  }finally{events.free();world.free();}
 }
 return best;
}
