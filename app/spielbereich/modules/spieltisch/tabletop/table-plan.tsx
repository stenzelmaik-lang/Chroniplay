"use client";
/* eslint-disable @next/next/no-img-element -- Session-authorized pictures of the table. */
import {useEffect,useRef,useState,type CSSProperties,type KeyboardEvent,type PointerEvent,type ReactNode} from 'react';
import {Backpack,ChevronDown,Dices,EyeOff,FileText,Film,Image as ImageIcon,Mail,Maximize2,Sparkles,StickyNote,X} from 'lucide-react';
import type {TabletopView} from '@/domain/live-tabletop';
import {ThumbImage} from '../../file-thumb';
import type {Rect,Snapshot,StageObject} from '../types';
import {Face} from './face';
import {fromPlan,nameplates,onPlan,picturePlace,planRatio,sketchPlace,trayPlace,type Box} from './plan-view';
import {paintSketch,sketchKey} from './sketch-paint';
import {rectAt,seatColor,storedSpot,type Spot} from './tabletop-view';
import type {FigurePicture} from './use-figure-pictures';
import {storedPlanOpen,storePlanOpen} from './view-choice';
import css from './table-plan.module.css';

const bareTable='/spieltisch/tisch.webp',usualTray={x:6.35,z:-.6};
type Person=NonNullable<Snapshot['vitals']>['round'][number];
/** One figure or thing on the plan. */
export type Piece={id:string;title:string;/** Who plays it or who sees it. */ who:string;spot:Spot;movable:boolean;hidden:boolean;person?:Person;object?:StageObject};
type Props={
 sessionId:string;viewer:string;snapshot:Snapshot;
 /** Places of the figures, including changes that are still on their way. */
 table:TabletopView;
 /** The place each thing is shown at, including changes that are still on their way. */
 rectOf:(o:StageObject)=>Rect;
 picture:(characterId:string)=>FigurePicture;
 /** `soon` waits a moment: the next key press may already move it further. */
 onFigure:(id:string,spot:Spot,soon?:boolean)=>void;onThing:(o:StageObject,rect:Rect,soon?:boolean)=>void;
 /** What the game master can do with the chosen piece; `done` closes the large plan. */
 actions:(piece:Piece,done:()=>void)=>ReactNode;
};

/**
 * The table from above in the Regie: the same places as on the 3D table of everybody, moved with the same commands.
 * It is a view with handles, not a second store: what lies here lies on the table.
 */
export function TablePlan(props:Props){
 const [open,setOpen]=useState(storedPlanOpen),[large,setLarge]=useState(false),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(large&&!dialog.current?.open)dialog.current?.showModal();},[large]);
 const close=()=>dialog.current?.close();
 return <section className={css.card} data-table-plan={open?'open':'closed'} aria-label="Tischkarte">
  <header><h2>Tischkarte</h2><button type="button" className={css.fold} aria-expanded={open} aria-label={open?'Tischkarte einklappen':'Tischkarte zeigen'} title={open?'Einklappen':'Zeigen'} onClick={()=>{storePlanOpen(!open);setOpen(!open);}}><ChevronDown size={18} aria-hidden="true"/></button></header>
  {open&&<Plan {...props} done={nothing}><button type="button" className={css.enlarge} aria-label="Tischkarte groß zeigen" title="Groß zeigen" onClick={()=>setLarge(true)}><Maximize2 size={16} aria-hidden="true"/></button></Plan>}
  {large&&<dialog ref={dialog} className={css.large} aria-label="Tischkarte groß" onClose={()=>setLarge(false)}>
   <header><h2>Tischkarte</h2><button type="button" className={css.fold} aria-label="Große Tischkarte schließen" title="Schließen (Esc)" onClick={close}><X size={18} aria-hidden="true"/></button></header>
   <Plan {...props} done={close} large/>
  </dialog>}
 </section>;
}
const nothing=()=>undefined;
const placed=({left,top,width,height}:Box):CSSProperties=>({left:left+'%',top:top+'%',width:width+'%',height:height+'%'});
const seenBy=(o:StageObject,crew:Snapshot['crew'])=>o.kind==='note'?(o.visibility==='group'?'liegt für alle offen':'nur für '+o.ownerName):o.visibility==='sl'?'nur für dich':!o.recipients?'für alle':'für '+(o.recipients.map(id=>crew.find(m=>m.id===id)?.name||'?').join(', ')||'niemanden');

