import {useCallback,useEffect,useRef,useState} from 'react';
import type {useSharedDice} from '../use-shared-dice';
import type {DiceEvent} from '../types';
import type {createWorld} from './world.mjs';

export type World=ReturnType<typeof createWorld>;
type SharedDice=ReturnType<typeof useSharedDice>;
type Motion={seed:number;pos?:number[];vel?:number[]};
/** A throw that is about to happen. `run` sends the existing command and names the stored roll; the same `run` may be repeated. */
export type Throwing={count:number;target:number;title?:string;run:()=>Promise<string|undefined>};
export type Hand={id:string;count:number;target:number;title:string;seed:number;known:readonly string[];phase:'ready'|'thrown';eventId?:string;motion?:Motion;error:string};
export type RollPhase='preparing'|'rolling'|'settled'|'fallback';

export const seedOf=(list:readonly number[])=>list.reduce((n,v)=>Math.imul(n^v,16777619)>>>0,2166136261)||1;
/** How each die is lit: yes = success, gone = success taken by a one, one, no = the rest. */
export function diceMarks({roll:{dice,target},result}:Pick<DiceEvent,'roll'|'result'>){return dice.map((value,i)=>result?.cancelledSuccessIndices?.includes(i)?'gone':value===1?'one':value>=target?'yes':'no');}
const w10s=(count:number)=>Array<string>(count).fill('w10');

/**
 * Dice on the 3D table. The server alone rolls: the own hand only starts the existing command, and every viewer sees the
 * stored values fall into the own tray. While somebody holds dice, throws of others wait.
 */
export function useTableDice({world,dice,viewer,still}:{world:World|null;dice:SharedDice;viewer:string;still:()=>boolean}){
 const [hand,setHand]=useState<Hand|null>(null),[behind,setBehind]=useState<string[]>([]),[play,setPlay]=useState<{id:string;phase:RollPhase}|null>(null);
 const job=useRef<{id:string;run:Throwing['run'];finish:()=>void}|null>(null),played=useRef(new Set<string>());
 const {selected,events,show,dismiss}=dice;
 const release=useCallback(()=>{const open=job.current;job.current=null;setHand(null);open?.finish();},[]);

 const thrown=hand?.phase==='thrown',mine=!!hand&&thrown&&!!selected&&selected.authorId===viewer&&!hand.known.includes(selected.id),shown=hand&&!mine?undefined:selected;
 const start=async(current:Hand,motion:Motion|undefined)=>{
  const open=job.current;if(!open||open.id!==current.id)return;
  setHand({...current,phase:'thrown',motion,error:''});if(motion&&!still())void world?.prepare(motion);
  try{const eventId=await open.run();if(job.current===open)setHand(old=>old&&{...old,eventId});}
  catch(error){if(job.current===open)setHand(old=>old&&{...old,phase:'ready',error:(error as Error).message});}
 };
 /** Takes dice into the hand. The promise ends when the throw was sent or the dice were put back. */
 const take=(throwing:Throwing)=>new Promise<void>(resolve=>{
  job.current?.finish();if(selected)dismiss();const id=crypto.randomUUID(),next:Hand={id,count:throwing.count,target:throwing.target,title:throwing.title||'',seed:seedOf([...id].map(c=>c.charCodeAt(0))),known:events.map(e=>e.id),phase:'ready',error:''};
  job.current={id,run:throwing.run,finish:resolve};if(!world||still())void start(next,undefined);else setHand(next);
 });
 const throwNow=(motion?:Motion)=>{if(hand?.phase==='ready')void start(hand,motion||(world?.motion as Motion|undefined));};
 const putBack=()=>{if(hand?.phase==='ready')release();};

 // The own throw comes first; a throw of somebody else that was just open is offered again afterwards.
 const eventId=hand?.eventId,arrived=!!eventId&&events.some(e=>e.id===eventId),covering=arrived&&selected&&selected.id!==eventId?selected.id:'';
 useEffect(()=>{if(!arrived||!eventId||mine)return;queueMicrotask(()=>{if(!job.current)return;if(covering)setBehind(old=>[...old.filter(id=>id!==covering),covering]);show(eventId);});},[arrived,eventId,mine,covering,show]);
 // Whatever closes the own throw also empties the hand.
 useEffect(()=>{if(!mine)return;return release;},[mine,release]);
 // A stored throw that never reaches this viewer must not leave the hand hanging.
 useEffect(()=>{if(!thrown||!eventId||mine)return;const timer=setTimeout(release,8000);return()=>clearTimeout(timer);},[thrown,eventId,mine,release]);

 const id=shown?.id;
 useEffect(()=>{
  if(!shown||!id){queueMicrotask(()=>setPlay(null));return;}
  let live=true;const step=(phase:RollPhase)=>{if(live)setPlay({id,phase});},again=played.current.has(id),own=mine&&hand?.motion?hand:null;played.current.add(id);
  queueMicrotask(()=>step('preparing'));
  void (async()=>{
   try{
    if(!world)throw Error('The 3D table is not ready');
    const motion:Motion=own?.motion||{seed:seedOf(shown.animationSeed)},instant=still()||again||!own&&!dice.animate;
    const falling=world.roll({id:own?own.id:id,kinds:w10s(shown.roll.dice.length),values:shown.roll.dice,marks:diceMarks(shown),motion,instant});queueMicrotask(()=>step('rolling'));
    if(await falling)step('settled');
   }catch{step('fallback');}
  })();
  return()=>{live=false;};
 },[id,world]); // eslint-disable-line react-hooks/exhaustive-deps -- The stored roll alone starts the picture; polling must never restart a throw.

 const waiting=[...dice.waiting,...behind.flatMap(old=>{const e=events.find(x=>x.id===old);return e&&e.status==='settled_open'&&e.id!==selected?.id&&!dice.waiting.includes(e)?[e]:[];})];
 const phase:RollPhase|undefined=shown&&play?.id===shown.id?play.phase:shown?'preparing':undefined;
 return {
  hand,shown,phase,waiting,take,throwNow,putBack,active:!!hand||!!shown,
  finish:()=>world?.finishRoll(),
  close:()=>{const next=shown?.id;if(next)setBehind(old=>old.filter(x=>x!==next));release();dismiss();},
  next:()=>{const e=waiting.at(-1);if(e){setBehind(old=>old.filter(x=>x!==e.id));release();show(e.id);}},
  /** What the 3D table needs to know. The hand stays named until the own throw is closed. */
  scene:{hand:hand?{id:hand.id,kinds:w10s(hand.count),seed:hand.seed}:null,dice:!!shown||!!hand,canThrow:hand?.phase==='ready'},
 };
}
