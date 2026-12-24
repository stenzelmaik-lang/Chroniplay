"use client";
import {useCallback,useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type ReactNode,type Ref} from 'react';
import {EyeOff,Maximize,X} from 'lucide-react';
import type {Actor} from '@/domain/types';
import {isTablePlayer,pendingChecks} from '@/domain/live-checks';
import type {TabletopView} from '@/domain/live-tabletop';
import {richTextToPlainText} from '@/domain/location-rich-text';
import {wasOpened} from '../../material/viewer-state';
import {TableItemCard} from '../item-card';
import {checkRolls} from '../live-check-panel';
import {StickyNote} from '../sticky-note';
import type {Rect,Snapshot,StageObject} from '../types';
import type {useSharedDice} from '../use-shared-dice';
import type {createWorld} from './world.mjs';
import {paintSketch,sketchKey} from './sketch-paint';
import {figureSize,seatColor,storedSpot,thingOf,trayOf,trayTones,rectAt,type Figure,type Placed,type Spot,type Thing} from './tabletop-view';
import {ThrowCard} from './throw-card';
import {useFigurePictures} from './use-figure-pictures';
import {useTableDice,type Throwing,type World} from './use-table-dice';
import {stillTable,wantsTable3d,type TrayWish} from './view-choice';
import css from './tabletop.module.css';

/** The table without a scene picture. */
const bareTable='/spieltisch/tisch.webp';
type Person=NonNullable<Snapshot['vitals']>['round'][number];
export type Frame={left:number;top:number;width:number;height:number};
export type TabletopHandle={/** Puts dice into the own hand; the throw then runs the given command. */ take:(throwing:Throwing)=>Promise<void>;/** Looks closer: a note or item comes up from the table, a figure is brought nearer, everything else opens its reader. */ look:(id:string)=>void;/** Something is in the air right now. */ busy:()=>boolean};
type Props={
 ref?:Ref<TabletopHandle>;a:Actor;sessionId:string;snapshot:Snapshot|null;
 /** Places of figures and trays, including changes that are still on their way. */
 table:TabletopView|undefined;
 /** Everything this viewer sees on the table, and the place each object is shown at. */
 objects:readonly StageObject[];rectOf:(o:StageObject)=>Rect;
 backdrop:{src:string;transition?:'fade'|'instant'|'slow'}|null;drawing:boolean;dice:ReturnType<typeof useSharedDice>;tray:TrayWish;sound:boolean;
 selected:string;editing:string;busy:boolean;canArrange:(o:StageObject)=>boolean;
 onSelect:(id:string)=>void;onEdit:(id:string)=>void;onOpen:(o:Placed)=>void;onPerson:(person:Person)=>void;onDice:()=>void;
 /** `soon` waits a moment: the next key press may already move it further. */
 onPlace:(o:StageObject,rect:Rect,soon?:boolean)=>void;onFigure:(id:string,spot:Spot,soon?:boolean)=>void;onTray:(spot:{x:number;z:number})=>void;
 onNote:(body:Record<string,unknown>,message?:string)=>Promise<boolean>;onRemove:(o:StageObject)=>void;
 onSketchFrame:(frame:Frame|null)=>void;onRollClosed:()=>void;onUnavailable:()=>void;
};
type Scene={tray:{x:number;z:number};cloth:ReturnType<typeof trayTones>;surface:string;transition:string;fitted:boolean;figures:Figure[];things:Thing[];view:'table'|'tray'|'above';focus:string;hand:{id:string;kinds:string[];seed:number}|null;dice:boolean;canThrow:boolean;instant:boolean};
type Target={kind:string;id:string};
type Handlers=NonNullable<Parameters<typeof createWorld>[1]>;

/**
 * The evening as a 3D table. It shows the same snapshot as the flat stage and sends the same commands; only the places
 * of player figures and trays have their own command (see domain/live-tabletop.ts). Names lie over the picture as page text.
 */
