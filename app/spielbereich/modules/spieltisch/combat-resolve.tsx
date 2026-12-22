"use client";
import {useEffect,useRef,useState} from 'react';
import {HeartCrack,Shield,Swords,X} from 'lucide-react';
import {damageKindLabels} from '@/domain/weapon-rules';
import {api} from '../api-client';
import type {LiveFigure} from '@/domain/standard-figures';
import {openDamage,type CombatRun} from './combat-client';
import type {DiceEvent} from './types';
import styles from './combat.module.css';

type Figure={id:string;title:string;ownerName:string};
/** Spielleitung: ein Schadenswurf wartet, bis klar ist, wen er trifft. Erst dann wird absorbiert und eingetragen. */
export function CombatResolve({sessionId,events,figures,busy,run,inWindow=false}:{sessionId:string;inWindow?:boolean;events:readonly DiceEvent[];figures:readonly Figure[];busy:boolean;run:CombatRun}){
 const [openId,setOpenId]=useState(''),[skipped,setSkipped]=useState<string[]>([]);
 const waiting=openDamage(events).filter(e=>!skipped.includes(e.id)),current=events.find(e=>e.id===openId),next=waiting.at(-1);
 return <>
  {next&&!openId&&<div className={styles.notice} data-window={inWindow||undefined} role="status"><Swords aria-hidden="true"/><span><small>{next.authorName} · Treffer{waiting.length>1?' (+'+(waiting.length-1)+')':''}</small><strong>{next.combatRef!.itemName}: {next.result.netSuccesses} {next.result.netSuccesses===1?'Stufe':'Stufen'}, {damageKindLabels[next.combatRef!.damageKind!].toLowerCase()}</strong></span><button type="button" onClick={()=>setOpenId(next.id)}>Abwickeln</button><button type="button" aria-label="Treffer nicht abwickeln" title="Nicht abwickeln" onClick={()=>setSkipped(old=>[...old,next.id])}><X/></button></div>}
  {current&&<ResolveDialog key={current.id} sessionId={sessionId} event={current} figures={figures} busy={busy} run={run} onClose={()=>setOpenId('')}/>}
 </>;
}
function ResolveDialog({sessionId,event,figures,busy,run,onClose}:{sessionId:string;event:DiceEvent;figures:readonly Figure[];busy:boolean;run:CombatRun;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),hit=event.combatRef!,done=hit.resolution;
 const [kind,setKind]=useState<'character'|'figure'|'manual'>(hit.npc&&figures.length?'character':'manual'),[characterId,setCharacterId]=useState(figures[0]?.id??''),[name,setName]=useState('Gegner'),[victim,setVictim]=useState<'mortal'|'vampire'>('mortal'),[values,setValues]=useState({stamina:2,fortitude:0,armor:0}),[open,setOpen]=useState(!!hit.npc&&!!figures.length),[error,setError]=useState('');
 const [npcs,setNpcs]=useState<LiveFigure[]>([]),[npcId,setNpcId]=useState('');
 const [eventId]=useState(()=>crypto.randomUUID());
 useEffect(()=>{const el=ref.current;if(el&&!el.open)el.showModal();return()=>el?.close();},[]);
 // Trifft eine Spielerfigur, liegt fast immer ein eingesetzter Gegner am nächsten: seine Werte sind schon da.
 useEffect(()=>{let live=true;void api<{figures:LiveFigure[]}>('/api/live-figures?sessionId='+encodeURIComponent(sessionId)).then(({figures:list})=>{if(!live||!list.length)return;setNpcs(list);setNpcId(list[0].id);if(!hit.npc)setKind(old=>old==='manual'?'figure':old);}).catch(()=>{/* Ohne Liste bleiben Spielerfigur und Eingabe von Hand. */});return()=>{live=false;};},[sessionId,hit.npc]);
 const send=async(body:Record<string,unknown>,close=false)=>{const result=await run(body);if(!result.ok)setError(result.error);else{setError('');if(close)onClose();}};
 const number=(key:'stamina'|'fortitude'|'armor',label:string)=><label className={styles.number}><span>{label}</span><input type="number" min={0} max={10} value={values[key]} onChange={e=>setValues(old=>({...old,[key]:Math.max(0,Math.min(10,Math.trunc(Number(e.target.value)||0)))}))}/></label>;
 return <dialog ref={ref} className={styles.dialog} data-narrow aria-label={'Treffer abwickeln: '+hit.itemName} onCancel={onClose} onKeyDown={e=>e.stopPropagation()}>
  <header className={styles.dialogHead}><span className={styles.dialogImage}><Swords aria-hidden="true"/></span><div><small>{npcs.find(f=>f.id===hit.figureId)?.label??event.authorName} trifft · {hit.itemName}</small><h2>{event.result.netSuccesses} {event.result.netSuccesses===1?'Stufe':'Stufen'} {damageKindLabels[hit.damageKind!]}</h2></div><button type="button" aria-label="Fenster schließen" onClick={onClose}><X/></button></header>
  {done?<div className={styles.single}><p className={styles.verdict}><Shield aria-hidden="true"/><strong>{done.name}</strong> {done.levels?<>nimmt <b>{done.levels} {done.levels===1?'Stufe':'Stufen'} {damageKindLabels[done.kind]}</b>.</>:'widersteht dem Schaden vollständig.'}</p>{done.victim==='vampire'&&done.kind==='bashing'&&<p className={styles.lead}>Kainiten halbieren Wuchtschaden nach der Absorption. Das ist hier schon eingerechnet.</p>}</div>
  :<div className={styles.single}>
   <fieldset className={styles.choice}><legend>Wen trifft es?</legend><div><label data-on={kind==='figure'||undefined} data-off={!npcs.length||undefined}><input type="radio" name="ziel" disabled={!npcs.length} checked={kind==='figure'} onChange={()=>{setKind('figure');setOpen(false);}}/><span>Eingesetzter Gegner</span><small>{npcs.length?'Werte der Figur':'keiner im Spiel'}</small></label><label data-on={kind==='manual'||undefined}><input type="radio" name="ziel" checked={kind==='manual'} onChange={()=>{setKind('manual');setOpen(false);}}/><span>Anderer NSC</span><small>Werte eingeben</small></label><label data-on={kind==='character'||undefined} data-off={!figures.length||undefined}><input type="radio" name="ziel" disabled={!figures.length} checked={kind==='character'} onChange={()=>{setKind('character');setOpen(true);}}/><span>Spielerfigur</span><small>Werte aus dem Bogen</small></label></div></fieldset>
   {kind==='character'?<label className={styles.field}><span>Figur</span><select value={characterId} onChange={e=>setCharacterId(e.target.value)}>{figures.map(f=><option key={f.id} value={f.id}>{f.title} · {f.ownerName}</option>)}</select></label>
   :kind==='figure'?<label className={styles.field}><span>Gegner</span><select value={npcId} onChange={e=>setNpcId(e.target.value)}>{npcs.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
   :<><label className={styles.field}><span>Name</span><input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><label className={styles.field}><span>Wesen</span><select value={victim} onChange={e=>setVictim(e.target.value as 'mortal'|'vampire')}><option value="mortal">Sterblicher</option><option value="vampire">Kainit</option></select></label><div className={styles.numbers}>{number('stamina','Widerstandsfähigkeit')}{victim==='vampire'&&number('fortitude','Seelenstärke')}{number('armor','Rüstung')}</div></>}
   <label className={styles.toggle}><input type="checkbox" checked={open} onChange={e=>setOpen(e.target.checked)}/><span>Absorption offen vor der Runde würfeln</span></label>
  </div>}
  <footer className={styles.dialogFoot}>{error&&<p role="alert">{error}</p>}
   {!done?<button type="button" className={styles.roll} disabled={busy||kind==='manual'&&!name.trim()||kind==='character'&&!characterId} onClick={()=>void send({action:'soak',eventId,damageId:event.id,open,target:kind==='character'?{kind,characterId}:kind==='figure'?{kind,figureId:npcId}:{kind,name:name.trim(),victim,stamina:values.stamina,fortitude:victim==='vampire'?values.fortitude:0,armor:values.armor}})}><Shield aria-hidden="true"/><span>Absorbieren</span></button>
   :(done.characterId||done.figureId)&&!done.applied&&done.levels>0?<button type="button" className={styles.roll} disabled={busy} onClick={()=>void send({action:'apply',damageId:event.id},true)}><HeartCrack aria-hidden="true"/><span>Bei {done.name} eintragen</span></button>
   :<button type="button" className={styles.roll} onClick={onClose}><span>Fertig</span></button>}
  </footer>
 </dialog>;
}
