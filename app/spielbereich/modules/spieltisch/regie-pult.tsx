"use client";
/* eslint-disable @next/next/no-img-element -- Authenticated GM media must never use a public optimization proxy. */
import {useEffect,useMemo,useRef,useState,type ComponentType,type CSSProperties,type ReactNode} from 'react';
import {Backpack,BookOpen,Check,ChevronRight,Dices,Eye,FileText,Film,Image as ImageIcon,KeyRound,Lightbulb,Lock,MapPin,MessageSquare,Music,NotebookPen,Play,Radio,Search,Send,Sparkles,Timer,Undo2,UserMinus,UserPlus,Users,X,Zap} from 'lucide-react';
import {castPresenceLabels,castRoleLabels,materialHowLabels,type RegieCastRole} from '@/domain/regie-workshop';
import {dialogueLine,dialogueLines,regieSearch,searchExcerpt,type RegieSearchItem} from '@/domain/regie-studio';
import {damageMarks,stressMaximum,type DamageType} from '@/domain/character-vitals';
import {threatDots,threatLabel,tierById,typeById} from '@/domain/standard-figures';
import {eventStateNames,type EventState,type MomentView} from '@/domain/command-workspace';
import {stageEffects,type StageEffect} from '@/domain/live-stage';
import {richTextToPlainText} from '@/domain/location-rich-text';
import type {RegieContext,Snapshot,StageObject,PreparedPager} from './types';
import {ThumbImage} from '../file-thumb';
import {effectLabels} from './atmosphere';
import {Face} from './tabletop/face';
import {usePult,type PultApi} from './regie-studio';
export type {PultApi};
import styles from './regie-pult.module.css';

type Crew=Snapshot['crew'];
type Vitals=NonNullable<Snapshot['vitals']>;
type Npc=RegieContext['npcs'][number];
type Material=NonNullable<RegieContext['materials']>[number];
type Possibilities=NonNullable<RegieContext['possibilitiesData']>;
type Insight=Possibilities['insights'][number];
type SceneEvent=Possibilities['events'][number];
type InteractionCard=Possibilities['cards'][number];
type Placed=Exclude<StageObject,{kind:'note'}>;
type Run=(body:Record<string,unknown>,recipients?:string[]|null,done?:string)=>Promise<boolean>;
export type TextView=ComponentType<{value:string;empty:string}>;
const plain=(v:string)=>richTextToPlainText(v).replace(/\s+/g,' ').trim();
const nameOf=(crew:Crew)=>(id:string)=>crew.find(m=>m.id===id)?.name||'?';

/** Hands the desk's controls to the window (search hits, quick pager), which lives outside the desk's context. */
export function PultBridge({onReady}:{onReady:(api:PultApi)=>void}){const api=usePult();useEffect(()=>{onReady(api);},[api,onReady]);return null;}

/* ───────────── Kopf: Szenenfolge, Ort, Suche ───────────── */

export function PultTimeline({scenes,stageSceneId,viewedId,onView}:{scenes:{id:string;title:string}[];stageSceneId:string;viewedId:string;onView:(id:string)=>void}){
 const running=scenes.findIndex(s=>s.id===stageSceneId);
 return <nav className={styles.timeline} aria-label="Szenen des Abends">
  {scenes.map((s,i)=><button type="button" key={s.id} data-timeline-scene={s.id} aria-current={s.id===viewedId?'true':undefined} data-state={s.id===stageSceneId?'live':running>=0&&i<running?'done':'next'} title={s.title+(s.id===stageSceneId?' · läuft am Tisch':'')} onClick={()=>onView(s.id)}>
   <span>{String(i+1).padStart(2,'0')}</span>{s.id===viewedId&&<strong>{s.title}</strong>}{running>=0&&i<running&&<Check size={12} aria-hidden="true"/>}
  </button>)}
 </nav>;
}

type SceneEntry={id:string;title:string;image?:string};
/** New look: the evening as a row of cards, each with picture, number and title. `extra` are improvised scenes in use. */
export function SceneCards({scenes,extra,extraLabel='Zwischendurch',stageSceneId,viewedId,onView}:{scenes:SceneEntry[];extra:SceneEntry[];extraLabel?:string;stageSceneId:string;viewedId:string;onView:(id:string)=>void}){
 const running=scenes.findIndex(s=>s.id===stageSceneId),row=useRef<HTMLElement>(null);
 useEffect(()=>{row.current?.querySelector<HTMLElement>('[aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'});},[viewedId]);
 const card=(s:SceneEntry,number:string,state:'live'|'done'|'next')=><button type="button" key={s.id} data-timeline-scene={s.id} aria-current={s.id===viewedId?'true':undefined} data-state={state} title={s.title+(state==='live'?' · läuft am Tisch':'')} onClick={()=>onView(s.id)}>
  {s.image&&<ThumbImage id={s.image}/>}<span>{number}{state==='live'?' läuft':state==='done'?' gespielt':''}</span><strong>{s.title}</strong>
 </button>;
 return <nav ref={row} className={styles.sceneCards} aria-label="Szenen des Abends">
  {scenes.map((s,i)=>card(s,String(i+1).padStart(2,'0'),s.id===stageSceneId?'live':running>=0&&i<running?'done':'next'))}
  {extra.map(s=>card(s,extraLabel,s.id===stageSceneId?'live':'next'))}
 </nav>;
}

