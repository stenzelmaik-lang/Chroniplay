/** What lies and stands on the table: paper, photos, notes and cardboard figures. Builders only, without any table state. */
import * as THREE from 'three';
import {clamp} from './ground.mjs';
import {outline} from './outline.mjs';
import {silhouette} from './silhouette.mjs';

/**
 * @param {number} width @param {number} height @param {(g:CanvasRenderingContext2D,width:number,height:number)=>void} paint
 * @param {boolean} measured its outline is read afterwards: then it stays in main memory, and nobody waits for the graphics card
 */
export function painted(width,height,paint,measured=false){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;paint(canvas.getContext('2d',{willReadFrequently:measured}),width,height);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;return texture;
}
/** Removes an object and frees everything that belongs to it alone. Shared parts carry `userData.shared`. */
export function discard(object){
 object.removeFromParent();
 object.traverse(part=>{if(!part.isMesh)return;if(!part.userData.sharedShape)part.geometry.dispose();if(!part.userData.sharedSkin){part.material.map?.dispose();part.material.dispose();}});
}

/** Writes wrapped lines and returns the next free height. */
function writeText(g,text,x,y,width,lineHeight,lines){
 for(const paragraph of String(text).split('\n')){
  let line='';
  for(const word of paragraph.split(' ')){
   if(g.measureText(line+word).width>width&&line){if(lines--<=0)return y;g.fillText(line,x,y);y+=lineHeight;line='';}
   line+=word+' ';
  }
  if(line.trim()){if(lines--<=0)return y;g.fillText(line,x,y);}
  y+=paragraph.trim()?lineHeight:lineHeight*.6;
 }
 return y;
}
/** Fills the area with the picture like `object-fit:cover`. `from` 0 keeps the top, .5 the middle. */
function cover(g,picture,x,y,width,height,from=.5){const f=Math.max(width/picture.width,height/picture.height),w=width/f,h=height/f;g.drawImage(picture,(picture.width-w)/2,(picture.height-h)*from,w,h,x,y,width,height);}
function hasHoles(picture){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=24;const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(picture,0,0,24,24);
 const data=g.getImageData(0,0,24,24).data;let holes=0;for(let i=3;i<data.length;i+=4)if(data[i]<90)holes++;return holes>12;
}
/** A flat sheet, slightly curled at the corners. */
function sheet(width,depth,texture,curl,cutOut=false){
 const geometry=new THREE.PlaneGeometry(width,depth,12,12).rotateX(-Math.PI/2),p=geometry.attributes.position;
 for(let i=0;i<p.count;i++){const a=Math.max(0,p.getX(i)/width+p.getZ(i)/depth-.5),b=Math.max(0,-p.getX(i)/width-p.getZ(i)/depth-.62);p.setY(i,curl*(a*a*.8+b*b*.55));}
 geometry.computeVertexNormals();
 return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:texture,color:0xb9b4aa,roughness:.9,side:THREE.DoubleSide,envMapIntensity:.15,emissive:0xffffff,emissiveMap:texture,emissiveIntensity:.16,...(cutOut?{alphaTest:.03,transparent:true}:{})}));
}
const handwriting='"Segoe Print","Bradley Hand",cursive',serif='Spectral,Georgia,serif';
/** The six note colours of the table: edge and middle. */
const noteTones={gelb:['#f1d964','#f8e57f'],rosa:['#e9a3a8','#f2b9bd'],blau:['#9dc0dc','#b6d3ea'],gruen:['#a9cf9a','#c0dfb4'],orange:['#ecb072','#f5c48e'],lila:['#b9a3d6','#cdbbe4']};
const note=thing=>sheet(1.45,1.45,painted(300,300,(g,w,h)=>{
 const [edge,middle]=noteTones[thing.color]||noteTones.gelb,shade=g.createLinearGradient(0,0,0,h);shade.addColorStop(0,edge);shade.addColorStop(.2,middle);shade.addColorStop(1,edge);
 g.fillStyle=shade;g.fillRect(0,0,w,h);g.fillStyle='#332c18';g.font='32px '+handwriting;writeText(g,thing.text,24,62,w-44,42,6);
}),1.5);
/** Paper grain without a picture file: warm sheet, fine fibres, darker edge. */
function paperGround(g,w,h){
 const shade=g.createRadialGradient(w*.45,h*.4,w*.1,w/2,h/2,h*.75);shade.addColorStop(0,'#efe7d4');shade.addColorStop(.75,'#e2d7be');shade.addColorStop(1,'#c9b995');g.fillStyle=shade;g.fillRect(0,0,w,h);
 let seed=11;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=0;i<900;i++){g.strokeStyle=random()<.5?'#8b734811':'#fff8e61c';g.lineWidth=.6+random();const x=random()*w,y=random()*h,a=random()*Math.PI,l=6+random()*26;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();}
}
const writtenPage=thing=>sheet(2.25,2.81,painted(600,750,(g,w,h)=>{
 paperGround(g,w,h);g.fillStyle='#2b2822';g.font='600 50px '+serif;const y=writeText(g,thing.title,58,104,w-116,56,3);
 g.strokeStyle='#2b282244';g.lineWidth=2;g.beginPath();g.moveTo(58,y-24);g.lineTo(w-58,y-24);g.stroke();g.globalAlpha=.88;g.font='31px '+serif;writeText(g,thing.text,58,y+26,w-116,41,12);
}),1);
/** A closed envelope with a wax seal. What it says is only read after opening it. */
const envelope=thing=>sheet(2.5,1.66,painted(720,478,(g,w,h)=>{
 paperGround(g,w,h);g.strokeStyle='#8a734f66';g.lineWidth=3;g.beginPath();g.moveTo(8,h-8);g.lineTo(w*.43,h*.5);g.moveTo(w-8,h-8);g.lineTo(w*.57,h*.5);g.stroke();
 g.fillStyle='#00000014';g.beginPath();g.moveTo(0,0);g.lineTo(w/2,h*.64);g.lineTo(w,0);g.fill();g.fillStyle='#e9dfc9';g.beginPath();g.moveTo(0,0);g.lineTo(w/2,h*.6);g.lineTo(w,0);g.fill();g.stroke();
 const wax=g.createRadialGradient(w/2-14,h*.56-14,6,w/2,h*.56,54);wax.addColorStop(0,'#c2403c');wax.addColorStop(.6,'#8c1d20');wax.addColorStop(1,'#5a0f13');g.fillStyle=wax;g.beginPath();
 for(let i=0;i<=40;i++){const a=i/40*Math.PI*2,r=48+Math.sin(a*5)*4+Math.sin(a*3+1)*3;g[i?'lineTo':'moveTo'](w/2+Math.cos(a)*r,h*.56+Math.sin(a)*r);}
 g.fill();g.strokeStyle='#4a0c10';g.lineWidth=3;g.beginPath();g.arc(w/2,h*.56,31,0,7);g.stroke();
 g.fillStyle='#3a3226';g.textAlign='center';g.font='italic 34px '+serif;g.fillText(thing.title,w/2,h-26,w-60);
}),.35);
/** Sound and film without a picture of their own: a labelled cassette. */
const cassette=thing=>sheet(2.5,1.6,painted(720,460,(g,w,h)=>{
 g.beginPath();g.roundRect(4,4,w-8,h-8,34);g.fillStyle='#22272b';g.fill();g.lineWidth=5;g.strokeStyle='#3d464c';g.stroke();
 g.beginPath();g.roundRect(48,40,w-96,h-168,16);g.fillStyle='#e3d6b8';g.fill();g.fillStyle='#a8482f';g.fillRect(48,h-206,w-96,20);
 g.beginPath();g.roundRect(190,178,w-380,74,37);g.fillStyle='#14181b';g.fill();
 for(const x of [238,w-238]){g.beginPath();g.arc(x,215,28,0,7);g.fillStyle='#e9e2d2';g.fill();g.beginPath();g.arc(x,215,12,0,7);g.fillStyle='#14181b';g.fill();}
 g.fillStyle='#2c2418';g.font='600 42px '+serif;writeText(g,thing.title,78,104,w-156,46,1);
 g.beginPath();g.moveTo(170,h-8);g.lineTo(210,h-94);g.lineTo(w-210,h-94);g.lineTo(w-170,h-8);g.fillStyle='#2c3338';g.fill();
}),0,true);
/** A film in its own housing: dark glass shows through the window of the frame, a play sign lies on top. */
function screen(g,w,h,picture,title){
 const glass=g.createLinearGradient(0,0,w,h);glass.addColorStop(0,'#26323a');glass.addColorStop(.45,'#10171b');glass.addColorStop(1,'#070a0c');g.beginPath();g.roundRect(w*.06,h*.07,w*.88,h*.86,w*.04);g.fillStyle=glass;g.fill();
 g.drawImage(picture,0,0,w,h);const r=Math.min(w,h)*.13;g.beginPath();g.arc(w/2,h*.46,r,0,7);g.fillStyle='#e4a778';g.fill();
 g.beginPath();g.moveTo(w/2-r*.34,h*.46-r*.5);g.lineTo(w/2+r*.56,h*.46);g.lineTo(w/2-r*.34,h*.46+r*.5);g.fillStyle='#1d110a';g.fill();
 g.textAlign='center';g.font='600 '+Math.round(h*.066)+'px '+serif;g.lineWidth=h*.02;g.strokeStyle='#070a0ccc';g.strokeText(title,w/2,h*.76,w*.72);g.fillStyle='#ece5d8';g.fillText(title,w/2,h*.76,w*.72);
}
const fit=(picture,edge)=>Math.min(1,edge/Math.max(picture.width,picture.height));
/** Builds what a thing looks like. `load` gives a decoded picture or null. */
export async function buildThing(thing,load){
 if(thing.kind==='note')return note(thing);
 const picture=thing.src?await load(thing.src):null;
 if(picture){
  const aspect=picture.width/picture.height;
  if(thing.kind==='screen'){const depth=aspect>1.07?2.9/aspect:2.7,f=fit(picture,900);return sheet(depth*aspect,depth,painted(Math.max(1,Math.round(picture.width*f)),Math.max(1,Math.round(picture.height*f)),(g,w,h)=>screen(g,w,h,picture,thing.title)),0,true);}
  if(hasHoles(picture)){const depth=aspect>1.2?2.9/aspect:2.7,f=fit(picture,720);return sheet(depth*aspect,depth,painted(Math.round(picture.width*f),Math.round(picture.height*f),(g,w,h)=>g.drawImage(picture,0,0,w,h)),0,true);}
  if(thing.kind==='photo'){ // like a print with a white border
   const [w,h]=aspect>1.1?[760,560]:[560,680];
   return sheet(w/265,h/265,painted(w,h,g=>{g.fillStyle='#ece6d8';g.fillRect(0,0,w,h);cover(g,picture,26,26,w-52,h-104);g.strokeStyle='#00000033';g.lineWidth=2;g.strokeRect(26,26,w-52,h-104);g.fillStyle='#332d24';g.textAlign='center';g.font='34px '+handwriting;g.fillText(thing.title,w/2,h-28,w-70);}),1);
  }
  const depth=aspect>1.07?2.9/aspect:2.7,f=fit(picture,900);return sheet(depth*aspect,depth,painted(Math.max(1,Math.round(picture.width*f)),Math.max(1,Math.round(picture.height*f)),(g,w,h)=>g.drawImage(picture,0,0,w,h)),1);
 }
 return thing.kind==='letter'?envelope(thing):thing.kind==='device'||thing.kind==='screen'?cassette(thing):writtenPage(thing);
}

