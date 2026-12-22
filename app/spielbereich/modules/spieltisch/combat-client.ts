"use client";
import {useCallback,useEffect,useState} from 'react';
import type {CombatView} from '@/domain/weapon-rules';
import {api} from '../api-client';
import type {DiceEvent,Snapshot} from './types';

/** Führt eine Ansage aus (Angriff, Schaden, Nachladen …) und übernimmt den neuen Tischstand. Fehler kommen als Text zurück. */
export type CombatRun=(body:Record<string,unknown>)=>Promise<{ok:true;result:{eventId?:string|null;loaded?:number;turns?:number;summary?:string}}|{ok:false;error:string}>;
export const sendCombat=(sessionId:string,runId:string,body:Record<string,unknown>)=>api<{result:{eventId?:string|null;loaded?:number;turns?:number;summary?:string};snapshot:Snapshot}>('/api/live-stage/combat','POST',{...body,sessionId,runId});

/** Werte einer ausgespielten Karte. `stamp` ändert sich mit jedem Wurf dieses Gegenstands, dann wird neu gelesen. */
export function useCombatView(sessionId:string,objectId:string,stamp:string){
 const [view,setView]=useState<CombatView|null>(null),[round,setRound]=useState(0);
 useEffect(()=>{let active=true;
  void api<CombatView>('/api/live-stage/combat?sessionId='+encodeURIComponent(sessionId)+'&objectId='+encodeURIComponent(objectId)).then(next=>{if(active)setView(next);}).catch(()=>{/* Die Karte bleibt ohne Werte lesbar. */});
  return()=>{active=false;};
 },[sessionId,objectId,stamp,round]);
 return {view,reload:useCallback(()=>setRound(n=>n+1),[])};
}

/** Letzter Treffer mit diesem Gegenstand, für den noch kein Schaden gewürfelt wurde. */
export function openHit(events:readonly DiceEvent[],actorId:string,itemId?:string,figureId?:string){
 const mine=events.filter(e=>e.combatRef?.phase==='attack'&&e.authorId===actorId&&(!itemId||e.combatRef.itemId===itemId)&&(!figureId||e.combatRef.figureId===figureId)).at(-1);
 if(!mine||mine.result.outcome!=='success'||events.some(e=>e.combatRef?.phase==='damage'&&e.combatRef.attackId===mine.id))return null;
 return mine;
}
/** Schadenswürfe, die die Spielleitung noch einem Ziel zuordnen oder eintragen muss. */
export function openDamage(events:readonly DiceEvent[]){
 return events.filter(e=>e.combatRef?.phase==='damage'&&e.result.netSuccesses>0&&(!e.combatRef.resolution||!!(e.combatRef.resolution.characterId||e.combatRef.resolution.figureId)&&!e.combatRef.resolution.applied&&e.combatRef.resolution.levels>0));
}
