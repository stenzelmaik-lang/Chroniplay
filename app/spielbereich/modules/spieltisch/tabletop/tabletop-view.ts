/**
 * From the stored evening to the 3D table and back. Pure functions without DOM, server or clock, so tests can check them.
 *
 * Everything that lies on the table keeps its one stored rectangle (domain/live-stage.ts). Its 3D place is only
 * calculated from it, and moving it in 3D gives a rectangle again. Nothing here is a second store.
 */
import type {TabletopCommand,TrayLook,TraySpot,TabletopView} from '@/domain/live-tabletop';
import type {Rect,Snapshot,StageObject} from '../types';

/** Shares of the free area beside the tray: 0/0 is far left, 1/1 is near right. */
export type Spot={u:number;v:number};
export type Placed=Exclude<StageObject,{kind:'note'}>;
export type Figure={id:string;name:string;src:string;portrait:boolean;color:string;u:number;v:number;ring:null|'turn'|'selected';size:number};
export type Thing={id:string;kind:'note'|'photo'|'paper'|'letter'|'device'|'screen';src:string;title:string;text:string;color?:string;u:number;v:number;rotation:number;scale:number;private:boolean};

const clamp=(value:number,low:number,high:number)=>Math.min(high,Math.max(low,value));
const entry=<T>(map:Record<string,T>,key:string):T|undefined=>Object.hasOwn(map,key)?map[key]:undefined;
/** The same number for the same id on every device. */
export function idNumber(id:string){let n=2166136261;for(let i=0;i<id.length;i++)n=Math.imul(n^id.charCodeAt(i),16777619);return n>>>0;}

/* ---- Places ---- */
/** Width an object gets when it is laid down; the size in 3D is relative to it. */
const usualWidth=(o:StageObject)=>o.kind==='note'?.16:o.item?.18:o.presentation==='vision'?.38:o.media==='image'?.17:o.media==='audio'?.26:o.media==='video'?.36:.22;
const usualHeight=(o:Placed)=>o.media==='image'?.4:.6;
/** The places each kind is laid down at, given as middle of the rectangle: four by the game master (`placement` in domain/live-stage.ts), one for what a player lays back on the table (`pocketMutation` in server/live-stage.ts), twelve for shown equipment (`slot` in server/stage-item.ts). */
function usualMiddles(o:StageObject):[number,number][]{
 if(o.kind==='note')return [[.26,.315]];
 if(o.item)return Array.from({length:12},(_,n)=>[.29+n%4*.19,.44+Math.floor(n/4)*.08]);
 const laidBack:[number,number]=[.5,.46];if(o.presentation)return [laidBack];
 return [laidBack,...[0,.035,.07,.105].map<[number,number]>(s=>o.media==='image'?[.125+s,.28+s]:o.media==='video'?[.45+s,.31]:[.79+s/2,.36+s])];
}
/** Nobody has moved, sized or turned this object since it was laid down. */
export function unarranged(o:StageObject):boolean{
 if(o.rect.r)return false;const x=o.rect.x+o.rect.w/2,y=o.rect.y+o.rect.h/2;
 return usualMiddles(o).some(([mx,my])=>Math.abs(mx-x)<.0004&&Math.abs(my-y)<.0004);
}
/*
 * On the flat stage new objects lie almost on top of each other. Here everything nobody has arranged yet gets a seat
 * of its own. First come the front four; which of them an object prefers follows from its id alone. Then come the others
 * in turn. Things keep to the front, where they may overlap a little: further back a full round of figures stands on them.
 */
