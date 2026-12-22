/* eslint-disable @next/next/no-img-element -- Freigestellte Gegenstandsbilder in fester Größe. */
"use client";
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Minus,Package,Plus,RotateCw,X} from 'lucide-react';
import {coverLabels,damageText,defaultAttack,deriveAttack,deriveDamage,modeLabels,rangeLabels,rangeMeters,zoneLabels,attackCovers,attackRanges,attackZones,
 type AttackChoice,type CombatView,type RulePart} from '@/domain/weapon-rules';
import type {CombatRun} from './combat-client';
import styles from './combat.module.css';

type Own=NonNullable<CombatView['own']>;
type Base={view:CombatView;own:Own;image?:string;busy:boolean;run:CombatRun;onClose:()=>void};
const signed=(n:number)=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0';
const basisLabel={bogen:'Bogen',v20:'V20',haus:'Hausregel',sl:'SL'} as const;

// Das Fenster hängt im Baum unter der Karte. Ohne diese Bremse würde jeder Klick darin auch die Karte anfassen.
const stop=(e:{stopPropagation:()=>void})=>e.stopPropagation();
/** Gemeinsames Fenster: modal, mit Escape schließbar, der Fokus kehrt zur Karte zurück. */
function Frame({title,kicker,image,onClose,children}:{title:string;kicker:string;image?:string;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current;if(el&&!el.open)el.showModal();return()=>el?.close();},[]);
 return <dialog ref={ref} className={styles.dialog} aria-label={kicker+': '+title} onCancel={onClose} onKeyDown={stop} onPointerDown={stop} onPointerMove={stop} onPointerUp={stop} onClick={stop} onDoubleClick={stop}>
  <header className={styles.dialogHead}><span className={styles.dialogImage}>{image?<img src={image} alt=""/>:<Package aria-hidden="true"/>}</span><div><small>{kicker}</small><h2>{title}</h2></div><button type="button" aria-label="Fenster schließen" onClick={onClose}><X/></button></header>
  {children}
 </dialog>;
}
function Choice<T extends string>({legend,value,options,onChange}:{legend:string;value:T;options:{id:T;label:string;note?:string;disabled?:boolean}[];onChange:(next:T)=>void}){
 return <fieldset className={styles.choice}><legend>{legend}</legend><div data-pairs={options.length===4||undefined}>{options.map(o=><label key={o.id} data-on={o.id===value||undefined} data-off={o.disabled||undefined}><input type="radio" name={legend} checked={o.id===value} disabled={o.disabled} onChange={()=>onChange(o.id)}/><span>{o.label}</span>{o.note&&<small>{o.note}</small>}</label>)}</div></fieldset>;
}
function Stepper({label,value,min,max,onChange,format=String}:{label:string;value:number;min:number;max:number;onChange:(n:number)=>void;format?:(n:number)=>string}){
 return <div className={styles.stepper} role="group" aria-label={label}><span>{label}</span><button type="button" aria-label={label+' verringern'} disabled={value<=min} onClick={()=>onChange(value-1)}><Minus/></button><output>{format(value)}</output><button type="button" aria-label={label+' erhöhen'} disabled={value>=max} onClick={()=>onChange(value+1)}><Plus/></button></div>;
}
/** Die Rechnung als Beleg: jede Zeile ein Wert, rechts die Grundlage. */
export function Ledger({label,parts,total,unit}:{label:string;parts:readonly RulePart[];total:number;unit:string}){
 return <section className={styles.ledger} aria-label={label}><h3>{label}</h3><ul>{parts.map((p,i)=><li key={p.id} data-negative={p.amount<0||undefined}><span>{p.label}</span><small>{basisLabel[p.basis]}</small><b>{i?signed(p.amount):p.amount}</b></li>)}</ul><p><span>{unit}</span><b>{total}</b></p></section>;
}
function PoolDice({pool}:{pool:number}){return <span className={styles.poolDice} aria-hidden="true">{Array.from({length:Math.min(pool,30)},(_,i)=><i key={i}/>)}</span>;}