function Plan({sessionId,viewer,snapshot,table,rectOf,picture,onFigure,onThing,actions,done,large,children}:Props&{done:()=>void;large?:boolean;children?:ReactNode}){
 const map=useRef<HTMLDivElement>(null),grab=useRef<{piece:Piece;dx:number;dy:number;x:number;y:number}|null>(null),dragged=useRef(false);
 const [held,setHeld]=useState<{id:string;spot:Spot}|null>(null),[chosen,setChosen]=useState(''),[width,setWidth]=useState(large?1100:420),[shape,setShape]=useState({src:'',aspect:16/9});
 // Names depend on the room there really is.
 useEffect(()=>{const box=map.current;if(!box)return;const watch=new ResizeObserver(([entry])=>setWidth(Math.max(200,Math.round(entry.contentRect.width/10)*10)));watch.observe(box);return()=>watch.disconnect();},[]);
 const asset=(id:string)=>'/api/live-stage/asset?sessionId='+encodeURIComponent(sessionId)+'&objectId='+encodeURIComponent(id);
 const surface=snapshot.backdrop?asset('backdrop')+'&k='+encodeURIComponent(snapshot.backdrop.key):bareTable,aspect=shape.src===surface?shape.aspect:16/9;

 const people=(snapshot.vitals?.round||[]).filter(p=>Object.hasOwn(table.figures,p.id));
 const spotOf=(id:string,spot:Spot)=>held?.id===id?held.spot:spot;
 const objects=snapshot.objects.filter(o=>o.kind!=='document'||o.media!=='audio'); // the audio player keeps its own device
 const pieces:Piece[]=[
  ...objects.map((o):Piece=>({id:o.id,title:o.kind==='note'?'Zettel von '+o.ownerName:o.title,who:seenBy(o,snapshot.crew),spot:spotOf(o.id,storedSpot(rectOf(o))),movable:o.kind!=='note'||o.ownerId===viewer,hidden:o.kind==='note'?o.visibility==='private':o.visibility==='sl',object:o})),
  ...people.map((p):Piece=>({id:p.id,title:p.title,who:p.ownerName,spot:spotOf(p.id,table.figures[p.id]),movable:table.readable,hidden:false,person:p})),
 ];
 const names=nameplates(pieces.filter(p=>p.person||p.object?.kind==='npc').map(({id,title,spot})=>({id,title,...onPlan(spot)})),width);

 const put=({id,person,object}:Piece,spot:Spot,soon=false)=>{if(person)onFigure(id,spot,soon);else if(object)onThing(object,rectAt(rectOf(object),spot),soon);};
 const under=(event:PointerEvent,{dx,dy}:{dx:number;dy:number})=>{const box=map.current!.getBoundingClientRect();return fromPlan({left:(event.clientX-dx-box.left)/box.width*100,top:(event.clientY-dy-box.top)/box.height*100});};
 const down=(event:PointerEvent<HTMLButtonElement>,piece:Piece)=>{
  dragged.current=false;if(event.button!==0||!piece.movable||!map.current)return;
  const box=map.current.getBoundingClientRect(),{left,top}=onPlan(piece.spot);event.currentTarget.setPointerCapture(event.pointerId);
  grab.current={piece,dx:event.clientX-box.left-box.width*left/100,dy:event.clientY-box.top-box.height*top/100,x:event.clientX,y:event.clientY};
 };
 const drag=(event:PointerEvent)=>{
  const g=grab.current;if(!g||!dragged.current&&Math.hypot(event.clientX-g.x,event.clientY-g.y)<5)return;
  dragged.current=true;setHeld({id:g.piece.id,spot:under(event,g)});
 };
 const drop=(event:PointerEvent)=>{const g=grab.current;grab.current=null;if(g&&dragged.current)put(g.piece,under(event,g));setHeld(null);};
 const letGo=()=>{grab.current=null;setHeld(null);};
 const step=(event:KeyboardEvent,piece:Piece)=>{
  if(event.key==='Escape'&&grab.current){event.preventDefault();event.stopPropagation();letGo();return;}
  if(event.altKey||event.ctrlKey||event.metaKey)return;
  const d=event.shiftKey?.08:.02,move=({ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,-d],ArrowDown:[0,d]} as Record<string,number[]>)[event.key];
  if(!move||!piece.movable)return;event.preventDefault();
  put(piece,{u:Math.min(1,Math.max(0,piece.spot.u+move[0])),v:Math.min(1,Math.max(0,piece.spot.v+move[1]))},true);
 };
 const shown=pieces.find(p=>p.id===chosen);
 return <>
  <div ref={map} className={css.map} style={{'--ratio':planRatio} as CSSProperties} role="group" aria-label="Figuren und Dinge auf dem Tisch" data-dragging={!!held||undefined} onDragStart={event=>event.preventDefault() /* a photo is moved on the plan, not carried off as a file */} onPointerDown={event=>{if(event.target===event.currentTarget)setChosen('');}}>
   <img key={surface} className={css.surface} style={placed(picturePlace(aspect))} src={surface} alt="" draggable={false} decoding="async" onLoad={event=>{const {naturalWidth:w,naturalHeight:h}=event.currentTarget;if(w&&h)setShape({src:surface,aspect:w/h});}}/>
   {snapshot.board.length>0&&<Sketch board={snapshot.board} epoch={snapshot.boardEpoch} sessionId={sessionId} place={sketchPlace(snapshot.backdrop?aspect:0)}/>}
   <span className={css.tray} style={placed(trayPlace(usualTray))} aria-hidden="true"><Dices/></span>
   {pieces.map(piece=>{
    const {left,top}=onPlan(piece.spot),{person,object}=piece,figure=!!person||object?.kind==='npc',plate=names.get(piece.id);
    return <button type="button" key={piece.id} className={css.piece} data-plan-piece={piece.id} data-kind={person?'player':object!.kind==='npc'?'npc':object!.kind==='note'?'note':'thing'} data-movable={piece.movable||undefined} data-hidden={piece.hidden||undefined} data-held={held?.id===piece.id||undefined} data-below={(plate?plate.below:top<24)||undefined} data-edge={left<28?'left':left>72?'right':undefined} aria-pressed={chosen===piece.id} title={!figure||plate?.name!==piece.title?piece.title:undefined}
     aria-label={piece.title+' · '+piece.who+(piece.movable?': Pfeiltasten verschieben':'')} style={{left:left+'%',top:top+'%',zIndex:held?.id===piece.id?250:Math.round(top)+(figure?100:0),'--near':plate?.room,...plate?.lift?{'--lift':plate.lift+'px'}:{}} as CSSProperties}
     onPointerDown={event=>down(event,piece)} onPointerMove={drag} onPointerUp={drop} onPointerCancel={letGo} onLostPointerCapture={letGo} onKeyDown={event=>step(event,piece)}
     onClick={()=>{if(dragged.current){dragged.current=false;return;}setChosen(old=>old===piece.id?'':piece.id);}}>
     <span className={css.face}>{figure?<Face name={piece.title} src={person?picture(person.id).src:asset(piece.id)} ring={person?seatColor(table.figures[person.id].seat):seatColor(-1)}/>:<ThingFace object={object!}/>}</span>
     {piece.hidden&&<span className={css.mark}><EyeOff size={10} aria-hidden="true"/></span>}
     <span className={figure?css.name:css.title}>{plate?.name||piece.title}</span>
    </button>;
   })}
   {children}
  </div>
  <div className={css.detail} data-chosen={shown?.id}>{shown?<>
   <p><strong>{shown.title}</strong><small>{shown.who}</small></p>
   <div className={css.actions}>{actions(shown,done)}</div>
   <button type="button" className={css.fold} aria-label="Auswahl schließen" onClick={()=>setChosen('')}><X size={15} aria-hidden="true"/></button>
  </>:<p>{!table.readable?'Die Plätze der Figuren lassen sich gerade nicht lesen. Sie bleiben gespeichert und werden nicht überschrieben.':pieces.length?'Ziehen verschiebt, antippen zeigt mehr. Alle am Tisch sehen es sofort.':'Noch steht niemand auf dem Tisch.'}</p>}</div>
 </>;
}

