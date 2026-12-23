"use client";

import {Children,createContext,isValidElement,useCallback,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {BookOpen,CloudMoon,Dices,FolderOpen,Keyboard,ListChecks,ListOrdered,Lock,MessageSquare,Pencil,Radio,Split,Swords,UserRound,Users,Wrench,X,Zap} from 'lucide-react';
import {regieAreaLabels,regieCards,regiePlayGroups,regieTarget,regieTileId,type RegieCard,type RegiePlayGroup} from '@/domain/regie-studio';
import type {RegieEditTarget} from '@/domain/regie-guide';
import {Block,type TileProps} from './regie-tiles';
import styles from './regie-studio.module.css';

/** Kept for the window's list of prepared things (search and ready list read the context directly). */
export type PreparedTool={id:string;title:string;area:string;kind:'material'|'pager'|'mood'|'backdrop'|'effects'|'npc';hint?:string};

type Pult={
 /** Opens a detailed tool over the middle, optionally scrolled to one prepared item. */
 openTool:(area:string,focus?:string)=>void;
 /** Shows a switch card on the left, optionally scrolled to one element. */
 openCard:(card:RegieCard,focus?:string)=>void;
 closeTool:()=>void;
 /** Scrolls to one element anywhere on the desk, highlights it and (with expand) unfolds it. */
 reveal:(selector:string,expand:boolean)=>void;
 card:RegieCard;
 /** Which cast member the Dialoge card shows (shared, so a search hit or an NPC card can choose it). */
 speaker:string;setSpeaker:(id:string)=>void;
};
export type PultApi=Pult;
const PultContext=createContext<Pult|null>(null);
export function usePult():Pult{
 const pult=useContext(PultContext);
 if(!pult)throw new Error('usePult outside of the Reaktionspult');
 return pult;
}

const cardKey=(contextKey:string)=>'chroniplay:regie-karte:'+contextKey;
const scrollKey=(contextKey:string,card:string)=>'chroniplay:regie-lesestelle:'+contextKey+':'+card;
const typing=(target:EventTarget|null)=>target instanceof HTMLElement&&!!target.closest('input,textarea,select,[contenteditable="true"]');

/** Pictograms of the new look: the four switch cards and the tools. */
const cardIcons:Record<RegieCard,typeof BookOpen>={erzaehlung:BookOpen,dialoge:MessageSquare,wenn:Split,fuehrung:Lock};
const toolIcons:Record<RegiePlayGroup,typeof BookOpen>={material:FolderOpen,figures:Swords,pager:Radio,mood:CloudMoon,checks:Dices,players:UserRound};

const CardIcon=({id}:{id:RegieCard})=>{const Icon=cardIcons[id];return <Icon size={19} aria-hidden="true"/>;};

/** One switch card. Each keeps its own reading position per scene, so switching never loses the place. */
function CardPane({id,title,active,contextKey,children}:{id:RegieCard;title:string;active:boolean;contextKey:string;children:ReactNode}){
 const scroll=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const element=scroll.current;if(!element||!active)return;
  try{element.scrollTop=Number(sessionStorage.getItem(scrollKey(contextKey,id))||0);}catch{/* Optional personal storage. */}
 },[contextKey,id,active]);
 return <section id={'regie-karte-'+id} data-card={id} className={styles.cardPane} hidden={!active} aria-label={title}>
  <h3 className={styles.srOnly}>{title}</h3>
  <div className={styles.cardBody} ref={scroll} tabIndex={0} aria-label={title+' Inhalt'} onScroll={event=>{try{sessionStorage.setItem(scrollKey(contextKey,id),String(event.currentTarget.scrollTop));}catch{/* Optional. */}}}>{children}</div>
 </section>;
}

/**
 * Reaktionspult: the Live-Regie as one calm desk. Left the switch cards to lead the scene, in the middle the people at
 * the table with knowledge and events, on the right everything prepared, the atmosphere and spontaneous tools. Every
 * detailed tool opens over the middle and closes with Esc. Presentation only; every action is the window's command.
 */
