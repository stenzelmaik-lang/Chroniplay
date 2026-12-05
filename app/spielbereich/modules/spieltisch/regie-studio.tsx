"use client";

import {Children,isValidElement,useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {BookOpen,ChevronRight,Dices,Image as ImageIcon,Keyboard,Layers,ListOrdered,Maximize2,Minimize2,Pencil,Radio,Sparkles,Users,UserRound,Volume2,X,Zap} from 'lucide-react';
import {regieAreaLabels,regiePlayGroups,regieReadAreas,regieTarget,regieTileId,type RegiePlayGroup} from '@/domain/regie-studio';
import type {RegieEditTarget} from '@/domain/regie-guide';
import {Block,type TileProps} from './regie-tiles';
import styles from './regie-studio.module.css';

/** CP-002: prepared things of this scene; each one opens its tool in the play zone beside the text. */
export type PreparedTool={id:string;title:string;area:string;kind:'material'|'pager'|'mood'|'backdrop'|'effects'|'npc';hint?:string};
const toolIcons={material:Layers,pager:Radio,mood:Volume2,backdrop:ImageIcon,effects:Zap,npc:UserRound};
/** Sections of a play group follow the group's own order (e.g. moods before music), not the order of the markup. */
const playOrder=(id:string)=>{const all=regiePlayGroups.flatMap(g=>g.areas as readonly string[]),at=all.indexOf(id);return at<0?all.length:at;};
const groupIcons:Record<RegiePlayGroup,typeof Layers>={scene:Sparkles,material:Layers,figures:UserRound,pager:Radio,mood:Volume2,checks:Dices,players:Users};

/** Prepared items in the order of play: first what is played out, then the mood. Nothing is played by this list. */
function preparedGroups(items:PreparedTool[],reading:string){
 const play=items.filter(i=>i.kind==='material'||i.kind==='pager'),npcs=items.filter(i=>i.kind==='npc'),mood=items.filter(i=>i.kind==='mood'||i.kind==='backdrop'||i.kind==='effects');
 const parts=[
  {id:'play',title:'Bereit zum Ausspielen',items:play,empty:'Für diese Szene ist noch kein Material und kein Pager vorbereitet.'},
  {id:'npc',title:'Auftritte',items:npcs,empty:'Mit dieser Szene sind keine NPCs verknüpft.'},
  {id:'mood',title:'Für die Atmosphäre',items:mood,empty:'Keine vorbereitete Stimmung und kein Ortsbild.'},
 ];
 // While the GM reads the atmosphere, the mood tools come first.
 return reading==='atmosphere'?[parts[2],parts[0],parts[1]]:parts;
}

/** One reading tab. Each keeps its own reading position per scene, so switching tabs or tools never loses the place. */
function ReadPane({id,title,active,contextKey,children}:{id:string;title:string;active:boolean;contextKey:string;children:ReactNode}){
 const scroll=useRef<HTMLDivElement>(null);
 const positionKey='chroniplay:regie-lesestelle:'+contextKey+':'+id;
 // Restored whenever the tab becomes visible: a hidden pane cannot hold a scroll position.
 useLayoutEffect(()=>{
  const element=scroll.current;if(!element||!active)return;
  try{element.scrollTop=Number(sessionStorage.getItem(positionKey)||0);}catch{/* Optional personal storage. */}
 },[positionKey,active]);
 return <section id={'regie-bereich-'+id} data-area={id} data-reading="true" data-slot="read" className={styles.readPane} hidden={!active} aria-label={title}>
  <h3 className={styles.srOnly}>{title}</h3>
  <div className={styles.readBody} ref={scroll} tabIndex={0} aria-label={title+' Inhalt'} onScroll={event=>{try{sessionStorage.setItem(positionKey,String(event.currentTarget.scrollTop));}catch{/* Optional. */}}}>{children}</div>
 </section>;
}

export function RegieStudio({children,area,onArea,contextKey,sceneTitle,place,prepared,live,evening,presence,pending=0,readingTools,edit,headerStatus}:{
 children:ReactNode;area:string;onArea:(area:string)=>void;contextKey:string;sceneTitle:string;place?:string;prepared:PreparedTool[];
 /** What the players see and hear right now, each with its own withdraw. */ live:ReactNode;
 /** The evening's order (left zone). */ evening:ReactNode;
 /** Who is at the table and whether they are online. */ presence?:ReactNode;
 pending?:number;readingTools?:ReactNode;edit:RegieEditTarget;
 /** CP-002: compact evening status; details fold open in place. */ headerStatus?:ReactNode;
}){
 const elements=Children.toArray(children).filter(isValidElement<TileProps>).filter(item=>item.type===Block);
 const blocks=new Map(elements.map(item=>[regieTileId(item.props.area||item.props.title),item.props]));
 const readTabs=(regieReadAreas as readonly string[]).filter(id=>blocks.has(id));
 const groups=regiePlayGroups.filter(group=>group.id==='scene'||group.areas.some(id=>blocks.has(id)));
 const [read,setRead]=useState('narration'),[group,setGroup]=useState<RegiePlayGroup>('scene'),[filter,setFilter]=useState<string|null>(null);
 const [focus,setFocus]=useState(false),[help,setHelp]=useState(false),[eveningOpen,setEveningOpen]=useState(false),[narrow,setNarrow]=useState<'read'|'play'>('read');
 const playBody=useRef<HTMLDivElement>(null);
 const activeRead=readTabs.includes(read)?read:readTabs[0];
 const activeGroup=groups.some(g=>g.id===group)?group:'scene';
 const groupAreas=(regiePlayGroups.find(g=>g.id===activeGroup)!.areas as readonly string[]).filter(id=>id==='prepared'||blocks.has(id));

 const scrollTo=useCallback((selector:string)=>requestAnimationFrame(()=>playBody.current?.querySelector<HTMLElement>(selector)?.scrollIntoView({block:'start'})),[]);
 /** Opens an area where it lives: a reading tab in the middle, a tool in the play zone (the text stays). */
 const open=useCallback((id:string,remember=true)=>{
  const target=regieTarget(id);
  if(target.zone==='read'){setRead(target.area);setNarrow('read');}
  else{
   setGroup(target.group);setFilter(null);setNarrow('play');
   if(target.area!=='prepared')scrollTo('#regie-bereich-'+CSS.escape(target.area));
  }
  // Only the reading tab is remembered across reloads; tools are chosen fresh for each moment.
  if(remember&&target.zone==='read')onArea(target.area);
 },[onArea,scrollTo]);
 // The window restores the last area and can ask for one (e.g. "Vorbereitete Proben ausgeben").
 const lastRequest=useRef('');
 useEffect(()=>{if(area&&area!==lastRequest.current){lastRequest.current=area;queueMicrotask(()=>open(area,false));}},[area,open]);
 const choose=(id:string)=>{lastRequest.current=regieTarget(id).area;open(id);};
 const chooseGroup=useCallback((id:RegiePlayGroup)=>{setGroup(id);setFilter(null);setNarrow('play');requestAnimationFrame(()=>{if(playBody.current)playBody.current.scrollTop=0;});},[]);

 useEffect(()=>{
  const key=(event:KeyboardEvent)=>{
   if(event.defaultPrevented)return;
   if(event.key==='Escape'){
    // Private previews own their native dialog's Escape, not the workspace below it.
    if(document.querySelector('dialog:modal'))return;
    if(help){event.preventDefault();setHelp(false);}else if(eveningOpen){event.preventDefault();setEveningOpen(false);}else if(focus){event.preventDefault();setFocus(false);}
    return;
   }
   if(!event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.isComposing)return;
   if(event.target instanceof HTMLElement&&event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
   const k=event.key.toLowerCase(),hit=groups.find(g=>g.key.toLowerCase()===k);
   if(hit){event.preventDefault();setFocus(false);chooseGroup(hit.id);}
   else if(k==='f'){event.preventDefault();setFocus(old=>!old);}
   else if(k==='a'){event.preventDefault();setEveningOpen(old=>!old);}
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[groups,chooseGroup,focus,help,eveningOpen]);

 return <div className={styles.studio} data-regie-studio="true" data-focus={focus} data-evening-open={eveningOpen} data-narrow={narrow}>
  <div className={styles.live} role="region" aria-label="Live am Tisch">
   <span className={styles.liveLabel}><Radio size={14} aria-hidden="true"/> Am Tisch</span>
   <div className={styles.liveItems}>{live}</div>
   <div className={styles.liveMeta}>{headerStatus}<span className={styles.private}>Privat · nur SL</span>
    <button type="button" className={styles.iconButton} aria-expanded={help} aria-label="Tastenkürzel" title="Tastenkürzel" onClick={()=>setHelp(value=>!value)}><Keyboard size={17}/></button></div>
  </div>

  <nav className={styles.zoneSwitch} aria-label="Bereich der Regie">
   <button type="button" aria-pressed={eveningOpen} onClick={()=>setEveningOpen(old=>!old)}><ListOrdered size={16}/> Abend</button>
   <button type="button" aria-pressed={narrow==='read'&&!eveningOpen} onClick={()=>{setEveningOpen(false);setNarrow('read');}}><BookOpen size={16}/> Szene</button>
   <button type="button" aria-pressed={narrow==='play'&&!eveningOpen} onClick={()=>{setEveningOpen(false);setNarrow('play');}}><Zap size={16}/> Ausspielen{pending>0&&<b aria-label={pending+' Würfe ausstehend'}>{pending}</b>}</button>
  </nav>

  <aside className={styles.evening} aria-label="Abend">
   <header><h2 data-kicker="Spielabend">Ablauf</h2><button type="button" className={styles.iconButton} aria-label="Abend schließen" onClick={()=>setEveningOpen(false)}><X size={17}/></button></header>
   <div className={styles.eveningBody}>{evening}{presence}</div>
  </aside>

  <section className={styles.read} aria-label="Szene lesen">
   <header className={styles.readHeader}>
    <div className={styles.titleBlock}>{place&&<span className={styles.place}>{place}</span>}<h2>{sceneTitle}</h2></div>
    <div className={styles.readActions}>
     {readingTools}
     <button type="button" className={styles.iconButton} aria-pressed={focus} aria-label={focus?'Lesefokus beenden':'Lesefokus'} title={focus?'Lesefokus beenden (Alt F)':'Lesefokus (Alt F)'} onClick={()=>setFocus(old=>!old)}>{focus?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button>
     {edit.kind==='scene'?<a href={edit.href} target="_blank" rel="noopener noreferrer" data-edit-target="scene"><Pencil size={15}/> {edit.label}</a>:<a href={edit.href} target="_blank" rel="noopener noreferrer" data-edit-target="missing" title={edit.reason}><Pencil size={15}/> {edit.label}</a>}
    </div>
   </header>
   {edit.kind==='missing'&&<p className={styles.editMissing} role="note">{edit.reason} Über „{edit.label}“ kommst du zum Spielabend.</p>}
   <nav className={styles.tabs} aria-label="Szene lesen: Abschnitte">
    {readTabs.map(id=><button type="button" key={id} data-area-button={id} aria-current={activeRead===id?'true':undefined} onClick={()=>choose(id)}>{regieAreaLabels[id]}</button>)}
   </nav>
   <div className={styles.readContent}>
    {readTabs.map(id=><ReadPane key={id} id={id} title={regieAreaLabels[id]} active={id===activeRead} contextKey={contextKey}>{blocks.get(id)!.children}</ReadPane>)}
   </div>
  </section>

  <section className={styles.play} aria-label="Ausspielen">
   <header className={styles.playHeader}><h2 data-kicker="An den Tisch">Ausspielen</h2><small>Erst deine Freigabe erreicht den Tisch.</small></header>
   <nav className={styles.groups} aria-label="Ausspielen: Werkzeuge">
    {groups.map(g=>{const Icon=groupIcons[g.id];return <button type="button" key={g.id} data-play-group={g.id} aria-current={activeGroup===g.id?'true':undefined} title={g.title+' (Alt '+g.key+')'} onClick={()=>chooseGroup(g.id)}><Icon size={16} aria-hidden="true"/><span>{g.title}</span>{g.id==='checks'&&pending>0&&<b aria-label={pending+' Würfe ausstehend'}>{pending}</b>}</button>;})}
   </nav>
   {groupAreas.length>1&&<nav className={styles.filters} aria-label={'Filter: '+regiePlayGroups.find(g=>g.id===activeGroup)!.title}>
    <button type="button" aria-pressed={filter===null} onClick={()=>setFilter(null)}>Alle</button>
    {groupAreas.map(id=><button type="button" key={id} data-area-button={id} aria-pressed={filter===id} onClick={()=>{setFilter(old=>old===id?null:id);if(playBody.current)playBody.current.scrollTop=0;}}>{regieAreaLabels[id]}</button>)}
   </nav>}
   <div className={styles.playBody} ref={playBody} data-play-body={activeGroup}>
    <section data-area="prepared" className={styles.playSection} hidden={activeGroup!=='scene'} aria-label="Für diese Szene">
     {preparedGroups(prepared,activeRead).map(part=><div key={part.id} className={styles.prepared} data-context-group={part.id}><h3>{part.title}</h3>{part.items.length?part.items.map(item=>{const Icon=toolIcons[item.kind];return <button type="button" key={item.kind+':'+item.id} data-context-tool={item.kind} onClick={()=>{
       open(item.area);const id=CSS.escape(item.id);scrollTo('[data-material="'+id+'"],[data-prepared-pager="'+id+'"],[data-mood="'+id+'"],[data-npc="'+id+'"]');
      }}><Icon size={16} aria-hidden="true"/><span>{item.title}{item.hint&&<small>{item.hint}</small>}</span><ChevronRight size={15} aria-hidden="true"/></button>;}):<p>{part.empty}</p>}</div>)}
    </section>
    {[...blocks.entries()].filter(([id])=>!readTabs.includes(id)).sort(([x],[y])=>playOrder(x)-playOrder(y)).map(([id,props])=>{
     const inGroup=groupAreas.includes(id),shown=inGroup&&(filter===null||filter===id);
     return <section key={id} id={'regie-bereich-'+id} data-area={id} data-slot="play" className={styles.playSection} hidden={!shown} aria-label={regieAreaLabels[id]||props.title}>
      {groupAreas.length>1&&<h3 className={styles.sectionTitle}>{regieAreaLabels[id]||props.title}</h3>}
      {props.children}
     </section>;
    })}
   </div>
  </section>

  {help&&<aside className={styles.help} aria-label="Tastenkürzel"><header><h3>Schnell durch die Regie</h3><button type="button" className={styles.iconButton} aria-label="Tastenkürzel schließen" onClick={()=>setHelp(false)}><X size={18}/></button></header>
   {groups.map(g=><p key={g.id}><kbd>Alt {g.key}</kbd> {g.title}</p>)}
   <p><kbd>Alt F</kbd> Lesefokus</p><p><kbd>Alt A</kbd> Abend ein- und ausklappen (schmale Fenster)</p><p><kbd>Esc</kbd> Hilfe, Abend oder Fokus schließen</p>
   <small>Kürzel öffnen Werkzeuge. Ausgespielt wird erst mit deiner Freigabe.</small></aside>}
 </div>;
}