/** `command` und `extra` nutzt die Spielleitung für ihre Figuren; ohne sie greift die eigene Figur mit der eigenen Karte an. */
type Announcement={eventId:string;accessoryIds:string[];choice:AttackChoice};
export function AttackDialog({view,own,image,busy,run,onReload,onClose,actor,command,extra}:Base&{onReload:()=>void;actor?:string;command?:(d:Announcement)=>Record<string,unknown>;extra?:ReactNode}){
 const w=view.weapon!,ranged=w.kind==='ranged',meters=rangeMeters(w,own.ammo);
 const [choice,setChoice]=useState<AttackChoice>({...defaultAttack,mode:w.modes?.[0]??'single'}),[mounted,setMounted]=useState<string[]>([]),[error,setError]=useState('');
 // Dieselbe Kennung, bis der Wurf steht: ein zweiter Klick nach einem Verbindungsabbruch würfelt nicht noch einmal.
 const [eventId]=useState(()=>crypto.randomUUID());
 const set=(next:Partial<AttackChoice>)=>{setError('');setChoice(old=>({...old,...next}));};
 if(!own.traits)return null;
 const gear=own.accessories.filter(a=>mounted.includes(a.itemId)),result=deriveAttack(w,own.traits,choice,own.loaded,gear.map(a=>a.kind)),onHit=deriveDamage(w,own.traits,1,choice.zone,own.ammo);
 const roll=async()=>{const said={eventId,accessoryIds:mounted,choice},done=await run(command?command(said):{action:'attack',itemId:view.itemId,...said});if(done.ok)onClose();else setError(done.error);};
 return <Frame title={view.name} kicker={(actor?actor+' · ':'')+(ranged?'Schuss ansagen':w.kind==='thrown'?'Wurf ansagen':'Angriff ansagen')} image={image} onClose={onClose}>
  <div className={styles.columns}>
   <div className={styles.controls}>
    {ranged&&(w.modes?.length??0)>1&&<Choice legend="Feuerart" value={choice.mode} onChange={mode=>set({mode})} options={w.modes!.map(id=>({id,label:modeLabels[id],note:id==='single'?'1 Schuss':id==='burst'?'3 Schuss · +2 Würfel':'ganzes Magazin · +10 Würfel'}))}/>}
    {w.kind!=='melee'&&ranged&&<Choice legend="Entfernung" value={choice.range} onChange={range=>set({range})} options={attackRanges.map(id=>({id,label:rangeLabels[id],note:'bis '+meters[id]+' m'}))}/>}
    <Choice legend="Worauf zielst du?" value={choice.zone} onChange={zone=>set({zone})} options={attackZones.map(id=>({id,label:zoneLabels[id],note:id==='body'?'ohne Zuschlag':id==='limb'?'SG +1':id==='head'?'SG +2 · Schaden +1':'SG +3 · Schaden +2'}))}/>
    {w.kind!=='melee'&&<Choice legend="Deckung des Ziels" value={choice.cover} onChange={cover=>set({cover})} options={attackCovers.map((id,i)=>({id,label:coverLabels[id],note:i?'SG +'+i:undefined}))}/>}
    {ranged&&choice.mode==='single'&&own.traits.perception>0&&own.traits.ability>0&&<Stepper label="Runden gezielt" value={choice.aim} min={0} max={own.traits.perception} onChange={aim=>set({aim})}/>}
    {own.accessories.length>0&&<fieldset className={styles.gear}><legend>Zubehör an der Waffe</legend>{own.accessories.map(a=>{const on=mounted.includes(a.itemId),taken=!on&&gear.some(g=>g.slot===a.slot);return <label key={a.itemId} data-on={on||undefined}><input type="checkbox" checked={on} disabled={taken} onChange={()=>setMounted(old=>on?old.filter(id=>id!==a.itemId):[...old,a.itemId])}/><span>{a.name}<small>{taken?'Der Platz ist belegt.':a.note}</small></span></label>;})}</fieldset>}
    <label className={styles.toggle}><input type="checkbox" checked={choice.dark} onChange={e=>set({dark:e.target.checked})}/><span>Es ist dunkel</span></label>
    <details className={styles.announce}><summary>Ansage der Spielleitung</summary><Stepper label="Würfel" value={choice.dice} min={-10} max={10} onChange={dice=>set({dice})} format={n=>n?signed(n):'0'}/><Stepper label="Schwierigkeit" value={choice.difficulty} min={-4} max={4} onChange={difficulty=>set({difficulty})} format={n=>n?signed(n):'0'}/></details>
    {extra}
   </div>
   <div className={styles.result}>
    <Ledger label={actor?'Würfelpool':'Dein Würfelpool'} parts={result.poolParts} total={result.pool} unit={result.capped?'Würfel (höchstens 30)':'Würfel'}/>
    <Ledger label="Schwierigkeit" parts={result.difficultyParts} total={result.difficulty} unit="Erfolg ab"/>
    <p className={styles.preview}>Bei einem Treffer: <b>{onHit.pool} Schadenswürfel</b> ({damageText(w,own.ammo)}), dazu einer je weiterem Erfolg.{own.loaded!==null&&<> Im Magazin: <b>{own.loaded}</b>{own.ammo?' × '+own.ammo.label:''}{result.shots?', danach '+Math.max(0,own.loaded-result.shots):''}.</>}</p>
   </div>
  </div>
  <footer className={styles.dialogFoot}>
   {(error||result.blocked)&&<p role="alert">{error||result.blocked}{!error&&own.loaded!==null&&!!w.ammoGroup&&/Magazin|Munition/.test(result.blocked||'')&&<button type="button" onClick={onReload}><RotateCw/> Nachladen</button>}</p>}
   <button type="button" className={styles.roll} disabled={busy||!!result.blocked} onClick={()=>void roll()}><PoolDice pool={result.pool}/><span>{busy?'Wurf läuft …':<>{result.pool} Würfel gegen {result.difficulty} werfen</>}</span></button>
  </footer>
 </Frame>;
}