export function Tabletop({ref,a,sessionId,snapshot,table,objects,rectOf,backdrop,drawing,dice,tray,sound,selected,editing,busy,canArrange,onSelect,onEdit,onOpen,onPerson,onDice,onPlace,onFigure,onTray,onNote,onRemove,onSketchFrame,onRollClosed,onUnavailable}:Props){
 const touch=useRef<HTMLDivElement>(null),host=useRef<HTMLDivElement>(null),names=useRef<HTMLDivElement>(null),/** Height the header covers at the top. */roof=useRef(0),/** Where the editor lies while drawing. */covered=useRef(''),handlers=useRef<Handlers>({});
 const [world,setWorld]=useState<World|null>(null),/** The first picture is there. */[laid,setLaid]=useState(false),[attempt,setAttempt]=useState(0),[dragging,setDragging]=useState(false),[hover,setHover]=useState(''),[zoomed,setZoomed]=useState(false),[focus,setFocus]=useState(''),[opened,setOpened]=useState(''),[aspect,setAspect]=useState(0),[dry,setDry]=useState(false);
 const throwing=useTableDice({world,dice,viewer:a.id,still:stillTable}),still=stillTable();

 /* Who and what is on the table */
 const people=useMemo(()=>(snapshot?.vitals?.round||[]).filter(p=>table&&Object.hasOwn(table.figures,p.id)),[snapshot?.vitals?.round,table]);
 const picture=useFigurePictures(sessionId,people,a.id);
 const checks=snapshot?.checks||[],rolls=snapshot?checkRolls(snapshot):[],players=new Set(snapshot?.crew.filter(isTablePlayer).map(m=>m.id));
 const asked=(p:Person)=>!!snapshot?.checksEnabled&&(a.gm?players.has(p.ownerId):p.own)&&pendingChecks(p.ownerId,checks,rolls).length>0;
 const asset=(id:string,extra='')=>'/api/live-stage/asset?sessionId='+encodeURIComponent(sessionId)+'&objectId='+encodeURIComponent(id)+extra;
 const npcs=objects.filter((o):o is Placed=>o.kind==='npc'),things=objects.filter(o=>o.kind==='note'||o.kind==='document'&&o.media!=='audio');
 const figures:Figure[]=[
  ...people.map((p):Figure=>{const {u,v,seat}=table!.figures[p.id],{src,portrait}=picture(p.id);return {id:p.id,name:p.title,src,portrait,color:seatColor(seat),u,v,ring:asked(p)?'turn':null,size:1};}),
  ...npcs.map((o):Figure=>{const rect=rectOf(o),{u,v}=storedSpot(rect);return {id:o.id,name:o.title,src:asset(o.id),portrait:false,color:seatColor(-1),u,v,ring:selected===o.id?'selected':null,size:figureSize(o,rect)};}),
 ];
 const mine=trayOf(table||{trays:{},tray:{x:6.35,z:-.6}},a.id,throwing.shown?.authorId,table?.ownTray?undefined:tray);
 const sceneKey=`${JSON.stringify({
  tray:mine.spot,cloth:trayTones(mine.look),surface:backdrop?.src||bareTable,transition:backdrop?.transition||'fade',fitted:!!backdrop,figures,
  things:things.map(o=>{const rect=rectOf(o);return thingOf(o,storedSpot(rect),rect,{viewer:a.id,asset,plain:richTextToPlainText,opened:wasOpened});}),
  view:drawing?'above':throwing.active&&!dragging?'tray':'table',focus,...throwing.scene,instant:still,
 } satisfies Scene)}`;
 const scene=useMemo(()=>JSON.parse(sceneKey) as Scene,[sceneKey]);

 /* The shared sketch lies on the table as a film */
 const board=useMemo(()=>snapshot?.board||[],[snapshot?.board]),boardKey=sketchKey(board,snapshot?.boardEpoch||0),[film,setFilm]=useState<{canvas:HTMLCanvasElement;revision:number}|null>(null),photos=useRef(new Map<string,HTMLImageElement>()),paper=useRef<HTMLCanvasElement|null>(null);
 useEffect(()=>{
  let live=true;if(!board.length||!world){queueMicrotask(()=>{if(live)setFilm(null);});return()=>{live=false;};}
  const paint=()=>{
   if(!live)return;const canvas=paper.current??=window.document.createElement('canvas'),{width,height}=world.sketchSize();
   paintSketch(canvas,board,width/height,element=>{const known=photos.current.get(element.id);if(known)return known.complete&&known.naturalWidth?known:null;const image=new Image();image.onload=()=>{if(live)paint();};image.src='/api/live-table/media?sessionId='+encodeURIComponent(sessionId)+'&elementId='+encodeURIComponent(element.id);photos.current.set(element.id,image);return null;});
   setFilm(old=>({canvas,revision:(old?.revision||0)+1}));
  };
  queueMicrotask(paint);return()=>{live=false;};
 },[boardKey,world,aspect,scene.fitted,sessionId]); // eslint-disable-line react-hooks/exhaustive-deps -- `boardKey` names every change; polling alone gives a new list with the same content.

 useEffect(()=>{world?.set({...scene,sketch:film?{...film,fitted:scene.fitted}:null});},[world,scene,film]);
 useEffect(()=>{world?.sound.mute(!sound);},[world,sound]);

 /* The 3D engine comes on its own, so the table is readable before it. If the device takes the picture away twice, the flat stage takes over. */
 const lost=useRef(0);
 useEffect(()=>{
  let live=true,made:World|null=null;const on=(name:keyof Handlers)=>(...values:unknown[])=>(handlers.current?.[name] as ((...v:unknown[])=>unknown)|undefined)?.(...values);
  void import('./world.mjs').then(m=>{
   if(!live||!host.current||!touch.current)return;
   made=m.createWorld(host.current,{frame:on('frame'),throw:on('throw'),tap:on('tap'),empty:on('empty'),hover:on('hover'),canMove:(kind,id)=>!!on('canMove')(kind,id),moved:on('moved'),trayMoved:on('trayMoved'),drag:on('drag'),surface:on('surface'),lost:on('lost')},{still:stillTable,surface:touch.current,software:wantsTable3d()});
   setWorld(made);
  }).catch(()=>{if(live)onUnavailable();});
  return()=>{live=false;setWorld(null);setLaid(false);made?.dispose();};
 },[attempt]); // eslint-disable-line react-hooks/exhaustive-deps -- One world per attempt; everything else reaches it through `set` and `handlers`.
 useEffect(()=>{if(laid)return;const timer=setTimeout(()=>setDry(true),700);return()=>{clearTimeout(timer);setDry(false);};},[laid]);

 /* What hands do */
 const person=(id:string)=>people.find(p=>p.id===id),object=(id:string)=>objects.find(o=>o.id===id);
 const mayMove=(id:string)=>{const p=person(id);if(p)return !!table?.readable&&(a.gm||p.own);const o=object(id);return !!o&&canArrange(o)&&editing!==id;};
 const look=(id:string)=>{
  const o=object(id);if(!o)return;
  if(o.kind==='npc')setFocus(old=>old===id?'':id);else if(o.kind==='note'||o.item)setOpened(id);else onOpen(o);
 };
 const tap=({kind,id}:Target)=>{
  if(kind==='tray'){if(!throwing.active)onDice();return;}
  const p=person(id);if(p){setFocus('');onPerson(p);return;}
  // Whoever may arrange something picks it first; the second tap looks closer. Everybody else looks at once.
  const o=object(id);if(!o)return;if(o.kind==='note')onSelect(id);else if(canArrange(o)&&selected!==id){onSelect(id);return;}
  look(id);
 };
 useImperativeHandle(ref,()=>({take:throwing.take,look,busy:()=>!!world?.dragging()}));
 const step=(event:KeyboardEvent,id:string)=>{
  if(!mayMove(id))return;const d=event.shiftKey?.05:.012,p=person(id),o=object(id),move=({ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,-d],ArrowDown:[0,d]} as Record<string,number[]>)[event.key];
  if(p){if(!move)return;event.preventDefault();const {u,v}=table!.figures[id];onFigure(id,{u:u+move[0],v:v+move[1]},true);return;}
  if(!o)return;const rect=rectOf(o),spot=storedSpot(rect),size=o.kind==='note'?0:event.key==='+'||event.key==='='?.025:event.key==='-'?-.025:0,turn=o.kind==='note'?0:event.key===']'?5:event.key==='['?-5:0;
  if(!move&&!size&&!turn)return;event.preventDefault();
  onPlace(o,rectAt(rect,{u:spot.u+(move?.[0]||0),v:spot.v+(move?.[1]||0)},{...size?{w:rect.w+size,h:rect.h+size}:{},...turn?{r:(rect.r||0)+turn}:{}}),true);
 };
 /** Names and frames follow their figure or thing on the screen. A name wraps before it reaches the name beside it and never hides behind the header. Where figures stand too close for any name, most names go. */
 const follow=()=>{
  const list=names.current;if(!list||!world)return;const standing:{el:HTMLElement;x:number;y:number}[]=[];
  for(const el of list.children){
   if(!(el instanceof HTMLElement))continue;const {plate,id}=el.dataset,box=plate==='figure'?world.figureBox(id):world.thingBox(id);el.style.visibility=box?'':'hidden';if(!box)continue;
   el.style.transform=`translate(${Math.round(box.x*2)/2}px,${Math.round(box.y*2)/2}px)`;el.style.width=Math.round(box.width)+'px';el.style.height=Math.round(box.height)+'px';
   const below=box.y<roof.current+40;el.toggleAttribute('data-below',below);
   if(plate==='figure'&&el.firstElementChild)standing.push({el,x:box.x+box.width/2,y:el.dataset.object&&!below?box.y:box.y+box.height});
  }
  for(const one of standing){
   const near=standing.reduce((room,other)=>other===one||Math.abs(other.y-one.y)>42?room:Math.min(room,Math.abs(other.x-one.x)-8),200);
   one.el.style.setProperty('--room',Math.max(62,Math.round(near))+'px');one.el.toggleAttribute('data-tight',near<34);
  }
 };
 /** While drawing, the editor lies exactly over the sketch, also after the window or the interface around it has changed. */
 const cover=()=>{
  const box=host.current?.getBoundingClientRect();if(!world||!box)return;const {left,top,width,height}=world.sketchFrame(),next={left:box.left+left,top:box.top+top,width,height},key=Object.values(next).map(n=>Math.round(n*2)).join('|');
  if(key===covered.current)return;covered.current=key;onSketchFrame(next);
 };
 useLayoutEffect(()=>{
  handlers.current={
   frame:()=>{if(!laid)setLaid(true);follow();if(drawing)cover();if(world&&world.zoomed!==zoomed)setZoomed(world.zoomed);},
   throw:motion=>throwing.throwNow(motion as Parameters<typeof throwing.throwNow>[0]),tap,
   empty:()=>{setFocus('');setOpened('');onSelect('');},hover:target=>setHover((target as Target|null)?.id||''),canMove:(kind,id)=>kind==='tray'?!throwing.active:mayMove(id),
   moved:(_kind,id,u,v)=>{if(person(id)){onFigure(id,{u,v});return;}const o=object(id);if(o)onPlace(o,rectAt(rectOf(o),{u,v}));},trayMoved:onTray,
   drag:active=>{setDragging(active);if(active)setHover('');},surface:shape=>setAspect(shape),
   lost:()=>{if(++lost.current>1)onUnavailable();else setTimeout(()=>setAttempt(n=>n+1),400);},
  };
  follow();
 });

 /* The camera keeps clear of what the interface covers, and so do the small devices in the lower right corner */
 const measured=useRef<()=>void>(()=>{}),covers=useRef<{watch:ResizeObserver;known:WeakSet<Element>}|null>(null),due=useRef(0),fitted=useRef<World|null>(null);
 /** Once per frame is enough, however often something changes in between: every look makes the browser lay out the page. */
 const remeasure=useCallback(()=>{due.current||=requestAnimationFrame(()=>{due.current=0;measured.current();});},[]);
 useEffect(()=>()=>{covers.current?.watch.disconnect();covers.current=null;cancelAnimationFrame(due.current);due.current=0;},[]);
 useEffect(()=>{
  const root=touch.current?.closest<HTMLElement>('[data-view="tabletop"]');if(!world||!root)return;
  window.addEventListener('resize',remeasure);root.addEventListener('transitionend',remeasure);root.addEventListener('animationend',remeasure);
  return()=>{window.removeEventListener('resize',remeasure);root.removeEventListener('transitionend',remeasure);root.removeEventListener('animationend',remeasure);};
 },[world,remeasure]);
 useLayoutEffect(()=>{
  const surface=touch.current,root=surface?.closest<HTMLElement>('[data-view="tabletop"]');if(!world||!surface||!root)return;
  const measure=()=>{
   const all=surface.getBoundingClientRect(),margin={left:0,right:0,top:0,bottom:0},rules=getComputedStyle(root),corner=all.right-(parseFloat(rules.getPropertyValue('--tt-right'))||0)-(parseFloat(rules.getPropertyValue('--tt-corner'))||0);let floor=0;if(!all.width)return;
   // The own condition at the bottom left covers no part of the table that matters, except when the dice tray comes close.
   for(const el of root.querySelectorAll<HTMLElement>(scene.view==='tray'&&all.width>760?'[data-cover],[data-side="body"]':'[data-cover]')){
    const r=el.getBoundingClientRect(),side=(el.dataset.cover||'left') as keyof typeof margin;if(!r.width||!r.height)continue;
    if(side==='bottom'&&r.right>corner)floor=Math.max(floor,Math.round(all.bottom-r.top));
    const covered=side==='left'?r.right-all.left:side==='right'?all.right-r.left:side==='top'?r.bottom-all.top:all.bottom-r.top,most=side==='left'||side==='right'?all.width*.55:all.height*.62;
    if(covered>0&&covered<=most)margin[side]=Math.max(margin[side],Math.round(covered));
   }
   const pills=root.querySelector<HTMLElement>('[data-side=pressure]')?.getBoundingClientRect(),row=pills?.height?Math.max(0,Math.round(pills.bottom-all.top)-margin.top):0; // they may have a line of their own below the header
   roof.current=margin.top+(root.dataset.header?58:0);world.margins({...margin,row});
   root.style.setProperty('--tt-floor',floor+'px');root.toggleAttribute('data-raised',floor>0);
  };
  measured.current=measure;const sizes=covers.current??={watch:new ResizeObserver(()=>measured.current()),known:new WeakSet()};
  for(const el of root.querySelectorAll('[data-cover]'))if(!sizes.known.has(el)){sizes.known.add(el);sizes.watch.observe(el);}
  if(fitted.current===world)remeasure();else{fitted.current=world;measure();} // a new table begins with the right view
 });

 /* While drawing, the camera looks straight down at once instead of travelling there */
 useEffect(()=>{
  covered.current='';if(!drawing||!world){queueMicrotask(()=>onSketchFrame(null));return;}
  const place=()=>{world.jump();cover();};
  const first=requestAnimationFrame(place);window.addEventListener('resize',place);return()=>{cancelAnimationFrame(first);window.removeEventListener('resize',place);};
 },[drawing,world,aspect,scene.fitted]); // eslint-disable-line react-hooks/exhaustive-deps -- `onSketchFrame` only stores the box.

 const closeRoll=()=>{throwing.close();onRollClosed();};
 const open=object(editing||opened),shut=()=>setOpened('');
 useEffect(()=>{
  if(!open||editing)return;const escape=(event:globalThis.KeyboardEvent)=>{if(event.key!=='Escape'||event.defaultPrevented||window.document.querySelector('dialog[open]'))return;event.preventDefault();event.stopPropagation();shut();};
  window.document.addEventListener('keydown',escape);return()=>window.document.removeEventListener('keydown',escape);
 });
 const plate=(id:string,kind:'figure'|'thing',label:string,shown:ReactNode,extra:Record<string,unknown>={})=><button type="button" key={id} className={css.plate} data-plate={kind} data-id={id} data-selected={selected===id||undefined} data-hover={hover===id||undefined} aria-label={label+(mayMove(id)?kind==='figure'&&person(id)?': Pfeiltasten verschieben die Figur':': Pfeiltasten verschieben, + und − ändern die Größe, [ und ] drehen':'')} onClick={event=>{if(event.detail===0)tap({kind,id});}} onKeyDown={event=>step(event,id)} {...extra}>{shown}</button>;
 const onlyMe=<em><EyeOff size={11} aria-hidden="true"/> nur SL</em>;

 return <>
  <div ref={touch} className={css.table} data-camera={scene.view} data-ready={laid} onPointerDownCapture={()=>world?.sound.wake()} onKeyDownCapture={()=>world?.sound.wake()}>
   <div ref={host} className={css.world}/>
   <div ref={names} className={css.names} role="group" aria-label="Figuren und Dinge auf dem Tisch" inert={drawing}>
    {people.map(p=>plate(p.id,'figure',p.title+(p.own?' (deine Figur)':''),<span className={css.name} data-own={p.own||undefined} data-asked={asked(p)||undefined}>{p.title}</span>,{'data-character':p.id}))}
    {npcs.map(o=>plate(o.id,'figure',o.title,a.gm&&<span className={css.name}>{o.title}{o.visibility==='sl'&&onlyMe}</span>,{'data-object':o.id}))}
    {things.map(o=>plate(o.id,'thing',o.kind==='note'?'Notizzettel von '+o.ownerName:o.title,<><span className={css.title}>{o.kind==='note'?o.ownerName:o.title}</span>{o.visibility==='sl'&&<span className={css.mark}>{onlyMe}</span>}</>,{'data-object':o.id}))}
   </div>
   {!laid&&dry&&<p className={css.setting} role="status">Der Tisch wird gedeckt …</p>}
  </div>
  {zoomed&&!drawing&&!throwing.active&&<button type="button" className={css.whole} onClick={()=>world?.recenter()}><Maximize size={16} aria-hidden="true"/> Ganzer Tisch</button>}
  {open&&(open.kind==='note'||open.kind==='document'&&!!open.item)&&<div className={css.reading} onPointerDown={event=>{if(event.target===event.currentTarget&&!editing)shut();}}>
   <section className={open.kind==='note'?css.note:css.item} role="dialog" aria-label={open.kind==='note'?'Notizzettel von '+open.ownerName:open.title}>
    {open.kind==='note'?<StickyNote key={open.id} note={open} viewer={a.id} busy={busy} editing={editing===open.id} onEdit={()=>{setOpened(open.id);onEdit(open.id);}} onFinish={()=>onEdit('')} onAction={onNote} onStart={nothing} onMove={nothing} onEnd={nothing} onCancel={nothing} onKey={nothing}/>
     :<TableItemCard title={open.title} item={open.item!} text={open.documentContent} src={open.item!.assetPath||(open.media==='image'?asset(open.id):undefined)} busy={busy} onRemove={a.gm||open.ownerId===a.id?()=>{setOpened('');onRemove(open);}:undefined} drag={still3}/>}
    {/* While writing, only the note's own buttons end it: nobody loses a text by accident. */}
    {editing!==open.id&&<button type="button" className={css.round} aria-label="Zurück zum Tisch" title="Zurück zum Tisch" onClick={shut}><X size={18}/></button>}
   </section>
  </div>}
  {throwing.active&&!drawing&&<ThrowCard hand={throwing.hand} shown={throwing.shown} phase={throwing.phase} waiting={throwing.waiting} still={still} onThrow={()=>throwing.throwNow()} onPutBack={()=>{throwing.putBack();onRollClosed();}} onFinish={throwing.finish} onClose={closeRoll} onCloseShared={a.gm&&throwing.shown?.status==='settled_open'?dice.closeShared:undefined} onNext={throwing.next}/>}
  {!throwing.active&&!drawing&&throwing.waiting.length>0&&<button type="button" className={css.waiting} onClick={throwing.next}>Neuer Wurf von {throwing.waiting.at(-1)!.authorName}{throwing.waiting.at(-1)!.checkRef?.title?' · '+throwing.waiting.at(-1)!.checkRef!.title:''} · ansehen</button>}
 </>;
}
const nothing=()=>undefined,still3={onPointerDown:nothing,onPointerMove:nothing,onPointerUp:nothing,onPointerCancel:nothing};