type Seats=readonly (readonly [number,number])[];
const seats:Record<'people'|'things'|'notes',Seats>={
 people:[[.5,.27],[.3,.25],[.7,.25],[.9,.29],[.1,.27],[.4,.04],[.6,.04],[.8,.05],[.2,.05],[1,.08]],
 things:[[.5,.97],[.7,.95],[.31,.97],[.9,.95],[.6,.8],[.4,.81],[.8,.8],[.2,.82]],
 notes:[[.9,.73],[.7,.75],[.5,.74],[.3,.75],[.1,.74],[.99,.4],[.6,.98],[.8,.99]],
};
/** Seats of the player figures once something is on the table: a half circle in the middle, game characters behind it, papers in front. */
const circle=[[.4,.58],[.6,.58],[.2,.53],[.8,.53],[.02,.46]] as const;
const kindOf=(o:StageObject)=>o.kind==='note'?'notes':o.kind==='npc'?'people':'things';
const everybodySees=(o:StageObject)=>o.visibility==='group'&&(o.kind==='note'||!o.recipients);
/**
 * A scene runs, or this viewer sees something on the table. Until then the figures wait at the front edge (seatSpot in
 * domain/live-tabletop.ts). They leave it for every paper, also for one only some see: they would stand right on it.
 */
export const played=(s:{stageSceneId?:string|null;backdrop?:unknown;objects:readonly StageObject[]})=>!!(s.stageSceneId||s.backdrop)||s.objects.length>0;
/** The same table once it is in play: figures nobody has moved step into the middle. Every device calculates the same middle; nothing is stored. */
export function inPlay(table:TabletopView):TabletopView{
 const middle=(seat:number)=>{const [u,v]=table.seats>circle.length?[.03+seat*.94/(table.seats-1),.52+(seat%2)*.08]:circle[seat]||circle[0];return {u,v};};
 return {...table,figures:Object.fromEntries(Object.entries(table.figures).map(([id,figure])=>[id,figure.moved?figure:{...figure,...middle(Math.max(0,figure.seat))}]))};
}
/** The stored place as shares. Left edge, right edge, top and bottom of the stage are the edges of the free area, for every size. */
export function storedSpot({x,y,w,h}:Rect):Spot{return {u:w<1?clamp(x/(1-w),0,1):.5,v:h<1?clamp(y/(1-h),0,1):.5};}
/**
 * A place for every object. Objects the whole round sees are handled first and only among themselves, so they lie at
 * the same place for everybody, also when the game master has more on the table. An arranged object keeps its seat
 * reserved: moving one thing never pushes another.
 */
export function objectSpots(objects:readonly StageObject[]):Map<string,Spot>{
 const spots=new Map<string,Spot>(),taken={people:new Set<number>(),things:new Set<number>(),notes:new Set<number>()};
 for(const o of [...objects.filter(everybodySees),...objects.filter(o=>!everybodySees(o))]){
  const kind=kindOf(o),list=seats[kind],used=taken[kind],n=idNumber(o.id);
  const free=list.map((_,i)=>i<4?(n+i)%4:i).find(i=>!used.has(i));if(free!==undefined)used.add(free);
  if(!unarranged(o)){spots.set(o.id,storedSpot(o.rect));continue;}
  if(free!==undefined){const [u,v]=list[free];spots.set(o.id,{u,v});continue;}
  const [u,v]=list[n%list.length];spots.set(o.id,{u:clamp(u+(n%7-3)*.012,0,1),v:clamp(v+(n%5-2)*.014,0,1)}); // more things than seats
 }
 return spots;
}
/** The rectangle that belongs to a place in 3D. Size and tilt stay unless they are changed as well. */
export function rectAt(rect:Rect,spot:Spot,change:{w?:number;h?:number;r?:number}={}):Rect{
 const w=clamp(change.w??rect.w,.1,.65),h=clamp(change.h??rect.h,.13,.85),tilt=change.r??rect.r;
 const x=clamp(spot.u,0,1)*(1-w),y=clamp(spot.v,0,1)*(1-h);
 return {x,y,w,h,...(tilt===undefined?{}:{r:clamp(Math.round(tilt*10)/10,-40,40)})};
}

/**
 * Answers to commands carry neither the places nor the pictures of the scenes; both only come when the table is asked for.
 * What is known stays until then.
 */
