import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {Rect,StageObject} from '../types';
import {objectSpots,rectAt} from './tabletop-view';

type Send={/** Newest known state of one object. */ find:(id:string)=>StageObject|undefined;/** Another command of this window is under way. */ busy:()=>boolean;move:(body:Record<string,unknown>)=>Promise<unknown>};
const none:readonly StageObject[]=[];

/**
 * Where the things on the table lie. A new place shows at once and then goes through the existing `move` command, one
 * after the other; for the same thing only the newest place counts. Things nobody has arranged yet get a seat of their
 * own; what is stored changes only when somebody moves them.
 */
export function useTableObjects(objects:readonly StageObject[]=none,send:Send){
 const [rects,setRects]=useState<Record<string,Rect>>({}),queue=useRef(new Map<string,Rect>()),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),use=useRef(send);
 useEffect(()=>{use.current=send;});
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 const next=useCallback(async function again():Promise<void>{
  const [first]=queue.current;if(!first)return;if(use.current.busy()){timer.current=setTimeout(()=>void again(),120);return;}
  const [id,rect]=first,o=use.current.find(id);queue.current.delete(id);
  if(o)await use.current.move({action:'move',id,rect:o.kind==='note'?{...rect,w:o.rect.w,h:o.rect.h}:rect,...(o.kind==='note'?{expectedRevision:o.revision}:{})});
  if(!queue.current.has(id))setRects(old=>{const {[id]:_done,...rest}=old;void _done;return rest;});
  if(queue.current.size)void again();
 },[]);
 const spots=useMemo(()=>objectSpots(objects),[objects]);
 return {
  rectOf:(o:StageObject):Rect=>{const spot=spots.get(o.id);return rects[o.id]||(spot?rectAt(o.rect,spot):o.rect);},
  /** `soon` waits a moment: the next key press may already move it further. */
  place:useCallback((o:StageObject,rect:Rect,soon=false)=>{queue.current.set(o.id,rect);setRects(old=>({...old,[o.id]:rect}));clearTimeout(timer.current);timer.current=setTimeout(()=>void next(),soon?320:0);},[next]),
  /** Something is on its way: an older answer must not take it back. */
  pending:()=>queue.current.size>0,
 };
}