export function ReloadDialog({view,own,image,busy,run,onDone,onClose}:Base&{onDone:()=>void}){
 const [error,setError]=useState('');
 const load=async(ammoItemId:string)=>{const done=await run({action:'reload',itemId:view.itemId,ammoItemId});if(done.ok){onDone();onClose();}else setError(done.error);};
 return <Frame title={view.name} kicker="Nachladen" image={image} onClose={onClose}>
  <div className={styles.single}>
   <p className={styles.lead}>Im Magazin: <b>{own.loaded} von {view.weapon!.capacity}</b>{own.ammo?' · '+own.ammo.label:''}. Nachladen dauert {view.weapon!.reloadTurns===1?'eine Runde':(view.weapon!.reloadTurns??1)+' Runden'}.</p>
   {own.ammoOptions.length?<ul className={styles.packs}>{own.ammoOptions.map(o=><li key={o.itemId}><div><strong>{o.name}</strong><small>{o.label} · Schaden {o.damage}</small></div><b>{o.left}<small>übrig</small></b><button type="button" disabled={busy||o.left<1} onClick={()=>void load(o.itemId)}>Laden</button></li>)}</ul>:<p className={styles.empty}>Du hast keine passende Munition dabei. Beim Händler oder im Lager nachsehen.</p>}
   {error&&<p role="alert" className={styles.alert}>{error}</p>}
  </div>
 </Frame>;
}

export function CheckDialog({view,own,image,busy,run,onClose}:Base){
 const [actionId,setActionId]=useState(own.actions.find(a=>!a.blocked)?.id??own.actions[0]?.id??''),[difficulty,setDifficulty]=useState(6),[error,setError]=useState(''),[eventId]=useState(()=>crypto.randomUUID());
 const action=own.actions.find(a=>a.id===actionId);if(!action)return null;
 const extra=action.difficulty-6,target=difficulty+extra,blocked=action.blocked||(target>10?'Die Schwierigkeit läge über 10.':'');
 const roll=async()=>{const done=await run({action:'check',eventId,itemId:view.itemId,actionId,difficulty});if(done.ok)onClose();else setError(done.error);};
 return <Frame title={view.name} kicker="Probe mit Gegenstand" image={image} onClose={onClose}>
  <div className={styles.columns}>
   <div className={styles.controls}>
    <Choice legend="Was tust du damit?" value={actionId} onChange={id=>{setError('');setActionId(id);}} options={own.actions.map(a=>({id:a.id,label:a.label,note:a.attribute+' + '+a.ability}))}/>
    <p className={styles.lead}>{action.note}</p>
    <Stepper label="Schwierigkeit laut SL" value={difficulty} min={2} max={10} onChange={setDifficulty}/>
   </div>
   <div className={styles.result}>{action.pool!==null&&<Ledger label="Dein Würfelpool" parts={action.parts} total={action.pool} unit="Würfel"/>}{extra>0&&<p className={styles.preview}>{action.ability} ohne Wert: Schwierigkeit +{extra}.</p>}</div>
  </div>
  <footer className={styles.dialogFoot}>{(error||blocked)&&<p role="alert">{error||blocked}</p>}<button type="button" className={styles.roll} disabled={busy||!!blocked} onClick={()=>void roll()}><PoolDice pool={action.pool??0}/><span>{busy?'Wurf läuft …':<>{action.pool} Würfel gegen {target} werfen</>}</span></button></footer>
 </Frame>;
}