function ThingFace({object:o}:{object:StageObject}){
 if(o.kind==='note')return <StickyNote size={15} aria-hidden="true"/>;
 if(o.sourceKind==='file'&&o.media==='image'&&o.sourceId)return <ThumbImage id={o.sourceId}/>;
 const Icon=o.kind==='document'&&o.item?Backpack:o.presentation==='vision'?Sparkles:o.presentation==='letter'?Mail:o.media==='video'||o.material?.type==='video'?Film:o.media==='image'?ImageIcon:FileText;
 return <Icon size={15} aria-hidden="true"/>;
}

/** The shared sketch, painted exactly like the film on the 3D table. */
function Sketch({board,epoch,sessionId,place}:{board:Snapshot['board'];epoch:number;sessionId:string;place:Box}){
 const canvas=useRef<HTMLCanvasElement>(null),photos=useRef(new Map<string,HTMLImageElement>()),key=sketchKey(board,epoch),ratio=place.width/place.height*planRatio;
 useEffect(()=>{
  let live=true;const known=photos.current;
  const paint=()=>{if(live&&canvas.current)paintSketch(canvas.current,board,ratio,element=>{const photo=known.get(element.id);if(photo)return photo.complete&&photo.naturalWidth?photo:null;const image=new Image();image.onload=paint;image.src='/api/live-table/media?sessionId='+encodeURIComponent(sessionId)+'&elementId='+encodeURIComponent(element.id);known.set(element.id,image);return null;});};
  paint();return()=>{live=false;};
 },[key,ratio,sessionId]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` names every change; polling alone gives a new list with the same content.
 return <canvas ref={canvas} className={css.sketch} style={placed(place)} aria-hidden="true"/>;
}