export function PultPlace({title,state,running,onStart,busy}:{title?:string;state?:string;running:boolean;onStart:()=>void;busy:boolean}){
 const {openCard}=usePult();
 return <div className={styles.place}>
  {title&&<button type="button" className={styles.placeChip} onClick={()=>openCard('fuehrung','[data-area="locations"]')} title="Orte dieser Szene"><MapPin size={14} aria-hidden="true"/><strong>{title}</strong>{state&&<small>{state}</small>}</button>}
  {running?<span className={styles.liveBadge}><Play size={12} aria-hidden="true"/> Läuft am Tisch</span>:<button type="button" className={styles.primary} disabled={busy} onClick={onStart}><Play size={14}/> Szene starten</button>}
 </div>;
}

const searchIcons={npc:Users,place:MapPin,material:ImageIcon,insight:Lightbulb,passage:BookOpen,line:MessageSquare,pager:Radio,vision:Sparkles,event:Zap,card:ChevronRight,check:Dices};
const searchKinds={npc:'Figur',place:'Ort',material:'Material',insight:'Wissen',passage:'Erzählung',line:'Dialog',pager:'Pager',vision:'Vision',event:'Ereignis',card:'Wenn …',check:'Probe'};
/** Quick search over the whole scene: what the players just said, found in a second. Picking only shows, never plays. */
export function PultSearch({items,onPick}:{items:RegieSearchItem[];onPick:(item:RegieSearchItem)=>void}){
 const [query,setQuery]=useState(''),[open,setOpen]=useState(false),[index,setIndex]=useState(0);
 const results=useMemo(()=>regieSearch(items,query),[items,query]);
 const box=useRef<HTMLDivElement>(null);
 useEffect(()=>{const away=(e:MouseEvent)=>{if(!box.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('mousedown',away);return()=>document.removeEventListener('mousedown',away);},[]);
 const pick=(item:RegieSearchItem)=>{onPick(item);setOpen(false);(document.activeElement as HTMLElement|null)?.blur();};
 return <div className={styles.search} ref={box} data-regie-search="true">
  <Search size={16} aria-hidden="true"/>
  <input type="search" role="combobox" aria-expanded={open&&!!query} aria-controls="regie-suche-ergebnisse" aria-label="Suche in der Szene" placeholder="Name, Ort, Gegenstand, Wissen …" value={query}
   onChange={e=>{setQuery(e.target.value);setIndex(0);setOpen(true);}} onFocus={()=>setOpen(true)}
   onKeyDown={e=>{
    if(e.key==='ArrowDown'){e.preventDefault();setIndex(i=>Math.min(results.length-1,i+1));}
    else if(e.key==='ArrowUp'){e.preventDefault();setIndex(i=>Math.max(0,i-1));}
    else if(e.key==='Enter'&&results[index]){e.preventDefault();pick(results[index]);}
    else if(e.key==='Escape'){if(query)setQuery('');else{setOpen(false);e.currentTarget.blur();}e.preventDefault();}
   }}/>
  <kbd aria-hidden="true">/</kbd>
  {open&&query.trim()&&<div className={styles.results} id="regie-suche-ergebnisse" role="listbox" aria-label="Treffer">
   {results.length?results.map((r,i)=>{const Icon=searchIcons[r.kind];return <button type="button" role="option" aria-selected={i===index} key={r.kind+':'+r.id} data-search-hit={r.kind} onMouseEnter={()=>setIndex(i)} onClick={()=>pick(r)}>
    <Icon size={15} aria-hidden="true"/><span><strong>{r.title}</strong><small>{searchKinds[r.kind]}{r.hint?' · '+r.hint:''}</small>{r.text&&<em>{searchExcerpt(r.text,query)}</em>}</span></button>;})
    :<p role="status">Nichts gefunden.</p>}
  </div>}
 </div>;
}

/* ───────────── Mitte: Spieler, Beteiligte, Gegner ───────────── */

function Track({label,value,max,kind,onMinus,onPlus,minusLabel,plusLabel,busy,minusOff,plusOff}:{label:string;value:number|null;max:number|null;kind:'blood'|'will';onMinus:()=>void;onPlus:()=>void;minusLabel:string;plusLabel:string;busy:boolean;minusOff:boolean;plusOff:boolean}){
 const total=Math.min(max??0,20);
 return <div className={styles.track} data-track={kind}>
  <span className={styles.trackLabel}>{label} <b>{value??'–'}/{max??'–'}</b></span>
  <span className={styles.pips} aria-hidden="true">{Array.from({length:total},(_,i)=><i key={i} data-on={value!==null&&i<value}/>)}</span>
  <button type="button" className={styles.mini} aria-label={minusLabel} disabled={busy||minusOff} onClick={onMinus}>−</button>
  <button type="button" className={styles.mini} aria-label={plusLabel} disabled={busy||plusOff} onClick={onPlus}>+</button>
 </div>;
}

/** Opens the full player tool at this character and unfolds the sheet or the inventory there. In the `narrow` right column it goes straight to it. */
export function openPlayerTool(openTool:PultApi['openTool'],id:string,part:'sheet'|'inventory',narrow=false){
 const block='[data-player-block="'+CSS.escape(id)+'"]';openTool('players',block);
 let tries=0;const tick=()=>{const button=document.querySelector<HTMLButtonElement>(block+' [data-open-'+part+']');if(button){if(button.getAttribute('aria-pressed')!=='true')button.click();if(narrow)window.setTimeout(()=>button.scrollIntoView({block:'start',behavior:'smooth'}),160);}else if(++tries<20)requestAnimationFrame(tick);};requestAnimationFrame(tick);
}

/**
 * One card per player character: blood, willpower and health with −/+, and the quick ways to the detailed tools.
 * `seat` belongs to the new look: colour and picture of the figure as everybody sees it on the 3D table.
 */
export function PlayerCards({vitals,crew,busy,run,onPager,seat}:{vitals?:Vitals;crew:Crew;busy:boolean;run:Run;onPager:(memberId:string)=>void;seat?:(characterId:string)=>{color:string;src:string}}){
 const {openTool}=usePult();
 if(!vitals)return <p className={styles.muted}>Zustandswerte werden geladen …</p>;
 if(!vitals.characters.length)return <p className={styles.muted}>Noch keine spielbereite Figur am Tisch.</p>;
 const char=(id:string,command:Record<string,unknown>,done:string)=>run({action:'vitals',characterId:id,command},null,done);
 const openPlayer=(id:string,part:'sheet'|'inventory')=>openPlayerTool(openTool,id,part,!!seat);
 return <>{vitals.characters.map(c=>{const b=c.vitals.blood,w=c.vitals.willpower,h=c.vitals.health,presence=crew.find(m=>m.id===c.ownerId)?.presence||'offline',at=seat?.(c.id);
  const contact=([['Pager an ',Radio,()=>onPager(c.ownerId)],['Vision oder Brief an ',Sparkles,()=>openTool('whispers')]] as const).map(([label,Icon,open])=><button type="button" key={label} onClick={open} aria-label={label+c.ownerName} title={at?label+c.ownerName:undefined}><Icon size={14}/></button>);
  return <article key={c.id} className={styles.person} data-person="player" data-player-card={c.id} data-status={h.status} style={at?{'--seat':at.color} as CSSProperties:undefined}>
   <header>{at?<Face name={c.title} src={at.src} presence={presence}/>:<span className={styles.dot} data-state={presence} aria-hidden="true"/>}<div><h3>{c.title}</h3><small>{c.ownerName}</small></div>{at&&<div className={styles.actions}>{contact}</div>}</header>
   <Track label="Blut" kind="blood" value={b.current} max={b.max} busy={busy} minusLabel={c.title+': 1 Blut ausgeben'} plusLabel={c.title+': 1 Blut dazu'} minusOff={!b.current||c.bloodRemaining===0} plusOff={b.current===null||b.max===null||b.current===b.max}
    onMinus={()=>void char(c.id,{op:'blood.spend',amount:1},c.title+': −1 Blut.')} onPlus={()=>void char(c.id,{op:'blood.gain',amount:1},c.title+': +1 Blut.')}/>
   <Track label="Willenskraft" kind="will" value={w.temporary} max={w.permanent} busy={busy} minusLabel={c.title+': Willenskraft einsetzen'} plusLabel={c.title+': Willenskraft zurück'} minusOff={w.permanent===null||!w.temporary} plusOff={w.permanent===null||w.temporary===null||w.temporary>=w.permanent}
    onMinus={()=>void char(c.id,{op:'willpower.spend'},c.title+': −1 Willenskraft.')} onPlus={()=>void char(c.id,{op:'willpower.regain',amount:1},c.title+': +1 Willenskraft.')}/>
   <div className={styles.health}>
    <span className={styles.trackLabel}>Gesundheit <b data-level={h.status==='active'&&!h.track.length?'ok':'hurt'}>{h.status==='active'?h.level+(h.penalty?' '+h.penalty:''):h.status==='torpor'?'Starre':'Endgültiger Tod'}</b></span>
    <span className={styles.boxes} role="img" aria-label={'Gesundheit '+h.level}>{Array.from({length:7},(_,i)=><i key={i} data-type={h.track[i]||''}>{h.track[i]?damageMarks[h.track[i] as DamageType]:''}</i>)}</span>
    {([['bashing','Wucht'],['lethal','Tödlich'],['aggravated','Schwer']] as const).map(([type,label])=><button type="button" key={type} className={styles.mini} aria-label={c.title+': 1 '+label} title={'1 Stufe '+label} disabled={busy} onClick={()=>void char(c.id,{op:'damage',type,levels:1},c.title+': 1 Stufe '+label+'.')}>{damageMarks[type]}</button>)}
    <button type="button" className={styles.mini} aria-label={c.title+': 1 Stufe heilen'} title="1 Stufe heilen" disabled={busy||!h.track.length} onClick={()=>void char(c.id,{op:'heal',levels:1},c.title+': 1 Stufe geheilt.')}>✚</button>
   </div>
   {c.stress.value>0&&<p className={styles.note}>Stress {c.stress.value}/{stressMaximum} · {c.stress.label}</p>}
   <div className={styles.actions}>
    <button type="button" onClick={()=>openTool('checks')} data-player-check={c.id}><Dices size={14}/> Probe</button>
    <button type="button" onClick={()=>openPlayer(c.id,'sheet')}><FileText size={14}/> Bogen</button>
    <button type="button" onClick={()=>openPlayer(c.id,'inventory')}><Backpack size={14}/> Inventar</button>
    {!at&&contact}
   </div>
  </article>;})}</>;
}

const roleLine=(role:RegieCastRole)=>(['wants','hides','intervenes'] as const).filter(k=>role[k].trim()).map(k=><span key={k}><b>{castRoleLabels[k]}:</b> {role[k].trim()} </span>);
/** Cast of the scene: who is there, what they want, what they hide; appear, leave, speak, show their values. */
export function CastCards({npcs,objects,crew,materials,busy,onAppear,onLeave}:{npcs:Npc[];objects:Placed[];crew:Crew;materials:Material[];busy:boolean;onAppear:(n:Npc)=>void;onLeave:(id:string,title:string)=>void}){
 const {openTool,openCard,setSpeaker}=usePult();
 return <>{npcs.map(n=>{const placed=objects.find(o=>o.kind==='npc'&&o.sourceId===n.id),live=!!placed&&placed.visibility==='group',presence=n.cast?.presence||'start';
  const gives=materials.filter(m=>m.use?.how==='handover'&&m.use.byNpc===n.title);
  return <article key={n.id} className={styles.person} data-person="npc" data-cast-card={n.id} data-live={live||undefined} data-presence={presence}>
   <header><img className={styles.portrait} src={n.image} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden';}}/><div><h3>{n.title}</h3><small>{live?'Am Tisch · '+(placed!.recipients===null?'alle':placed!.recipients.map(nameOf(crew)).join(', ')):placed?'Liegt nur für dich':castPresenceLabels[presence]}</small></div></header>
   {n.cast?<p className={styles.role}>{roleLine(n.cast.role)}</p>:n.summary&&<p className={styles.role}>{n.summary}</p>}
   <div className={styles.actions}>
    {placed?<button type="button" disabled={busy} onClick={()=>onLeave(placed.id,n.title)}><UserMinus size={14}/> Abtreten</button>:<button type="button" className={styles.primary} disabled={busy} onClick={()=>onAppear(n)}><UserPlus size={14}/> Auftreten</button>}
    <button type="button" onClick={()=>{setSpeaker(n.id);openCard('dialoge');}} data-cast-dialogue={n.id}><MessageSquare size={14}/> Dialog</button>
    <button type="button" onClick={()=>openTool('npcs','[data-npc="'+CSS.escape(n.id)+'"]')} data-npc-open={n.id}><Dices size={14}/> Werte & Würfel</button>
    {gives.map(m=><button type="button" key={m.elementId} onClick={()=>openTool('Szenenmaterial','[data-material="'+CSS.escape(m.elementId)+'"]')}><KeyRound size={14}/> übergibt {m.title}</button>)}
   </div>
  </article>;})}</>;
}

/** Prepared opponents and standard figures; inserted, rolled and damaged in the figures tool. */
export function FoeCards({figures}:{figures:NonNullable<RegieContext['scene']['standardFigures']>}){
 const {openTool}=usePult();
 return <>{figures.map(f=>{const t=typeById(f.typeId),tier=tierById(f.tierId);return <article key={f.id} className={styles.person} data-person="foe" data-foe-card={f.id}>
  <header><div><h3>{t?.name||f.typeId}{f.count>1?' ×'+f.count:''}</h3><small>Gegner{t?` · ${threatDots(t.threat)} ${threatLabel(t.threat)}`:''} · {tier?.label||f.tierId} · vorbereitet</small></div></header>
  <div className={styles.actions}><button type="button" className={styles.primary} onClick={()=>openTool('figures')}><UserPlus size={14}/> Einsetzen</button><button type="button" onClick={()=>openTool('figures')}><Dices size={14}/> Würfeln & Schaden</button></div>
 </article>;})}</>;
}

/* ───────────── Mitte unten: Wissen, Ereignisse ───────────── */

const insightPrefix='Erkenntnis entdeckt: ';
/** Who has discovered an insight this evening, read back from the evening's moments. */
export function discoveredBy(moments:MomentView[],insight:Insight):string[]{
 return moments.filter(m=>m.kind==='note'&&m.text.startsWith(insightPrefix+insight.title+' · ')).map(m=>m.text.slice((insightPrefix+insight.title+' · ').length));
}
export const insightMomentText=(insight:Insight,who:string)=>insightPrefix+insight.title+' · '+who;
const availability={known:'bekannt',discoverable:'entdeckbar',gm:'nur du'} as const;
export function KnowledgePanel({insights,moments,crew,busy,canRecord,onDiscover,Text}:{insights:Insight[];moments:MomentView[];crew:Crew;busy:boolean;canRecord:boolean;onDiscover:(i:Insight,target:string[]|null)=>void;Text:TextView}){
 const [open,setOpen]=useState('');
 if(!insights.length)return <p className={styles.muted}>Für diese Szene sind keine Erkenntnisse vorbereitet.</p>;
 return <ul className={styles.knowledge} aria-label="Wissen und Geheimnisse">{insights.map(i=>{const found=discoveredBy(moments,i);return <li key={i.id} data-insight={i.id} data-availability={i.availability}>
  <button type="button" className={styles.knowRow} aria-expanded={open===i.id} onClick={()=>setOpen(old=>old===i.id?'':i.id)}><span className={styles.badge} data-kind={i.availability}>{availability[i.availability]}</span><strong>{i.title}</strong>{found.length>0&&<small className={styles.found}>entdeckt · {found.join(', ')}</small>}</button>
  {open===i.id&&<div className={styles.knowDetail}>
   <Text value={i.text} empty=""/>
   {i.howFound.trim()&&<p><b>Fundweg:</b> {i.howFound}</p>}
   {i.clueTitle&&<p><b>Hinweis-Akte:</b> {i.clueTitle}</p>}
   {i.availability!=='gm'&&<div className={styles.actions} role="group" aria-label={'Entdeckt von: '+i.title}>
    <span className={styles.muted}>Entdeckt von</span>
    <button type="button" disabled={busy||!canRecord} onClick={()=>onDiscover(i,null)}>Alle</button>
    {crew.map(m=><button type="button" key={m.id} disabled={busy||!canRecord} onClick={()=>onDiscover(i,[m.id])}>{m.name}</button>)}
    {!canRecord&&<small className={styles.muted}>Starte zuerst die Szene am Tisch.</small>}
   </div>}
  </div>}
 </li>;})}</ul>;
}

const minutes=(ms:number)=>{const s=Math.max(0,Math.round(ms/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
/** The latest state of each prepared event this evening (the moments are the event log). */
export function eventStateOf(moments:MomentView[],id:string):{state:EventState;at:string}|null{
 const last=moments.filter(m=>m.kind==='event'&&m.eventId===id&&m.eventState).sort((x,y)=>x.occurredAt.localeCompare(y.occurredAt)).at(-1);
 return last?{state:last.eventState!,at:last.occurredAt}:null;
}
export function EventsPanel({events,moments,busy,canRecord,onState}:{events:SceneEvent[];moments:MomentView[];busy:boolean;canRecord:boolean;onState:(e:SceneEvent,state:EventState)=>void}){
 const [now,setNow]=useState(()=>Date.now()),[open,setOpen]=useState('');
 const timing=events.some(e=>e.timerMinutes&&eventStateOf(moments,e.id)?.state==='triggered');
 useEffect(()=>{if(!timing)return;const t=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(t);},[timing]);
 if(!events.length)return <p className={styles.muted}>Für diese Szene sind keine Ereignisse vorbereitet.</p>;
 return <ul className={styles.events} aria-label="Ereignisse">{events.map(e=>{const st=eventStateOf(moments,e.id),left=st?.state==='triggered'&&e.timerMinutes?new Date(st.at).getTime()+e.timerMinutes*60000-now:null;
  return <li key={e.id} data-event={e.id} data-state={st?.state||'ready'}>
   <div className={styles.eventRow}>
    <button type="button" className={styles.eventTitle} aria-expanded={open===e.id} onClick={()=>setOpen(old=>old===e.id?'':e.id)}>{e.timerMinutes?<Timer size={15} aria-hidden="true"/>:<Zap size={15} aria-hidden="true"/>}<strong>{e.title}</strong></button>
    {left!==null&&<span className={styles.timer} data-over={left<=0||undefined} role="timer" aria-label={'Restzeit '+e.title}>{left>0?minutes(left):'abgelaufen'}</span>}
    {st&&<small className={styles.muted}>{eventStateNames[st.state]}</small>}
    {(!st||st.state==='postponed')&&<button type="button" className={styles.primary} disabled={busy||!canRecord} onClick={()=>onState(e,'triggered')}>Auslösen</button>}
   </div>
   {open===e.id&&<div className={styles.knowDetail}>
    {e.trigger.trim()&&<p><b>Auslöser:</b> {e.trigger}</p>}{e.effect.trim()&&<p><b>Wirkung:</b> {e.effect}</p>}{e.followUps.trim()&&<p><b>Folgen:</b> {e.followUps}</p>}
    <p className={styles.muted}>{e.scope==='scene'?'Nur diese Szene':e.scope==='evening'?'Den ganzen Abend':'Über mehrere Abende'}{e.timerMinutes?' · Timer '+e.timerMinutes+' min'+(e.timerVisible?' (für Spieler gedacht, am Tisch noch nicht sichtbar)':''):''}</p>
    <div className={styles.actions}>
     {st?.state!=='postponed'&&<button type="button" disabled={busy||!canRecord} onClick={()=>onState(e,'postponed')}>Verschieben</button>}
     <button type="button" disabled={busy||!canRecord} onClick={()=>onState(e,'skipped')}>Überspringen</button>
     <button type="button" disabled={busy||!canRecord} onClick={()=>onState(e,'discarded')}>Verwerfen</button>
     {!canRecord&&<small className={styles.muted}>Starte zuerst die Szene am Tisch.</small>}
    </div>
   </div>}
  </li>;})}</ul>;
}

/* ───────────── Links: Dialoge und Wenn … ───────────── */

const saidKey=(sceneId:string)=>'chroniplay:regie-gesagt:'+sceneId;
/** Dialogue card: one cast member at a time, prepared lines to tap (said lines go quiet), and the role at a glance. */
export function DialogueCard({sceneId,npcs,objects,notes,Text}:{sceneId:string;npcs:Npc[];objects:Placed[];notes:string;Text:TextView}){
 const {speaker,setSpeaker}=usePult();
 const [said,setSaid]=useState<string[]>([]);
 useEffect(()=>{try{queueMicrotask(()=>setSaid(JSON.parse(sessionStorage.getItem(saidKey(sceneId))||'[]')));}catch{/* optional */}},[sceneId]);
 const toggle=(key:string)=>setSaid(old=>{const next=old.includes(key)?old.filter(k=>k!==key):[...old,key];try{sessionStorage.setItem(saidKey(sceneId),JSON.stringify(next));}catch{/* optional */}return next;});
 const live=(id:string)=>objects.some(o=>o.kind==='npc'&&o.sourceId===id&&o.visibility==='group');
 const current=npcs.find(n=>n.id===speaker)||npcs.find(n=>live(n.id))||npcs[0];
 return <div className={styles.dialogue}>
  {npcs.length>0&&<nav className={styles.speakers} aria-label="Figur im Gespräch">{npcs.map(n=><button type="button" key={n.id} aria-pressed={current?.id===n.id} data-speaker={n.id} onClick={()=>setSpeaker(n.id)}>{live(n.id)&&<span className={styles.liveDot} aria-label="am Tisch"/>}{n.title}<small>{live(n.id)?'am Tisch':n.cast?castPresenceLabels[n.cast.presence]:''}</small></button>)}</nav>}
  {current?<article data-dialogue-npc={current.id}>
   {(()=>{const lines=dialogueLines(current.cast?.dialogue||'');return lines.length?<><p className={styles.kicker}>Sätze · antippen = gesagt</p><ol className={styles.lines}>{lines.map((line,i)=>{const {label,text}=dialogueLine(line),key=current.id+':'+i;return <li key={key}><button type="button" aria-pressed={said.includes(key)} data-line={key} onClick={()=>toggle(key)}>{label&&<small>{label}</small>}<span>{text}</span></button></li>;})}</ol></>:<p className={styles.muted}>Für {current.title} sind keine Sätze vorbereitet.</p>;})()}
   {current.cue.trim()&&<div className={styles.qa}><b>Einsatz</b><Text value={current.cue} empty=""/></div>}
   {current.cast&&(Object.keys(castRoleLabels) as (keyof RegieCastRole)[]).filter(k=>current.cast!.role[k].trim()).map(k=><div key={k} className={styles.qa} data-role={k}><b>{castRoleLabels[k]}</b>{current.cast!.role[k]}</div>)}
   {current.cast?.cardNote.trim()&&<div className={styles.qa} data-role="card"><b>Auf der Spielerkarte in dieser Szene</b>{current.cast.cardNote}</div>}
   {current.gmBody.trim()&&<details className={styles.qa}><summary><b>SL-Wissen aus der Akte</b></summary><Text value={current.gmBody} empty=""/></details>}
  </article>:<p className={styles.muted}>Mit dieser Szene sind keine Figuren verknüpft.</p>}
  {plain(notes)&&<section className={styles.freeText} aria-label="Dialoghilfen"><p className={styles.kicker}>Dialoghilfen</p><Text value={notes} empty=""/></section>}
 </div>;
}

const linkIcons={material:ImageIcon,insight:Lightbulb,check:Dices,event:Zap};
/** „Wenn die Spieler …“: open one card and everything it needs is at hand (material, knowledge, check, event). */
export function WhenCards({cards,freeText,notes,Text}:{cards:InteractionCard[];freeText:string;notes:RegieContext['notes'];Text:TextView}){
 const {openTool}=usePult();
 const [open,setOpen]=useState('');
 const go=(kind:keyof typeof linkIcons,id:string)=>{
  if(kind==='material')openTool('Szenenmaterial','[data-material="'+CSS.escape(id)+'"]');
  else if(kind==='check')openTool('checks');
  else{const el=document.querySelector<HTMLElement>('[data-'+kind+'="'+CSS.escape(id)+'"]');if(el){el.scrollIntoView({block:'center',behavior:'smooth'});el.dataset.flash='true';window.setTimeout(()=>{delete el.dataset.flash;},1800);el.querySelector('button')?.click();}}
 };
 const other=notes.filter(n=>n.kind!=='check');
 return <div className={styles.when}>
  {cards.length?<><p className={styles.kicker}>Wenn die Spieler …</p><ul className={styles.whenList}>{cards.map(c=><li key={c.id} data-when={c.id} data-open={open===c.id||undefined}>
   <button type="button" className={styles.whenTitle} aria-expanded={open===c.id} onClick={()=>setOpen(old=>old===c.id?'':c.id)}>… {c.when.trim()||'…'}</button>
   {open===c.id&&<div className={styles.whenBody}><p>→ {c.then.trim()||'…'}</p>
    {c.links.length>0&&<div className={styles.actions}>{c.links.map(l=>{const Icon=linkIcons[l.kind];return <button type="button" key={l.kind+':'+l.id} data-when-link={l.kind} onClick={()=>go(l.kind,l.id)}><Icon size={14}/> {l.title}</button>;})}</div>}
   </div>}
  </li>)}</ul></>:<p className={styles.muted}>Für diese Szene sind keine „Wenn …“-Karten vorbereitet.</p>}
  {plain(freeText)&&<section className={styles.freeText} aria-label="Interaktion"><p className={styles.kicker}>Interaktionen</p><Text value={freeText} empty=""/></section>}
  {other.map(n=><section key={n.id} className={styles.freeText}><p className={styles.kicker}>{n.title}</p><Text value={n.text} empty=""/></section>)}
 </div>;
}

/* ───────────── Rechts: Ausspielen ───────────── */

/** Who gets it: one tap after ▶ (everyone or one player). Nothing is played before this choice. */
function AudienceChoice({crew,onPick,onCancel,label,preset}:{crew:Crew;onPick:(t:string[]|null)=>void;onCancel:()=>void;label:string;preset?:string[]|null}){
 return <div className={styles.audience} role="group" aria-label={'An wen: '+label}>
  {preset&&preset.length>0&&<button type="button" className={styles.primary} onClick={()=>onPick(preset)}>Wie vorbereitet · {preset.map(nameOf(crew)).join(', ')}</button>}
  <button type="button" className={preset&&preset.length?undefined:styles.primary} onClick={()=>onPick(null)}>Alle</button>
  {crew.map(m=><button type="button" key={m.id} onClick={()=>onPick([m.id])}>{m.name}</button>)}
  <button type="button" aria-label="Abbrechen" onClick={onCancel}><X size={14}/></button>
 </div>;
}

const materialIcons:Record<string,typeof ImageIcon>={image:ImageIcon,letter:FileText,dossier:FileText,audio:Music,video:Film,backdrop:ImageIcon,other:KeyRound};
function ReadyRow({icon:Icon,title,hint,state,children,data}:{icon:typeof ImageIcon;title:string;hint?:string;state?:'live'|'used';children:ReactNode;data:Record<string,string>}){
 return <li className={styles.ready} data-state={state} {...data}><Icon size={15} aria-hidden="true"/><span className={styles.readyText}><strong>{title}</strong>{hint&&<small>{hint}</small>}</span><span className={styles.readyActions}>{children}</span></li>;
}

export function ReadyList({materials,pagers,checks,whispers,objects,sentPagers,crew,busy,run,onPlayPager,preparedAudience}:{
 materials:Material[];pagers:PreparedPager[];checks:RegieContext['notes'];whispers:NonNullable<RegieContext['whispers']>;objects:Placed[];sentPagers:NonNullable<Snapshot['pagers']>;crew:Crew;busy:boolean;run:Run;
 onPlayPager:(p:PreparedPager,target:string[]|null)=>void;preparedAudience:(p:PreparedPager)=>string[]|null;
}){
 const {openTool}=usePult();
 const [choosing,setChoosing]=useState('');
 const who=(t:string[]|null)=>t===null?'alle':t.map(nameOf(crew)).join(', ');
 const playMaterial=(m:Material,target:string[]|null)=>{setChoosing('');
  if(m.type==='backdrop'){const fileId=m.files.find(f=>!f.missing)?.fileId;if(fileId)void run({action:'backdrop',fileId},null,'Hintergrund „'+m.title+'“ für die ganze Runde.');return;}
  void run({action:'add',kind:'document',sourceId:m.id,sourceKind:'record',visible:true,recipients:target},null,'„'+m.title+'“ freigegeben für '+who(target)+'.');};
 const groups:{id:string;title:string;items:Material[]}[]=[];
 for(const m of materials){const how=m.use?.how,key=how==='handover'?'handover:'+m.use!.byNpc:how||'none';let g=groups.find(x=>x.id===key);
  if(!g){g={id:key,title:how==='handover'?'Material · übergibt '+(m.use!.byNpc||'eine Figur'):how?'Material · '+materialHowLabels[how]:'Material',items:[]};groups.push(g);}g.items.push(m);}
 const order=['open','search','none','other'];groups.sort((x,y)=>(order.indexOf(x.id)+1||9)-(order.indexOf(y.id)+1||9));
 const empty=!materials.length&&!pagers.length&&!checks.length&&!whispers.length;
 return <div className={styles.readyWrap} aria-label="Bereit für diese Szene">
  {empty&&<p className={styles.muted}>Für diese Szene ist nichts zum Ausspielen vorbereitet.</p>}
  {groups.map(g=><section key={g.id} aria-label={g.title}><p className={styles.kicker}>{g.title}</p><ul>{g.items.map(m=>{const placed=objects.find(o=>o.sourceId===m.id),shown=placed&&placed.visibility!=='sl',held=m.holder;
   return <ReadyRow key={m.elementId} icon={materialIcons[m.type]||ImageIcon} title={m.title} state={shown?'live':held?'used':undefined} data={{'data-ready-material':m.elementId}}
    hint={held?'bei '+held.name:shown?(placed!.recipients===null?'am Tisch · alle':'am Tisch · '+who(placed!.recipients)):[m.use?.condition,m.use?.audience,m.takeable?'einsteckbar':''].filter(Boolean).join(' · ')||undefined}>
    {choosing==='m:'+m.elementId?<AudienceChoice crew={crew} label={m.title} onPick={t=>playMaterial(m,t)} onCancel={()=>setChoosing('')}/>:<>
     {shown?<button type="button" className={styles.back} disabled={busy} aria-label={m.title+' vom Tisch nehmen'} onClick={()=>void run({action:'remove',id:placed!.id},null,'„'+m.title+'“ vom Tisch genommen.')}><Undo2 size={14}/> zurück</button>
      :!held&&<button type="button" className={styles.play} disabled={busy||!!m.problem} aria-label={m.title+' ausspielen'} title={m.problem||'Ausspielen'} onClick={()=>m.type==='backdrop'?playMaterial(m,null):setChoosing('m:'+m.elementId)}><Play size={14}/></button>}
     <button type="button" className={styles.more} aria-label={m.title+': Vorschau und mehr'} onClick={()=>openTool('Szenenmaterial','[data-material="'+CSS.escape(m.elementId)+'"]')}><Eye size={14}/></button></>}
   </ReadyRow>;})}</ul></section>)}
  {checks.length>0&&<section aria-label="Proben"><p className={styles.kicker}>Proben</p><ul>{checks.map(c=><ReadyRow key={c.id} icon={Dices} title={c.title} data={{'data-ready-check':c.id}} hint={c.check?'SG '+c.check.difficulty+(c.check.targetCharacterIds.length?' · vorgesehen':''):undefined}>
   <button type="button" className={styles.play} aria-label={c.title+' ausgeben'} onClick={()=>openTool('checks')}><Play size={14}/></button></ReadyRow>)}</ul></section>}
  {whispers.length>0&&<section aria-label="Visionen und Briefe"><p className={styles.kicker}>Visionen & Briefe</p><ul>{whispers.map(w=><ReadyRow key={w.id} icon={w.kind==='vision'?Sparkles:Send} title={w.title} data={{'data-ready-whisper':w.id}} hint={(w.kind==='vision'?'Vision':'Brief')+(w.recipientIds.length?' · '+w.recipientIds.map(nameOf(crew)).join(', '):'')}>
   <button type="button" className={styles.play} aria-label={w.title+' zustellen'} onClick={()=>openTool('whispers','[data-delivery="'+CSS.escape(w.id)+'"]')}><Play size={14}/></button></ReadyRow>)}</ul></section>}
  {pagers.length>0&&<section aria-label="Pager"><p className={styles.kicker}>Pager</p><ul>{pagers.map(p=>{const sent=sentPagers.find(x=>x.id===p.id),ready=!!p.text.trim();return <ReadyRow key={p.id} icon={Radio} title={p.title||p.text.slice(0,40)||'Pager'} state={sent?'used':undefined} data={{'data-ready-pager':p.id}} hint={sent?'gesendet an '+who(sent.recipients??null):(p.sender?p.sender+' → ':'')+who(preparedAudience(p))}>
   {choosing==='p:'+p.id?<AudienceChoice crew={crew} label={p.title||'Pager'} preset={preparedAudience(p)} onPick={t=>{setChoosing('');onPlayPager(p,t);}} onCancel={()=>setChoosing('')}/>
    :sent?<button type="button" className={styles.back} disabled={busy} aria-label="Pager zurückziehen" onClick={()=>void run({action:'pagerWithdraw',id:p.id},null,'Pager zurückgezogen.')}><Undo2 size={14}/></button>
    :<><button type="button" className={styles.play} disabled={busy||!ready} aria-label={(p.title||'Pager')+' senden'} onClick={()=>setChoosing('p:'+p.id)}><Play size={14}/></button>
     <button type="button" className={styles.more} aria-label={(p.title||'Pager')+': Vorschau und Test'} onClick={()=>openTool('pager','[data-pager-play="'+CSS.escape(p.id)+'"]')}><Eye size={14}/></button></>}
  </ReadyRow>;})}</ul></section>}
 </div>;
}

type Mood=NonNullable<RegieContext['moods']>[number];
/** Atmosphere at a glance: prepared moods (picture, sound, effects in one tap), single effects and the music. */
export function AtmospherePanel({moods,backdrop,effects,music,busy,onMood,onEffect,onStopMusic}:{moods:Mood[];backdrop?:string;effects:StageEffect[];music:string;busy:boolean;onMood:(id:string)=>void;onEffect:(e:StageEffect)=>void;onStopMusic:()=>void}){
 const {openTool}=usePult();
 return <section className={styles.atmo} aria-label="Atmosphäre">
  <p className={styles.kicker}>Atmosphäre</p>
  {moods.length>0&&<div className={styles.moods}>{moods.map(m=><button type="button" key={m.id} data-mood-quick={m.id} disabled={busy} aria-pressed={!!m.backdrop&&m.backdrop.fileId===backdrop} onClick={()=>onMood(m.id)} title={[m.backdrop?'Bild':'',m.effects.length?m.effects.map(e=>effectLabels[e]).join(', '):'',m.youtube.length?'Musik':''].filter(Boolean).join(' · ')}>{m.name}</button>)}</div>}
  <div className={styles.effects} role="group" aria-label="Effekte">{stageEffects.map(e=><button type="button" key={e} aria-pressed={effects.includes(e)} disabled={busy} onClick={()=>onEffect(e)}>{effectLabels[e]}</button>)}</div>
  <div className={styles.music}><Music size={14} aria-hidden="true"/><span>{music||'Keine Musik'}</span>{music&&<button type="button" className={styles.mini} aria-label="Musik für alle stoppen" disabled={busy} onClick={onStopMusic}>■</button>}<button type="button" className={styles.link} onClick={()=>openTool('music')}>Musik wählen</button></div>
 </section>;
}

/** Spontaneous tools and a quick note for the evening's record. */
export function SpontanPanel({busy,canNote,onNote}:{busy:boolean;canNote:boolean;onNote:(text:string)=>Promise<boolean>}){
 const {openTool}=usePult();
 const [note,setNote]=useState('');
 return <section className={styles.spontan} aria-label="Spontan">
  <p className={styles.kicker}>Spontan</p>
  <div className={styles.spontanGrid}>
   <button type="button" onClick={()=>openTool('Pager · spontan')}><Radio size={15}/> Pager</button>
   <button type="button" onClick={()=>openTool('material')}><ImageIcon size={15}/> Material</button>
   <button type="button" onClick={()=>openTool('figures')}><Users size={15}/> Figur</button>
   <button type="button" onClick={()=>openTool('checks')}><Dices size={15}/> Probe</button>
   <button type="button" onClick={()=>openTool('backdrop')}><Lock size={15}/> Bühnenbild</button>
  </div>
  <form className={styles.noteForm} onSubmit={e=>{e.preventDefault();const t=note.trim();if(t)void onNote(t).then(ok=>{if(ok)setNote('');});}}>
   <NotebookPen size={15} aria-hidden="true"/><input aria-label="Notiz für den Abend" placeholder="Notiz festhalten …" value={note} maxLength={3000} onChange={e=>setNote(e.target.value)}/>
   <button type="submit" disabled={busy||!canNote||!note.trim()}>Festhalten</button>
  </form>
 </section>;
}