/** Front, back and cut edge of a cardboard figure in one body, so one draw call. The shape is really cut out. */
function standee(line,pictureWidth,pictureHeight,height,thickness=.05){
 const width=height*pictureWidth/pictureHeight,rim=line.map(([x,y])=>new THREE.Vector2((x/pictureWidth-.5)*width,(1-y/pictureHeight)*height));if(THREE.ShapeUtils.isClockWise(rim))rim.reverse();
 const faces=THREE.ShapeUtils.triangulateShape(rim,[]),position=[],normal=[],uv=[],color=[],index=[];
 for(const [z,side,light] of [[thickness/2,1,1],[-thickness/2,-1,.5]]){
  const start=position.length/3;for(const p of rim){position.push(p.x,p.y,z);normal.push(0,0,side);uv.push(p.x/width+.5,p.y/height);color.push(light,light,light);}
  for(const [a,b,c] of faces)index.push(start+a,start+(side>0?b:c),start+(side>0?c:b));
 }
 rim.forEach((a,i)=>{
  const b=rim[(i+1)%rim.length],start=position.length/3,length=Math.hypot(b.x-a.x,b.y-a.y)||1,x=(b.y-a.y)/length,y=(a.x-b.x)/length;
  for(const [p,z] of [[a,.5],[b,.5],[b,-.5],[a,-.5]]){position.push(p.x,p.y,z*thickness);normal.push(x,y,0);uv.push(.002,.002);color.push(.62,.6,.56);}
  index.push(start,start+2,start+1,start,start+3,start+2);
 });
 const geometry=new THREE.BufferGeometry();for(const [name,data,size] of [['position',position,3],['normal',normal,3],['uv',uv,2],['color',color,3]])geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
 geometry.setIndex(index);return geometry;
}
/** The opaque part of a picture: canvas and its bounds. Null when the picture has a background. */
function freeShape(picture){
 const k=Math.min(1,900/picture.height),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(picture.width*k));canvas.height=Math.max(1,Math.round(picture.height*k));
 const g=canvas.getContext('2d',{willReadFrequently:true}),{width,height}=canvas;g.drawImage(picture,0,0,width,height);const data=g.getImageData(0,0,width,height).data;
 let x0=width,x1=0,y0=height,y1=0,full=0,all=0;for(let y=0;y<height;y+=2)for(let x=0;x<width;x+=2){all++;if(data[(y*width+x)*4+3]>60){full++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}}
 return !full||full>all*.97||x1-x0<4||y1-y0<4?null:{canvas,x0,x1,y0,y1};
}
/** A picture with a background stands in a frame, as narrow as the other figures. */
const framed=picture=>painted(Math.round(640*clamp(picture.width/picture.height,.5,.6)),640,(g,w,h)=>{
 const r=46;g.beginPath();g.roundRect(4,4,w-8,h-4,[r,r,14,14]);g.fillStyle='#ece4d2';g.fill();
 g.beginPath();g.roundRect(18,18,w-36,h-32,[r-12,r-12,8,8]);g.clip();cover(g,picture,18,18,w-36,h-32,.2);
},true);
const cream='#ece4d2';
/** Parts all figures share. Create once per table, dispose with it. */
export function figureKit(){
 const base=new THREE.CylinderGeometry(.43,.47,.1,40),baseUv=base.attributes.uv,skins=new Map();for(let i=0;i<82;i++)baseUv.setXY(i,.5,.5);
 const disc=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),glow=painted(256,256,g=>{const r=g.createRadialGradient(128,128,66,128,128,126);r.addColorStop(0,'#ffffff00');r.addColorStop(.28,'#ffffff');r.addColorStop(.42,'#ffffff');r.addColorStop(.6,'#ffffff55');r.addColorStop(1,'#ffffff00');g.fillStyle=r;g.fillRect(0,0,256,256);});
 const ring=color=>new THREE.MeshBasicMaterial({map:glow,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}),rings={turn:ring(0xffb27a),selected:ring(0xfff0dc)};
 /** The base with a coloured ring: this is how you recognise a figure from above. */
 const skin=color=>{
  if(!skins.has(color))skins.set(color,new THREE.MeshStandardMaterial({roughness:.62,envMapIntensity:.55,map:painted(192,192,g=>{
   g.fillStyle='#1b1816';g.fillRect(0,0,192,192);const circle=(r,width,style)=>{g.lineWidth=width;g.strokeStyle=style;g.beginPath();g.arc(96,96,r,0,7);g.stroke();};circle(80,15,color);circle(88,1.5,'#ffffff55');circle(71,2,'#00000088');
  })}));
  return skins.get(color);
 };
 return {
  disc,rings,
  /**
   * A cardboard figure on its base. `body` tips and turns, `group` stands on the table.
   * @param {{name:string,src:string,color:string,portrait?:boolean}} figure
   */
  async build(figure,load){
   let picture=figure.src?await load(figure.src):null;
   if(!picture){await document.fonts?.load('82px Spectral').catch(()=>undefined);picture=silhouette(figure.name,figure.color);}
   const shape=freeShape(picture);let texture,geometry,height=1.95;
   if(shape){ // cut out: a bright rim all around, as on punched cardboard
    const h=640,rim=20,scale=(h-rim*2)/(shape.y1-shape.y0),w=Math.ceil((shape.x1-shape.x0)*scale)+rim*2,cut=document.createElement('canvas');cut.width=w;cut.height=h;
    cut.getContext('2d',{willReadFrequently:true}).drawImage(shape.canvas,shape.x0,shape.y0,shape.x1-shape.x0,shape.y1-shape.y0,rim,rim,w-rim*2,h-rim*2);height=Math.min(figure.portrait?1.5:2.08,1.8*h/w); // busts are lower, animals not wider than two bases
    const line=outline(cut,13);if(line.length>2){texture=painted(w,h,g=>{g.fillStyle=cream;g.fillRect(0,0,w,h);g.drawImage(cut,0,0);});geometry=standee(line,w,h,height);}
   }
   if(!geometry){height=1.95;texture=framed(picture);geometry=standee(outline(texture.image),texture.image.width,640,height);}
   const group=new THREE.Group(),body=new THREE.Group(),foot=new THREE.Mesh(base,skin(figure.color)),halo=new THREE.Mesh(disc,rings.selected);
   const board=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:texture,vertexColors:true,roughness:.7,emissive:0xffffff,emissiveMap:texture,emissiveIntensity:.42,envMapIntensity:.2}));
   foot.position.y=.045;board.position.y=.07;board.rotation.x=-.17;for(const part of [foot,board])part.castShadow=part.receiveShadow=true;
   foot.userData={sharedShape:true,sharedSkin:true};halo.userData={sharedShape:true,sharedSkin:true};halo.scale.setScalar(1.72);halo.position.y=.02;halo.visible=false;halo.renderOrder=2;
   body.add(foot,board);group.add(body,halo);return {group,body,halo,board,foot,height};
  },
  dispose(){base.dispose();disc.dispose();glow.dispose();for(const m of Object.values(rings))m.dispose();for(const m of skins.values()){m.map.dispose();m.dispose();}},
 };
}
