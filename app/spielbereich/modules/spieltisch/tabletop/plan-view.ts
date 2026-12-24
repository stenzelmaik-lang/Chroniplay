/**
 * The table from above, for the plan in the Regie: which part it shows and where a stored place lies on it.
 * Pure numbers without DOM. Places stay the shares everybody uses (ground.mjs); the plan only draws them.
 */
import {clamp,freeArea,sheet,sheetSize,sketchArea,toShare,toTable} from './ground.mjs';
import type {Spot} from './tabletop-view';

export type Box={left:number;top:number;width:number;height:number};
/** The part of the table on the plan, as the round sees it with the dice tray at its usual side. */
const part={x:-10.5,z:-7.2,width:21,depth:11.8},area=freeArea(false,1);
/** Width : height of the plan. Depth counts less than width, exactly like the scene picture is stretched on the table. */
export const planRatio=part.width/(part.depth/sheet.stretch);
const left=(x:number)=>(x-part.x)/part.width*100,top=(z:number)=>(z-part.z)/part.depth*100;
const box=({x,z,width,depth}:{x:number;z:number;width:number;depth:number}):Box=>({left:left(x-width/2),top:top(z-depth/2),width:width/part.width*100,height:depth/part.depth*100});

/** Percent of the plan for a stored place. */
export function onPlan({u,v}:Spot):{left:number;top:number}{const [x,z]=toTable(area,u,v);return {left:left(x),top:top(z)};}
/** The stored place under a point of the plan. Beyond the free area it stays at its edge: there lies the dice tray. */
export function fromPlan(point:{left:number;top:number}):Spot{const [u,v]=toShare(area,part.x+point.left/100*part.width,part.z+point.top/100*part.depth);return {u:clamp(u,0,1),v:clamp(v,0,1)};}
/** Where the scene picture lies; the plan cuts off what is beyond its edge. */
export const picturePlace=(aspect:number)=>box({x:sheet.x,z:sheet.z,...sheetSize(aspect)});
/** Where the shared sketch lies: on the scene picture, or on the open table without one (aspect 0). */
export const sketchPlace=(aspect:number)=>box(sketchArea(aspect));
/** Six corners with this radius on the table, see trayShape in dice-bodies.mjs. */
export const trayPlace=(spot:{x:number;z:number})=>box({...spot,width:4.7,depth:4.2});

export type Nameplate={/** What fits: the whole name, or a short form as long as it stays clear who is meant. */ name:string;/** Percent of the plan the name may take. */ room:number;below:boolean;/** Pixels it moves towards the figure, so it stays on the plan; less than nothing puts it over the name beside it. */ lift:number};
/** Sizes on a plan of this width in pixels, the same as in table-plan.module.css (.piece). */
const sizes=(width:number)=>({face:clamp(width*.024+24,28,54),word:clamp(width*.0025+9.9,10.5,13)});
/**
 * Names on the plan, `width` pixels wide. Where figures stand close together the names get short and take turns above and
 * below, so everybody stays readable; the whole name is in the label, and choosing a figure shows it. Above is the usual
 * side, because papers lie in front of the figures and the next row stands there; only without room at the upper edge it is below.
 * At the front edge, where everybody starts, nothing fits below: there the second name goes over the first one.
 */
export function nameplates(figures:readonly {id:string;title:string;left:number;top:number}[],width:number):Map<string,Nameplate>{
 const plates=new Map<string,Nameplate>(),row=[...figures].sort((a,b)=>a.left-b.left||a.id.localeCompare(b.id)),{face,word}=sizes(width),height=width/planRatio;
 for(const one of row){
  const beside=row.filter(p=>p!==one&&Math.abs(p.top-one.top)<=18),near=(list:typeof row)=>list.reduce((least,p)=>Math.min(least,Math.abs(p.left-one.left)),30),crowded=beside.length>0&&near(beside)*width/100<96;
  const last=row.slice(0,row.indexOf(one)).reverse().find(p=>beside.includes(p)),short=shortName(one.title,row.map(p=>p.title));
  // Estimated height of a name and what of it would stand beyond the edge; it may cover a little of the figure instead.
  const tall=(name:string)=>Math.ceil((name.length*word*.58+14)/Math.min(130,width*.3))*word*1.18+4,missing=(name:string,edge:number)=>face/2+6+tall(name)-edge/100*height,fits=(name:string)=>missing(name,one.top)<=12;
  const name=crowded||!fits(one.title)&&fits(short)?short:one.title,beneath=last&&plates.get(last.id),turn=crowded&&!!beneath&&!beneath.below&&beneath.lift>=0;
  const below=!fits(name)||turn&&missing(name,100-one.top)<=12;
  plates.set(one.id,{name,room:0,below,lift:turn&&!below?-Math.ceil(tall(beneath.name)+2):Math.max(0,Math.ceil(missing(name,below?100-one.top:one.top)))});
 }
 // A name reaches half way to the next name at the same height, and never over the edge.
 const level=({below,lift}:Nameplate)=>below?-1:lift<0?1:0;
 for(const one of row){const plate=plates.get(one.id)!;plate.room=Math.max(0,Math.min(2*one.left-1,2*(100-one.left)-1,row.reduce((least,p)=>p===one||level(plates.get(p.id)!)!==level(plate)||Math.abs(p.top-one.top)>18?least:Math.min(least,Math.abs(p.left-one.left)),30)));}
 return plates;
}
const polite=/^(herr|frau|dr|prof|sir|lady|lord|mr|mrs|ms)\.?$/i;
/** The first word of a name, with the initial of the last one where somebody else has the same first word. Herr Schäfer is Schäfer. */
export function shortName(title:string,all:readonly string[]):string{
 const parts=(name:string)=>name.trim().split(/\s+/),words=parts(title),first=words[0]||title,last=words[words.length-1];
 if(words.length<2)return title;
 if(polite.test(first))return all.filter(other=>parts(other).includes(last)).length>1?title:last;
 return all.filter(other=>parts(other)[0]===first).length>1?first+' '+last.slice(0,1):first;
}