export function withKnownTable(next:Snapshot,before:Snapshot|null):Snapshot{
 if(next.tabletop||!before?.tabletop)return next;
 const known=new Map([...before.scenes,...before.moreScenes||[]].map(s=>[s.id,s.image])),pictured=<T extends {id:string;image:string}>(list:T[])=>list.map(s=>s.image?s:{...s,image:known.get(s.id)||''});
 return {...next,tabletop:before.tabletop,...next.catalogIncluded?{scenes:pictured(next.scenes),...next.moreScenes?{moreScenes:pictured(next.moreScenes)}:{}}:{}};
}

/* ---- Tilt and size ---- */
/** Things nobody turned lie as things lie on a table: not quite straight. Degrees. */
const looseness=(o:StageObject)=>o.kind==='note'?4:o.presentation||o.media==='image'?5:o.media==='video'||o.item?2.5:3;
export const tiltOf=(o:StageObject,rect:Rect=o.rect)=>rect.r??Math.round((idNumber(o.id)%1000/999-.5)*20*looseness(o))/10;
export const figureSize=(o:Placed,rect:Rect=o.rect)=>clamp(rect.h/usualHeight(o),.5,1.6);
export const thingScale=(o:StageObject,rect:Rect=o.rect)=>o.kind==='note'?1:clamp(rect.w/usualWidth(o),.6,2);

/* ---- Colours ---- */
/** Everybody sees the same colour at the same person: it follows the seat, which is the same for all. */
export const seatColors=['#c9635c','#5a9a78','#7285c9','#c99a4a','#9a6bb5','#4d9ea8','#b8688f','#8f9a4e'] as const;
export const guestColor='#b9b2a2';
export const seatColor=(seat:number)=>seat<0?guestColor:seatColors[seat%seatColors.length];

