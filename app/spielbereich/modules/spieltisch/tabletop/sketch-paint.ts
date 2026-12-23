/**
 * Paints the shared sketch onto a canvas, so it can lie on the 3D table as a film. Same shapes, colours and widths as
 * `Shape` in ../../board-editor.tsx; the stored elements and the editor itself stay untouched.
 */
import {arrowHead,boardBounds,boardTextLines,strokePath} from '../../../../../domain/board-editor.ts';
import type {BoardElement} from '@/domain/live-table';

/** Every change of the sketch gives another key; polling alone does not. */
export const sketchKey=(elements:readonly BoardElement[],epoch:number)=>epoch+'|'+elements.map(e=>e.id+':'+(e.revision||1)).join(',');
export const sketchWidth=2000;

/** Shapes in canvas pixels. `sx`/`sy` are pixels per board unit (1000 × 600). */
export function paintElement(g:CanvasRenderingContext2D,element:BoardElement,sx:number,sy:number,picture?:CanvasImageSource&{width:number;height:number}|null){
 const first=element.points[0],last=element.points.at(-1);if(!first||!last)return;const box=boardBounds(element),width=(element.width||4)*sy;
 g.save();g.strokeStyle=g.fillStyle=element.color;g.lineWidth=width;g.lineCap=g.lineJoin='round';
 if(element.fileId){
  if(picture?.width){const w=320*sx,h=240*sy,k=Math.min(w/picture.width,h/picture.height);g.drawImage(picture,first[0]*sx+(w-picture.width*k)/2,first[1]*sy+(h-picture.height*k)/2,picture.width*k,picture.height*k);}
 }else if(element.text){
  // Letters keep their proportions, so the text is measured in the height of the board only.
  g.translate(first[0]*sx,first[1]*sy);g.scale(sy,sy);g.fillStyle='#0a1316';g.globalAlpha=.62;g.beginPath();g.roundRect(-8,-5,box.width+16,box.height+10,5);g.fill();
  g.globalAlpha=1;g.fillStyle=element.color;g.font="20px Georgia, 'Times New Roman', serif";boardTextLines(element.text).forEach((line,i)=>g.fillText(line,0,20+i*26));
 }else if(element.shape==='rectangle')g.strokeRect(box.x*sx,box.y*sy,box.width*sx,box.height*sy);
 else if(element.shape==='ellipse'){g.beginPath();g.ellipse((box.x+box.width/2)*sx,(box.y+box.height/2)*sy,box.width/2*sx,box.height/2*sy,0,0,Math.PI*2);g.stroke();}
 else if(element.shape==='arrow'||element.shape==='line'){
  g.beginPath();g.moveTo(first[0]*sx,first[1]*sy);g.lineTo(last[0]*sx,last[1]*sy);
  if(element.shape==='arrow'){const [l,r]=arrowHead(first,last,10+width*2.2,sx,sy);g.moveTo(l[0]*sx,l[1]*sy);g.lineTo(last[0]*sx,last[1]*sy);g.lineTo(r[0]*sx,r[1]*sy);}
  g.stroke();
 }else if(element.points.length===1){g.beginPath();g.arc(first[0]*sx,first[1]*sy,Math.max(1.5,width/2),0,Math.PI*2);g.fill();}
 else{const path=new Path2D();path.addPath(new Path2D(strokePath(element.points)),new DOMMatrix([sx,0,0,sy,0,0]));g.stroke(path);}
 g.restore();
}

/** @param ratio width : depth of the sketch on the table */
export function paintSketch(canvas:HTMLCanvasElement,elements:readonly BoardElement[],ratio:number,picture:(element:BoardElement)=>(CanvasImageSource&{width:number;height:number})|null|undefined){
 const height=Math.round(sketchWidth/Math.min(4,Math.max(.5,ratio)));if(canvas.width!==sketchWidth||canvas.height!==height){canvas.width=sketchWidth;canvas.height=height;}
 const g=canvas.getContext('2d');if(!g)return;g.clearRect(0,0,canvas.width,canvas.height);
 for(const element of elements)paintElement(g,element,sketchWidth/1000,height/600,element.fileId?picture(element):null);
}
