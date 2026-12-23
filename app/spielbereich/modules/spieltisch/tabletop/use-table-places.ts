import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {TabletopCommand,TabletopView} from '@/domain/live-tabletop';
import {api} from '../../api-client';
import {fitTraySpot} from './ground.mjs';
import {expectedTable,type Spot} from './tabletop-view';
import type {TrayWish} from './view-choice';

type TrayCommand=Extract<TabletopCommand,{action:'setTray'}>;
const share=(value:number)=>Math.round(Math.min(1,Math.max(0,value))*1e4)/1e4;

/**
 * Places of the player figures and the own dice tray. A change shows at once and is sent afterwards, one after the other;
 * for the same figure only the newest place counts. If the server refuses, the table shows the stored place again.
 */
export function useTablePlaces({sessionId,runId,viewer,table,onAnswer,onError}:{sessionId:string;runId:string;viewer:string;table:TabletopView|undefined;onAnswer:(table:TabletopView)=>void;onError:(message:string)=>void}){
 const [open,setOpen]=useState<Record<string,TabletopCommand>>({}),queue=useRef(new Map<string,TabletopCommand>()),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),sending=useRef(false),report=useRef({onAnswer,onError});
 useEffect(()=>{report.current={onAnswer,onError};});
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 const send=useCallback(async function next():Promise<void>{
  if(sending.current)return;const [first]=queue.current;if(!first)return;const [key,command]=first;queue.current.delete(key);sending.current=true;
  try{const {tabletop}=await api<{tabletop:TabletopView}>('/api/live-tabletop','POST',{sessionId,runId,command});report.current.onAnswer(tabletop);}
  catch(error){report.current.onError((error as Error).message);}
  finally{
   sending.current=false;if(!queue.current.has(key))setOpen(old=>{const {[key]:_done,...rest}=old;void _done;return rest;});
   if(queue.current.size)void next();
  }
 },[sessionId,runId]);
 const change=useCallback((key:string,command:TabletopCommand,soon=false)=>{
  queue.current.set(key,command);setOpen(old=>({...old,[key]:command}));clearTimeout(timer.current);timer.current=setTimeout(()=>void send(),soon?320:0);
 },[send]);
 /** Look and place of the own tray belong to one command, so quick changes never lose each other. */
 const changeTray=useCallback((part:Omit<TrayCommand,'action'>)=>{const waiting=queue.current.get('tray');change('tray',{...waiting?.action==='setTray'?waiting:{action:'setTray'},...part} as TrayCommand,true);},[change]);
 return {
  table:useMemo(()=>table&&expectedTable(table,viewer,Object.values(open)),[table,viewer,open]),
  /** Something is on its way: an older answer must not take the figure back. */
  pending:()=>sending.current||queue.current.size>0,
  moveFigure:useCallback((characterId:string,{u,v}:Spot,soon=false)=>change('figure:'+characterId,{action:'placeFigure',characterId,u:share(u),v:share(v)},soon),[change]),
  moveTray:useCallback(({x,z}:{x:number;z:number})=>{const spot=fitTraySpot(x,z);changeTray({spot:{x:Math.round(spot.x*100)/100,z:Math.round(spot.z*100)/100}});},[changeTray]),
  dressTray:useCallback((wish:TrayWish)=>changeTray(wish as Omit<TrayCommand,'action'>),[changeTray]),
 };
}
