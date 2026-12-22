"use client";
/* eslint-disable @next/next/no-img-element -- Freigestellte Waffenbilder in fester Größe. */
import {useEffect,useMemo,useState} from 'react';
import {Crosshair,Droplet,RotateCw,Swords} from 'lucide-react';
import {api} from '../api-client';
import type {LiveFigure} from '@/domain/standard-figures';
import {armsOf,canCarryWeapon,figureTraits} from '@/domain/figure-arms';
import {accessoryFits,damageText,type Arsenal,type CombatView} from '@/domain/weapon-rules';
import {openHit,type CombatRun} from './combat-client';
import {AttackDialog} from './combat-dialog';
import type {DiceEvent} from './types';
import styles from './combat.module.css';

/** Der Waffenschrank der Spielleitung ändert sich während eines Abends nicht und wird deshalb nur einmal gelesen. */
export function useArsenal(needed:boolean){
 const [arsenal,setArsenal]=useState<Arsenal|null>(null);
 useEffect(()=>{if(!needed||arsenal)return;let live=true;void api<Arsenal>('/api/live-stage/combat?view=arsenal').then(next=>{if(live)setArsenal(next);}).catch(()=>{/* Ohne Arsenal bleiben die Schnellaktionen nutzbar. */});return()=>{live=false;};},[needed,arsenal]);
 return arsenal;
}

/** Bewaffnung einer eingesetzten Figur: Waffe wählen, angreifen, Schaden würfeln, nachladen. Ohne Umweg über ein Menü. */
export function FigureWeapon({f,arsenal,events,actorId,busy,run,onChanged}:{f:LiveFigure;arsenal:Arsenal|null;events:readonly DiceEvent[];actorId:string;busy:boolean;run:CombatRun;onChanged:()=>void}){
 const [attacking,setAttacking]=useState(false),[open,setOpen]=useState(false),[error,setError]=useState('');
 const book=useMemo(()=>({weapons:Object.fromEntries((arsenal?.weapons??[]).map(w=>[w.id,w.rules]))}),[arsenal]);
 if(!arsenal||!canCarryWeapon(f))return null;
 const arms=armsOf(f,book),weapon=arsenal.weapons.find(w=>w.id===arms?.weaponId),rules=weapon?.rules,state=rules?figureTraits(f,rules):null;
 const ammo=arsenal.ammo.find(x=>x.id===arms?.ammoId),packs=rules?.ammoGroup?arsenal.ammo.filter(x=>x.rules.group===rules.ammoGroup):[],hit=openHit(events,actorId,undefined,f.id);
 const send=async(body:Record<string,unknown>)=>{const done=await run(body);setError(done.ok?'':done.error);if(done.ok)onChanged();return done;};
 const arm=(weaponId:string|null,ammoId:string|null=null)=>void send({action:'figureArm',figureId:f.id,weaponId,ammoId});
 const groups=[...new Set(arsenal.weapons.map(w=>w.group))];
 const view:CombatView|null=weapon&&rules?{itemId:weapon.id,name:weapon.name,category:'Waffe',weightGrams:null,weapon:rules,armor:null,
  own:{characterId:f.id,characterName:f.label,blocked:state!.blocked,traits:state!.traits,loaded:arms!.rounds,ammo:ammo?.rules??null,ammoOptions:[],actions:[],
   accessories:arsenal.accessories.filter(x=>accessoryFits(rules,x.rules)).map(x=>({itemId:x.id,name:x.name,kind:x.rules.kind,slot:x.rules.slot,note:x.rules.note}))}}:null;
 return <section className={styles.figureWeapon} aria-label={'Bewaffnung '+f.label}>
  <span className={styles.figureWeaponImage}>{weapon?.image?<img src={weapon.image} alt=""/>:<Swords aria-hidden="true"/>}</span>
  <div className={styles.figureWeaponPick}>
   <select aria-label={'Waffe von '+f.label} value={weapon?.id??''} disabled={busy} onChange={e=>arm(e.target.value||null)}><option value="">Unbewaffnet</option>{groups.map(group=><optgroup key={group} label={group}>{arsenal.weapons.filter(w=>w.group===group).map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</optgroup>)}</select>
   {packs.length>1&&<select aria-label={'Munition von '+f.label} title="Wechseln lädt neu" value={arms?.ammoId??''} disabled={busy} onChange={e=>arm(weapon!.id,e.target.value||null)}><option value="">Standardmunition</option>{packs.map(x=><option key={x.id} value={x.id}>{x.rules.label}</option>)}</select>}
   {rules&&<small>{damageText(rules,ammo?.rules)}{arms!.rounds!==null&&<> · Magazin <b data-empty={arms!.rounds===0||undefined}>{arms!.rounds}/{rules.capacity}</b></>}</small>}
  </div>
  {rules&&<div className={styles.figureWeaponActions}>
   {hit&&<button type="button" data-hit disabled={busy} onClick={()=>void send({action:'damage',eventId:crypto.randomUUID(),attackId:hit.id})}><Droplet aria-hidden="true"/> Schaden würfeln</button>}
   <button type="button" data-primary={!hit||undefined} disabled={busy||!state!.traits} onClick={()=>{setError('');setAttacking(true);}}><Crosshair aria-hidden="true"/> Angreifen</button>
   {arms!.rounds!==null&&<button type="button" disabled={busy||arms!.rounds===rules.capacity} onClick={()=>arm(weapon!.id,arms!.ammoId)}><RotateCw aria-hidden="true"/> Nachladen</button>}
  </div>}
  {(error||state?.blocked)&&<p role={error?'alert':undefined}>{error||state!.blocked}</p>}
  {attacking&&view?.own&&<AttackDialog view={view} own={view.own} image={weapon!.image??undefined} busy={busy} run={send} actor={f.label} onReload={()=>arm(weapon!.id,arms!.ammoId)} onClose={()=>setAttacking(false)}
   command={d=>({action:'figureAttack',figureId:f.id,weaponId:weapon!.id,open,...d})}
   extra={<label className={styles.toggle}><input type="checkbox" checked={open} onChange={e=>setOpen(e.target.checked)}/><span>Offen vor der Runde würfeln. Die Werte der Figur bleiben verdeckt.</span></label>}/>}
 </section>;
}
