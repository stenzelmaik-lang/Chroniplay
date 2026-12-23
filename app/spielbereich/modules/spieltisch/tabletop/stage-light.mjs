/** The table as a picture under a lamp: renderer, light, surface with cross-fade and the shared sketch. */
import * as THREE from 'three';
import {clamp,sheet,sheetSize,sketchArea} from './ground.mjs';

const ease=t=>t*t*(3-2*t);
/** The lamp comes from where the picture is brightest, so shadows match the scene. */
function lampFrom(picture){
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=18;const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(picture,0,0,32,18);
 const data=g.getImageData(0,0,32,18).data,tone=[0,0,0];let sum=1e-9,x=0,z=0;
 for(let n=0;n<576;n++){const rgb=[data[n*4],data[n*4+1],data[n*4+2]],weight=((rgb[0]+rgb[1]+rgb[2])/765)**3;sum+=weight;x+=weight*(n%32)/31;z+=weight*Math.floor(n/32)/17;rgb.forEach((v,i)=>{tone[i]+=weight*v;});}
 x=(x/sum-.5)*2;z=(z/sum-.5)*2;const side=Math.abs(x)<.08?-1:Math.sign(x),most=Math.max(...tone,1e-9);
 return {position:new THREE.Vector3(side*clamp(4+Math.abs(x)*14,5,9),17,clamp(-4+z*6,-8,-3)),color:new THREE.Color(...tone.map(v=>.62+.38*v/most))};
}

/** @param {THREE.WebGLRenderer} renderer */
export function createLight(renderer,scene){
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;scene.background=new THREE.Color(0x050607);
 // Soft windows around the table, only visible as reflections on dice and metal.
 const room=new THREE.Scene(),pane=(color,strength,x,y,z,size)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size*.6),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(strength),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);room.add(m);};
 room.background=new THREE.Color(0x0b1016);pane(0xffd9ab,14,-3,6,-3,4);pane(0x86b4ff,4,6,3,-2,3);pane(0xffe7cc,3,2,4,6,4);
 const generator=new THREE.PMREMGenerator(renderer),reflections=generator.fromScene(room,.03);scene.environment=reflections.texture;scene.environmentIntensity=.55;generator.dispose();room.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
 const lamp=new THREE.SpotLight(0xffdcb2,900,60,.66,.55,2),cold=new THREE.DirectionalLight(0x7fa6e0,.5);
 lamp.position.set(-6,17,-6.5);lamp.target.position.set(1,0,.5);lamp.castShadow=true;lamp.shadow.mapSize.set(2048,2048);Object.assign(lamp.shadow.camera,{near:8,far:34});Object.assign(lamp.shadow,{bias:-.0006,normalBias:.03,radius:5});
 cold.position.set(9,8,6);scene.add(new THREE.HemisphereLight(0xbccbe0,0x2a1c12,.6),lamp,lamp.target,cold);
 return {lamp,dispose(){reflections.dispose();lamp.shadow.map?.dispose();lamp.dispose();}};
}

/** The scene picture lies on the table and fades into the dark at its edges. */
export function createSurface(scene,lamp,{animate,load}){
 const nothing=new THREE.DataTexture(new Uint8Array([11,13,15,255]),1,1);nothing.colorSpace=THREE.SRGBColorSpace;nothing.needsUpdate=true;
 const uniforms={before:{value:nothing},now:{value:nothing},mixed:{value:1},sizeBefore:{value:new THREE.Vector2(27,17)},sizeNow:{value:new THREE.Vector2(27,17)}};
 const table=new THREE.Mesh(new THREE.PlaneGeometry(70,46).rotateX(-Math.PI/2),new THREE.ShaderMaterial({toneMapped:false,uniforms,
  vertexShader:'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform sampler2D before,now;uniform float mixed;uniform vec2 sizeBefore,sizeNow;varying vec2 p;
   vec3 take(sampler2D t,vec2 size){vec2 u=(p-vec2(${sheet.x.toFixed(2)},${sheet.z.toFixed(2)}))/size+.5;vec2 q=abs(u-.5)*2.;float r=max(q.x,q.y);return texture2D(t,vec2(u.x,1.-u.y)).rgb*(1.-smoothstep(.95,1.16,r)*.97);}
   void main(){gl_FragColor=vec4(mix(take(before,sizeBefore),take(now,sizeNow),mixed),1.);
    #include <colorspace_fragment>
   }`}));
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(44,28).rotateX(-Math.PI/2),new THREE.ShadowMaterial({opacity:.62}));shadow.position.y=.004;shadow.receiveShadow=true;scene.add(table,shadow);
 let source=null,turn=0,aspect=16/9;
 return {
  /** Aspect ratio of the picture that lies on the table. */
  get aspect(){return aspect;},get source(){return source;},
  /** @param {string} src @param {'instant'|'slow'|'fade'} transition */
  async lay(src,transition){
   if(!src||src===source)return;source=src;const mine=++turn,picture=await load(src);if(mine!==turn)return;
   if(!picture){source=null;return;}
   const texture=new THREE.Texture(picture);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.MirroredRepeatWrapping;texture.anisotropy=8;texture.needsUpdate=true;
   aspect=picture.width/picture.height;const size=sheetSize(aspect),old=uniforms.before.value;uniforms.before.value=uniforms.now.value;uniforms.sizeBefore.value.copy(uniforms.sizeNow.value);uniforms.now.value=texture;uniforms.sizeNow.value.set(size.width,size.depth);
   if(old!==nothing&&old!==uniforms.before.value)old.dispose();
   const light=lampFrom(picture),from=lamp.position.clone(),tone=lamp.color.clone();uniforms.mixed.value=0;
   return animate(transition==='instant'?0:transition==='slow'?2.4:1.1,t=>{if(mine!==turn)return;const k=ease(t);uniforms.mixed.value=k;lamp.position.lerpVectors(from,light.position,k);lamp.color.lerpColors(tone,light.color,k);});
  },
  dispose(){for(const u of [uniforms.before,uniforms.now])u.value.dispose();nothing.dispose();},
 };
}

/** The shared sketch of the table, painted elsewhere, is a clear film above scene picture and papers. Figures stand in front of it.
 * The film floats a little, so it is moved towards the players until it seems to lie on the table. */
const filmHeight=.16,filmShift=filmHeight/Math.tan(57*Math.PI/180);
export function createSketch(scene){
 let film=null;
 return {
  /** @param {HTMLCanvasElement|null} canvas @param {number|null} aspect aspect ratio of the scene picture, null without one */
  show(canvas,aspect){
   if(!canvas){if(film)film.visible=false;return;}
   if(!film||film.material.map.image!==canvas){
    if(film){film.removeFromParent();film.geometry.dispose();film.material.map.dispose();film.material.dispose();}
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
    film=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));film.renderOrder=1.5;scene.add(film);
   }
   const area=sketchArea(aspect);film.position.set(area.x,filmHeight,area.z+filmShift);film.scale.set(area.width,1,area.depth);film.material.map.needsUpdate=true;film.visible=true;
  },
  hide(hidden){if(film)film.material.visible=!hidden;},
  dispose(){if(film){film.geometry.dispose();film.material.map.dispose();film.material.dispose();}},
 };
}