export const clothNames:Record<string,string>={violett:'Violett',burgund:'Burgund',wald:'Waldgrün',nacht:'Mitternachtsblau',petrol:'Petrol',cognac:'Cognac',schiefer:'Schiefer',schwarz:'Schwarz'};
export const metalNames:Record<string,string>={kupfer:'Kupfer',messing:'Messing',nickel:'Nickel',stahl:'Schwarzstahl'};
const cloths:Record<string,[string,string]>={violett:['#2b2370','#6257cf'],burgund:['#5c0f20','#cf4a5e'],wald:['#0d3b28','#46a37a'],nacht:['#0b2148','#4a7ccc'],petrol:['#063b42','#3aa3ad'],cognac:['#6a3411','#d9935a'],schiefer:['#343a41','#96a1ad'],schwarz:['#101013','#62626e']};
export const metalTones:Record<string,string>={kupfer:'#c27a4a',messing:'#cfa347',nickel:'#c3c8ce',stahl:'#4c5157'};
const parts=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),hex=(list:number[])=>'#'+list.map(x=>Math.round(clamp(x,0,255)).toString(16).padStart(2,'0')).join('');
const mix=(a:string,b:string,t:number)=>{const y=parts(b);return hex(parts(a).map((v,i)=>v+(y[i]-v)*t));};
/** All tones of a tray from one choice. An own colour is darkened to velvet; leather and thread follow it. */
export function trayTones(look:TrayLook){
 let [base,sheen]=entry(cloths,look.cloth)||cloths.violett;
 if(/^#[0-9a-f]{6}$/i.test(look.cloth)){const own=parts(look.cloth),most=Math.max(...own,1),bright=own.map(x=>x/most*255);base=hex(bright.map(x=>x*Math.min(.46,most/255*.62)));sheen=mix(hex(bright.map(x=>x*.8)),'#ffffff',.12);}
 return {base,sheen,leather:mix(mix(base,'#15161c',.58),sheen,.06),thread:mix(sheen,'#e6e0f0',.38),metal:entry(metalTones,look.metal)||metalTones.kupfer};
}

/* ---- What lies on the table ---- */
export type ThingSources={
 viewer:string;
 /** Session-authorized address of an object's picture; `extra` adds the page or state. */
 asset:(id:string,extra?:string)=>string;
 plain:(richText:string)=>string;
 /** Personal: this viewer has already opened the material. */
 opened:(id:string)=>boolean;
};
/** Changes with every new version of the original, so an old picture never stays on the table. */
const version=(o:Placed)=>[o.sourceVersion,o.sourceToken?.slice(0,12),o.documentRevision,o.sourceFileId].filter(Boolean).join('-');
const short=(text:string,length=420)=>text.length>length?text.slice(0,length).trimEnd()+' …':text;
/** Address of the picture an object shows while it lies closed on the table; empty when it is written or drawn. */
export function thingPicture(o:Placed,{asset,opened}:Pick<ThingSources,'asset'|'opened'>):string{
 const v=version(o),own=(extra='')=>asset(o.id,extra+(v?'&v='+encodeURIComponent(v):''));
 if(o.item)return o.item.assetPath||(o.media==='image'?own():'');
 if(o.presentation)return o.presentation==='vision'?'/images/personal-delivery/mist-v2.webp':'/images/personal-delivery/envelope-v2.webp';
 const m=o.material;
 if(m){
  const state=(m.effect.afterClose==='open'&&opened(o.id)&&m.states.find(s=>s.key==='open'))||m.states.find(s=>s.key==='closed');
  if(m.type!=='image'&&state)return own('&state='+encodeURIComponent(state.key));
  if(m.type!=='image')return '';
 }
 if(o.pages?.length)return own('&page=0');
 return o.media==='image'?own():'';
}
/** Everything except people and the audio player, which keeps its own device in the interface. */
export function thingOf(o:StageObject,spot:Spot,rect:Rect,sources:ThingSources):Thing{
 const place={id:o.id,title:o.title,u:spot.u,v:spot.v,rotation:tiltOf(o,rect)*Math.PI/180,scale:thingScale(o,rect)};
 if(o.kind==='note')return {...place,kind:'note',src:'',text:short(o.content.trim()||'…',240),color:o.color||'gelb',private:o.visibility==='private'&&o.ownerId!==sources.viewer};
 const src=thingPicture(o,sources),film=o.media==='video'||o.material?.type==='video';
 const text=o.presentation?'':o.pages&&o.pages.length>1?o.pages.length+' Seiten':short(sources.plain(o.documentContent||'').trim()||'Zum Lesen antippen');
 return {...place,kind:o.presentation==='letter'?'letter':o.media==='image'&&!o.item&&(!o.material||o.material.type==='image')?'photo':film?src?'screen':'device':'paper',src,text,private:o.visibility==='sl'};
}

/* ---- The tray ---- */
/** Everybody has an own tray at an own place. While somebody else throws, it shows their colours. */
export function trayOf(table:Pick<TabletopView,'trays'|'tray'>,viewer:string,thrower:string|undefined,own?:Partial<TrayLook>):{spot:TraySpot;look:TrayLook}{
 const plain={cloth:'violett',metal:'kupfer'},mine={...plain,...entry(table.trays,viewer),...own};
 return {spot:table.tray,look:thrower&&thrower!==viewer?entry(table.trays,thrower)||plain:mine};
}
/** What the table will look like once the commands on their way have arrived. */
export function expectedTable(table:TabletopView,viewer:string,commands:readonly TabletopCommand[]):TabletopView{
 return commands.reduce((t,c)=>{
  if(c.action==='placeFigure'){const known=entry(t.figures,c.characterId);return known?{...t,figures:{...t.figures,[c.characterId]:{...known,u:c.u,v:c.v,moved:true}}}:t;}
  const {cloth,metal,spot}=c,look={cloth:'violett',metal:'kupfer',...entry(t.trays,viewer),...cloth?{cloth}:{},...metal?{metal}:{}};
  return {...t,trays:{...t.trays,[viewer]:look},tray:spot||t.tray,ownTray:true};
 },table);
}
