/** From the opacity of a cut-out picture to a clean line. The 3D table cuts the cardboard of the figures along it. */
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));
/** Edges per cell pattern (marching squares). T, B, L, R: crossing on the top, bottom, left or right side of the cell. */
const cells={1:['LB'],2:['BR'],3:['LR'],4:['RT'],5:['LB','RT'],6:['BT'],7:['LT'],8:['TL'],9:['TB'],10:['TL','BR'],11:['TR'],12:['RL'],13:['RB'],14:['BL']};
/** Leaves out points that lie closer than `tolerance` to the line. */
function thin(points,tolerance){
 if(points.length<3)return points;
 const [a,z]=[points[0],points.at(-1)],X=z[0]-a[0],Y=z[1]-a[1],length=Math.hypot(X,Y);let far=0,at=0;
 for(let i=1;i<points.length-1;i++){const [x,y]=[points[i][0]-a[0],points[i][1]-a[1]],d=length<.01?Math.hypot(x,y):Math.abs(x*Y-y*X)/length;if(d>far){far=d;at=i;}}
 return far>tolerance?[...thin(points.slice(0,at+1),tolerance).slice(0,-1),...thin(points.slice(at),tolerance)]:[a,z];
}
/**
 * `field` is the opacity from 0 to 1 on width × height points, empty all around.
 * Returns the largest contour at half opacity, simplified and rounded.
 */
export function contour(field,width,height){
 const next=new Map(),place=new Map();
 const point=(i,across)=>{
  const key=i*2+(across?0:1);
  if(!place.has(key)){const a=field[i],b=field[i+(across?1:width)],t=(.5-a)/(b-a||1),x=i%width,y=Math.floor(i/width);place.set(key,across?[x+t,y]:[x,y+t]);}
  return key;
 };
 for(let y=0;y<height-1;y++)for(let x=0;x<width-1;x++){
  const i=y*width+x,pattern=(field[i]>.5?8:0)+(field[i+1]>.5?4:0)+(field[i+width+1]>.5?2:0)+(field[i+width]>.5?1:0);
  const side={T:()=>point(i,true),B:()=>point(i+width,true),L:()=>point(i,false),R:()=>point(i+1,false)};
  for(const [from,to] of cells[pattern]||[])next.set(side[from](),side[to]());
 }
 let best=[],largest=0;
 while(next.size){
  const line=[];let key=next.keys().next().value;
  while(next.has(key)){line.push(place.get(key));const following=next.get(key);next.delete(key);key=following;}
  const area=line.reduce((sum,p,i)=>{const q=line[(i+1)%line.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
  if(area>largest){largest=area;best=line;}
 }
 if(!best.length)return [];
 const half=best.length>>1,line=[...thin(best.slice(0,half+1),.3).slice(0,-1),...thin([...best.slice(half),best[0]],.3).slice(0,-1)];
 return line.flatMap((p,i)=>{const q=line[(i+1)%line.length];return Math.hypot(q[0]-p[0],q[1]-p[1])<1.2?[[(p[0]+q[0])/2,(p[1]+q[1])/2]]:[[p[0]*.75+q[0]*.25,p[1]*.75+q[1]*.25],[p[0]*.25+q[0]*.75,p[1]*.25+q[1]*.75]];});
}
/** Outline of a picture in its own pixels, optionally `border` pixels further out. */
export function outline(picture,border=0){
 const step=4,width=Math.ceil(picture.width/step)+6,height=Math.ceil(picture.height/step)+6,canvas=document.createElement('canvas'),turns=border?20:1;canvas.width=width;canvas.height=height;
 const g=canvas.getContext('2d',{willReadFrequently:true});
 for(let i=0;i<turns;i++)g.drawImage(picture,3+Math.cos(i/turns*Math.PI*2)*border/step,3+Math.sin(i/turns*Math.PI*2)*border/step,picture.width/step,picture.height/step);
 const data=g.getImageData(0,0,width,height).data;let field=Float32Array.from({length:width*height},(_,i)=>data[i*4+3]/255);
 for(let pass=border?2:0;pass>0;pass--){
  const old=field;field=new Float32Array(width*height);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const i=y*width+x;field[i]=(old[i]*4+(old[i-1]+old[i+1]+old[i-width]+old[i+width])*2+old[i-width-1]+old[i-width+1]+old[i+width-1]+old[i+width+1])/16;}
 }
 return contour(field,width,height).map(([x,y])=>[clamp((x-3)*step,0,picture.width),clamp((y-3)*step,0,picture.height)]);
}
