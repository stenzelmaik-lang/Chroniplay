"use client";
import {useState} from 'react';
import {createPortal} from 'react-dom';
import {Crosshair,Dices,Droplet,RotateCw,Shield} from 'lucide-react';
import {concealmentLabels,damageKindLabels,damageText,rangeMeters,type CombatView} from '@/domain/weapon-rules';
import {openHit,useCombatView,type CombatRun} from './combat-client';
import {AttackDialog,CheckDialog,ReloadDialog} from './combat-dialog';
import type {DiceEvent} from './types';
import styles from './combat.module.css';

const signed=(n:number)=>n>0?'+'+n:n<0?'−'+Math.abs(n):'±0';
const weight=(grams:number)=>grams>=1000?(grams/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' kg':grams+' g';
/** Die Kennwerte einer Waffe, kurz genug für die Karte und gleich für alle am Tisch. */
export function WeaponStats({view}:{view:CombatView}){
 const w=view.weapon,loaded=view.own?.loaded;
 if(!w)return view.armor?<dl className={styles.stats} aria-label="Werte"><div><dt>Rüstung</dt><dd>+{view.armor.value}</dd></div><div><dt>Geschick</dt><dd>{signed(view.armor.dexterityPenalty)}</dd></div>{view.weightGrams!==null&&<div><dt>Gewicht</dt><dd>{weight(view.weightGrams)}</dd></div>}</dl>:null;
 return <dl className={styles.stats} aria-label="Waffenwerte">
  <div data-wide><dt>Schaden</dt><dd>{damageText(w,view.own?.ammo)}</dd></div>
  <div data-strong><dt>{w.kind==='ranged'?'Schuss':'Führung'}</dt><dd>{signed(w.accuracy)}</dd></div>
  {w.kind!=='melee'&&<div><dt>Reichweite</dt><dd>{rangeMeters(w,view.own?.ammo).normal} m</dd></div>}
  {!!w.capacity&&<div data-empty={loaded===0||undefined}><dt>Magazin</dt><dd>{loaded!==null&&loaded!==undefined?loaded+'/':''}{w.capacity}</dd></div>}
  <div><dt>Kraft ab</dt><dd>{w.minStrength}</dd></div>
  <div><dt>Tragbar</dt><dd>{concealmentLabels[w.concealment]}</dd></div>
  {view.weightGrams!==null&&<div><dt>Gewicht</dt><dd>{weight(view.weightGrams)}</dd></div>}
 </dl>;
}

/** Der spielbare Teil einer Gegenstandskarte: Werte für alle, Handlungen für die Person, der sie gehört. */
export function CombatCard({sessionId,objectId,image,actorId,events,busy,run,host}:{sessionId:string;objectId:string;image?:string;actorId:string;events:readonly DiceEvent[];busy:boolean;run:CombatRun;host:HTMLElement|null}){
 const [dialog,setDialog]=useState<'attack'|'reload'|'check'|null>(null),[itemId,setItemId]=useState('');
 const related=events.filter(e=>e.combatRef&&(!itemId||e.combatRef.itemId===itemId)),{view,reload}=useCombatView(sessionId,objectId,String(related.length)+(related.at(-1)?.id||''));
 if(view&&view.itemId!==itemId)setItemId(view.itemId);
 if(!view)return null;
 const own=view.own,hit=own?openHit(events,actorId,view.itemId):null,close=()=>setDialog(null);
 const open=(next:'attack'|'reload'|'check')=>{reload();setDialog(next);};
 const stop=(e:{stopPropagation:()=>void})=>e.stopPropagation();
 return <>
  <WeaponStats view={view}/>
  {own&&<div className={styles.cardActions} onPointerDown={stop} onClick={stop} onKeyDown={stop}>
   {own.blocked&&<p className={styles.cardNote}>{own.blocked}</p>}
   {hit&&<button type="button" className={styles.primary} data-hit disabled={busy} onClick={()=>void run({action:'damage',eventId:crypto.randomUUID(),attackId:hit.id})}><Droplet aria-hidden="true"/> Schaden würfeln</button>}
   {view.weapon&&<button type="button" className={hit?undefined:styles.primary} disabled={busy||!own.traits} onClick={()=>open('attack')}><Crosshair aria-hidden="true"/> Angreifen</button>}
   {!!view.weapon?.capacity&&!!view.weapon.ammoGroup&&<button type="button" disabled={busy||!!own.blocked||own.loaded===view.weapon.capacity&&own.ammoOptions.length<2} onClick={()=>open('reload')}><RotateCw aria-hidden="true"/> Nachladen</button>}
   {own.actions.length>0&&<button type="button" className={view.weapon?undefined:styles.primary} disabled={busy} onClick={()=>open('check')}><Dices aria-hidden="true"/> {view.weapon?'Weitere Proben':'Probe würfeln'}</button>}
  </div>}
  {own&&dialog&&host&&createPortal(dialog==='attack'?<AttackDialog view={view} own={own} image={image} busy={busy} run={run} onReload={()=>setDialog('reload')} onClose={close}/>
   :dialog==='reload'?<ReloadDialog view={view} own={own} image={image} busy={busy} run={run} onDone={reload} onClose={close}/>
   :<CheckDialog view={view} own={own} image={image} busy={busy} run={run} onClose={close}/>,host)}
 </>;
}

/** Woraus der Wurf besteht: unter dem Ergebnis und im Ansagefenster dieselbe Darstellung. */
export function CombatSummary({event}:{event:DiceEvent}){
 const ref=event.combatRef;if(!ref)return null;
 return <div className={styles.summary}>
  <ul aria-label="Zusammensetzung des Würfelpools">{ref.parts.map(p=><li key={p.id} data-negative={p.amount<0||undefined}><b>{signed(p.amount).replace('±','')}</b> {p.label}</li>)}</ul>
  {ref.phase==='attack'&&<p>{event.result.outcome==='success'?<>Treffer. {event.result.netSuccesses>1?<>{event.result.netSuccesses-1} zusätzliche{event.result.netSuccesses===2?'r':''} Schadenswürfel.</>:'Kein zusätzlicher Schadenswürfel.'}</>:event.result.outcome==='botch'?'Patzer. Was passiert, sagt die Spielleitung.':'Daneben.'}</p>}
  {ref.phase==='damage'&&<p>{event.result.netSuccesses} {event.result.netSuccesses===1?'Stufe':'Stufen'} {damageKindLabels[ref.damageKind!]}, bevor das Ziel absorbiert.</p>}
  {ref.phase==='damage'&&ref.resolution&&<p className={styles.resolved}><Shield aria-hidden="true"/> {ref.resolution.name}: {ref.resolution.levels?ref.resolution.levels+(ref.resolution.levels===1?' Stufe ':' Stufen ')+damageKindLabels[ref.resolution.kind]:'nichts kommt durch'}{ref.resolution.applied?', eingetragen':''}</p>}
 </div>;
}
