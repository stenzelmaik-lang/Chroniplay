"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import {readTradeIntent,type PendingTrade,type TradeInput} from '@/domain/character-trade-intent';
import {api,ApiError} from '../api-client';
export type TradePreviewItem={sourceItemId:string;name:string;category:string;description:string;quantity:number;unitWeightGrams:number;slotCost:number;tags:string[];catalogItemId?:string;container?:{maxContentWeightGrams:number};parentContainerId?:string;weaponProfile?:Record<string,unknown>;armorProfile?:Record<string,unknown>;hasImage:boolean;asset?:{thumbnailPath:string;detailPath:string}};
export type TradeCard={id:string;revision:number;status:'offered'|'accepted'|'cancelled'|'rejected'|'expired';role:'seller'|'recipient';other:{id:string;name:string};priceMinor:number;expiresAt:string;createdAt:string;ownCharacterId:string|null;items:TradePreviewItem[]};
export type TradesView={scope:string;characters:{id:string;name:string}[];members:{id:string;name:string}[];trades:TradeCard[];total:number;offset:number;limit:number};
const pendingKey=(scope:string)=>'chroniplay:trade-pending:'+scope;
function raw(scope:string){try{return localStorage.getItem(pendingKey(scope));}catch{return null;}}
function remembered(scope:string){try{const value=JSON.parse(raw(scope)??'null');return readTradeIntent(JSON.stringify(value?.intent??value),scope);}catch{return null;}}
function store(intent:PendingTrade|null,scope:string){try{localStorage.setItem(pendingKey(scope),JSON.stringify({intent,revision:crypto.randomUUID()}));}catch{}}
async function exclusive(scope:string,work:()=>Promise<void>){if(navigator.locks?.request)await navigator.locks.request(pendingKey(scope),work);else await work();}
export function useCharacterTrades(onRefresh:()=>Promise<void>){
 const [view,setView]=useState<TradesView|null>(null),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[pending,setPending]=useState<PendingTrade|null>(null);
 const request=useRef<PendingTrade|null>(null);
 const reload=useCallback(()=>setRevision(n=>n+1),[]);
 useEffect(()=>{
  let current=true;
  async function load(){setLoading(true);try{
   const result=await api<TradesView>('/api/character-trades?offset='+offset);if(!current)return;setView(result);
   const intent=request.current?.scope===result.scope?request.current:remembered(result.scope);request.current=intent;setPending(intent);
   if(intent){const status=await api<{applied:boolean}>('/api/character-trades?requestId='+encodeURIComponent(intent.request.clientRequestId));if(current&&status.applied){store(null,result.scope);request.current=null;setPending(null);setError('');setMessage('Die ursprüngliche Anfrage war bereits gespeichert.');reload();await onRefresh();}}
  }catch(e){if(current)setError((e as Error).message);}finally{if(current)setLoading(false);}}
  void load();return()=>{current=false;};
 },[offset,revision,onRefresh,reload]);
 const scope=view?.scope;
 useEffect(()=>{if(!scope)return;const update=(event:StorageEvent)=>{if(event.key!==pendingKey(scope))return;const intent=remembered(scope);request.current=intent;setPending(intent);reload();};window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update);},[scope,reload]);
 async function completed(intent:PendingTrade,notice:string){store(null,intent.scope);request.current=null;setPending(null);setMessage(notice);reload();await onRefresh();}
 async function send(input:TradeInput,label:string){
  if(!view||saving)return;
  const intent=request.current??remembered(view.scope)??{scope:view.scope,label,request:input},observed=raw(view.scope);
  setSaving(true);setError('');setMessage('');
  try{await exclusive(view.scope,async()=>{
   const other=remembered(view.scope);
   if(other&&other.request.clientRequestId!==intent.request.clientRequestId){request.current=other;setPending(other);setError('In einem anderen Fenster ist noch eine Handelsanfrage offen. Prüfe diese zuerst.');return;}
   if(!other&&raw(view.scope)!==observed){setError('In einem anderen Fenster wurde gerade ein Handel gespeichert. Prüfe den aktuellen Stand.');reload();return;}
   store(intent,intent.scope);request.current=intent;setPending(intent);
   try{await api('/api/character-trades','POST',intent.request);await completed(intent,intent.request.action==='accept'?'Handel abgeschlossen. Das Paket liegt im Lager deines gewählten Charakters.':intent.request.action==='offer'?'Angebot gespeichert. Das Paket ist bis zur Entscheidung reserviert.':intent.request.action==='cancel'?'Angebot zurückgezogen. Die Reservierung ist beendet.':'Angebot abgelehnt.');}
   catch(e){let applied=false,checked=false;try{applied=(await api<{applied:boolean}>('/api/character-trades?requestId='+encodeURIComponent(intent.request.clientRequestId))).applied;checked=true;}catch{}
    if(applied)await completed(intent,'Die ursprüngliche Anfrage war bereits gespeichert.');else if(checked&&e instanceof ApiError&&e.status>=400&&e.status<500&&e.status!==429){store(null,intent.scope);request.current=null;setPending(null);setError(e.message);reload();}else setError('Die Antwort ist unklar. Die ursprüngliche Anfrage bleibt zur erneuten Prüfung erhalten.');
   }
  });}finally{setSaving(false);}
 }
 return {view,loading,saving,error,message,pending,offset,setOffset,reload:()=>{setError('');reload();},send};
}