export function RegieStudio({children,area,onArea,contextKey,top,live,evening,table,lower,ready,pending=0,edit,headerStatus,cardBadges={},newView=false}:{
 children:ReactNode;area:string;onArea:(area:string)=>void;contextKey:string;
 /** Scene timeline, place and search. */ top:ReactNode;
 /** What the players see and hear right now, each with its own withdraw. */ live:ReactNode;
 /** The evening's order (opens as a drawer). */ evening:ReactNode;
 /** Players, cast and opponents. */ table:ReactNode;
 /** Knowledge and events below the table. */ lower:ReactNode;
 /** Prepared things, atmosphere, spontaneous. */ ready:ReactNode;
 pending?:number;edit:RegieEditTarget;headerStatus?:ReactNode;
 /** Small markers on the card tabs (e.g. someone is speaking). */ cardBadges?:Partial<Record<RegieCard,ReactNode>>;
 /** The look that belongs to the 3D table: pictograms, all tools above the prepared things, one scrolling middle column. */ newView?:boolean;
}){
 const elements=Children.toArray(children).filter(isValidElement<TileProps>).filter(item=>item.type===Block);
 const blocks=useMemo(()=>new Map(elements.map(item=>[regieTileId(item.props.area||item.props.title),item.props])),[elements]);
 const [card,setCard]=useState<RegieCard>('erzaehlung');
 const [tool,setTool]=useState<{group:RegiePlayGroup;area:string|null}|null>(null);
 const [eveningOpen,setEveningOpen]=useState(false),[help,setHelp]=useState(false),[narrow,setNarrow]=useState<'lead'|'table'|'play'>('lead');
 const [speaker,setSpeaker]=useState('');
 const toolBody=useRef<HTMLDivElement>(null),lastRequest=useRef('');
 const groups=regiePlayGroups.filter(group=>group.areas.some(id=>blocks.has(id)));

 useEffect(()=>{try{const saved=window.localStorage.getItem(cardKey(contextKey.split(':').slice(0,2).join(':')));if(saved&&regieCards.some(c=>c.id===saved))queueMicrotask(()=>setCard(saved as RegieCard));}catch{/* storage unavailable */}},[contextKey]);
 const highlight=useCallback((selector:string,root?:HTMLElement|null)=>{
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const target=(root||document).querySelector<HTMLElement>(selector);
   if(!target)return;
   target.scrollIntoView({block:'center',behavior:'smooth'});
   target.dataset.flash='true';window.setTimeout(()=>{delete target.dataset.flash;},1800);
  }));
 },[]);
 const openCard=useCallback((next:RegieCard,focus?:string)=>{
  setCard(next);setNarrow('lead');
  try{window.localStorage.setItem(cardKey(contextKey.split(':').slice(0,2).join(':')),next);}catch{/* storage unavailable */}
  // Keep the window's remembered area in step, so a reload does not jump back to another card.
  const first=regieCards.find(c=>c.id===next)?.areas[0];if(first){lastRequest.current=first;onArea(first);}
  if(focus)highlight(focus,document.getElementById('regie-karte-'+next));
 },[contextKey,highlight,onArea]);
 const toolZone=newView?'play':'table';
 const openTool=useCallback((requested:string,focus?:string)=>{
  const target=regieTarget(requested);
  if(target.zone==='card'){openCard(target.card,focus);onArea(target.area);return;}
  setTool({group:target.group,area:target.area});setNarrow(toolZone);
  requestAnimationFrame(()=>{if(toolBody.current)toolBody.current.scrollTop=0;});
  if(focus)highlight(focus,toolBody.current);
 },[openCard,onArea,highlight,toolZone]);
 const closeTool=useCallback(()=>setTool(null),[]);
 const reveal=useCallback((selector:string,expand:boolean)=>{
  highlight(selector);
  if(expand)requestAnimationFrame(()=>requestAnimationFrame(()=>{const button=document.querySelector<HTMLElement>(selector)?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]');button?.click();}));
 },[highlight]);
 // The window can ask for an area (e.g. after a reload or from an NPC card in the old drawer).
 useEffect(()=>{if(area&&area!==lastRequest.current){lastRequest.current=area;const target=regieTarget(area);queueMicrotask(()=>{if(target.zone==='card')setCard(target.card);else setTool({group:target.group,area:target.area});});}},[area]);

 useEffect(()=>{
  const key=(event:KeyboardEvent)=>{
   if(event.defaultPrevented||event.isComposing)return;
   if(event.key==='Escape'){
    if(document.querySelector('dialog:modal'))return;
    if(typing(event.target)&&!(event.target as HTMLElement).closest('[data-regie-search]'))return;
    if(help){event.preventDefault();setHelp(false);}else if(tool){event.preventDefault();setTool(null);}else if(eveningOpen){event.preventDefault();setEveningOpen(false);}
    return;
   }
   if(typing(event.target)||event.ctrlKey||event.metaKey)return;
   if(event.key==='/'&&!event.altKey){
    const search=document.querySelector<HTMLInputElement>('[data-regie-search] input');
    if(search){event.preventDefault();search.focus();search.select();}
    return;
   }
   if(event.altKey&&!event.shiftKey){
    const k=event.key.toLowerCase(),hit=groups.find(g=>g.key.toLowerCase()===k);
    if(hit){event.preventDefault();setTool({group:hit.id,area:null});}
    else if(k==='a'){event.preventDefault();setEveningOpen(old=>!old);}
    return;
   }
   if(event.altKey||event.shiftKey)return;
   const next=regieCards.find(c=>c.key===event.key);
   if(next){event.preventDefault();openCard(next.id);}
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[groups,openCard,tool,eveningOpen,help]);

 const pult=useMemo<Pult>(()=>({openTool,openCard,closeTool,reveal,card,speaker,setSpeaker}),[openTool,openCard,closeTool,reveal,card,speaker]);
 const activeGroup=tool?regiePlayGroups.find(g=>g.id===tool.group)!:null;
 const toolAreas=activeGroup?(activeGroup.areas as readonly string[]).filter(id=>blocks.has(id)):[];

 const allTools=<nav className={styles.allTools} aria-label="Alle Werkzeuge">
     {newView&&<button type="button" aria-pressed={!tool} title="Alles für diese Szene Vorbereitete (Esc)" onClick={closeTool}><ListChecks size={19} aria-hidden="true"/>Bereit</button>}
     {groups.map(g=>{const Icon=toolIcons[g.id];return <button type="button" key={g.id} data-tool-open={g.id} aria-pressed={newView?tool?.group===g.id:undefined} onClick={()=>{setTool({group:g.id,area:null});setNarrow(toolZone);}} title={g.title+' (Alt '+g.key+')'}>{newView&&<Icon size={19} aria-hidden="true"/>}{g.title}{g.id==='checks'&&pending>0&&<b aria-label={pending+' Würfe ausstehend'}>{pending}</b>}</button>;})}
    </nav>;
 /** A detailed tool: it covers the middle, or fills the right column in the new look, where table and round stay in sight. */
 const toolPane=tool&&activeGroup&&<section className={styles.tool} aria-label={'Werkzeug: '+activeGroup.title} data-tool-group={activeGroup.id}>
     <header className={styles.toolHeader}><h2><Wrench size={16} aria-hidden="true"/> {activeGroup.title}</h2>
      <nav className={styles.toolGroups} aria-label="Werkzeuge">
       {groups.map(g=><button type="button" key={g.id} data-play-group={g.id} aria-current={g.id===activeGroup.id?'true':undefined} title={g.title+' (Alt '+g.key+')'} onClick={()=>setTool({group:g.id,area:null})}>{g.title}{g.id==='checks'&&pending>0&&<b aria-label={pending+' Würfe ausstehend'}>{pending}</b>}</button>)}
      </nav>
      <button type="button" className={styles.closeTool} aria-label="Werkzeug schließen" title="Schließen (Esc)" onClick={()=>setTool(null)}><X size={18}/></button></header>
     {toolAreas.length>1&&<nav className={styles.filters} aria-label={'Filter: '+activeGroup.title}>
      <button type="button" aria-pressed={tool.area===null} onClick={()=>setTool({group:activeGroup.id,area:null})}>Alle</button>
      {toolAreas.map(id=><button type="button" key={id} data-area-button={id} aria-pressed={tool.area===id} onClick={()=>setTool({group:activeGroup.id,area:tool.area===id?null:id})}>{regieAreaLabels[id]}</button>)}
     </nav>}
     <div className={styles.toolBody} ref={toolBody} data-play-body={activeGroup.id}>
      {toolAreas.map(id=><section key={id} id={'regie-bereich-'+id} data-area={id} data-slot="play" className={styles.toolSection} hidden={tool.area!==null&&tool.area!==id} aria-label={regieAreaLabels[id]||blocks.get(id)!.title}>
       {toolAreas.length>1&&<h3 className={styles.sectionTitle}>{regieAreaLabels[id]||blocks.get(id)!.title}</h3>}
       {blocks.get(id)!.children}
      </section>)}
     </div>
    </section>;
 const middle=<>
    <div className={styles.tableBody}>{table}</div>
    <div className={styles.lower}>{lower}</div>
 </>;

 return <PultContext.Provider value={pult}>
  <div className={styles.studio} data-regie-studio="true" data-reaktionspult="true" data-narrow={narrow} data-evening-open={eveningOpen} data-tool-open={!!tool}>
   <div className={styles.top}>
    <button type="button" className={styles.eveningButton} aria-expanded={eveningOpen} onClick={()=>setEveningOpen(old=>!old)} title="Ablauf des Abends (Alt A)"><ListOrdered size={16}/> Abend</button>
    {top}
    <div className={styles.topMeta}>{headerStatus}
     {edit.kind==='scene'?<a href={edit.href} target="_blank" rel="noopener noreferrer" data-edit-target="scene" className={styles.editLink}><Pencil size={14}/> {edit.label}</a>:<a href={edit.href} target="_blank" rel="noopener noreferrer" data-edit-target="missing" title={edit.reason} className={styles.editLink}><Pencil size={14}/> {edit.label}</a>}
     <button type="button" className={styles.iconButton} aria-expanded={help} aria-label="Tastenkürzel" title="Tastenkürzel" onClick={()=>setHelp(value=>!value)}><Keyboard size={17}/></button>
    </div>
   </div>
   <div className={styles.live} role="region" aria-label="Live am Tisch">
    <span className={styles.liveLabel}><Radio size={14} aria-hidden="true"/> {newView?'Auf dem Tisch':'Am Tisch'}</span>
    <div className={styles.liveItems}>{live}</div>
    <span className={styles.private}>Privat · nur SL</span>
   </div>

   <nav className={styles.zoneSwitch} aria-label="Bereich der Regie">
    <button type="button" aria-pressed={narrow==='lead'} onClick={()=>setNarrow('lead')}><BookOpen size={16}/> Führen</button>
    <button type="button" aria-pressed={narrow==='table'} onClick={()=>setNarrow('table')}><Users size={16}/> Tisch</button>
    <button type="button" aria-pressed={narrow==='play'} onClick={()=>setNarrow('play')}><Zap size={16}/> Ausspielen{pending>0&&<b aria-label={pending+' Würfe ausstehend'}>{pending}</b>}</button>
   </nav>

   <aside className={styles.evening} aria-label="Abend">
    <header><h2>Ablauf des Abends</h2><button type="button" className={styles.iconButton} aria-label="Abend schließen" onClick={()=>setEveningOpen(false)}><X size={17}/></button></header>
    <div className={styles.eveningBody}>{evening}</div>
   </aside>

   <section className={styles.lead} aria-label="Szene führen">
    <nav className={styles.cards} aria-label="Wechselkarten">
     {regieCards.map(c=><button type="button" key={c.id} data-card-button={c.id} aria-current={card===c.id?'true':undefined} title={c.title+' (Taste '+c.key+')'} onClick={()=>openCard(c.id)}>
      {newView&&<CardIcon id={c.id}/>}{c.title}{cardBadges[c.id]}<kbd aria-hidden="true">{c.key}</kbd></button>)}
    </nav>
    <div className={styles.cardStack}>
     {regieCards.map(c=><CardPane key={c.id} id={c.id} title={c.title} active={card===c.id} contextKey={contextKey}>
      {(c.areas as readonly string[]).filter(id=>blocks.has(id)).map(id=><div key={id} data-area={id} data-reading="true">{blocks.get(id)!.children}</div>)}
     </CardPane>)}
    </div>
   </section>

   <section className={styles.table} aria-label="Am Tisch">
    {newView?<div className={styles.middle}>{middle}</div>:<>{middle}{toolPane}</>}
   </section>

   <section className={styles.play} aria-label="Ausspielen">
    {newView&&allTools}
    <div className={styles.playBody} hidden={newView&&!!tool}>{ready}</div>
    {newView?toolPane:allTools}
   </section>

   {help&&<aside className={styles.help} aria-label="Tastenkürzel"><header><h3>Schnell durch die Regie</h3><button type="button" className={styles.iconButton} aria-label="Tastenkürzel schließen" onClick={()=>setHelp(false)}><X size={18}/></button></header>
    <p><kbd>/</kbd> Suche: Name, Ort, Gegenstand, Wissen</p>
    {regieCards.map(c=><p key={c.id}><kbd>{c.key}</kbd> {c.title}</p>)}
    {groups.map(g=><p key={g.id}><kbd>Alt {g.key}</kbd> Werkzeug {g.title}</p>)}
    <p><kbd>Alt A</kbd> Ablauf des Abends</p><p><kbd>Esc</kbd> Werkzeug, Abend oder Hilfe schließen</p>
    <small>Kürzel öffnen nur. An den Tisch kommt erst, was du ausspielst.</small></aside>}
  </div>
 </PultContext.Provider>;
}
