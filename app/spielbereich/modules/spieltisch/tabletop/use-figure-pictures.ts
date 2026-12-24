import {useEffect,useRef,useState} from 'react';
import {backfillFile} from '../../file-thumb';
import {kinds} from './figure-pictures.mjs';
// The address comes from the bundler: `new URL(…, import.meta.url)` would point to a folder of the build, and no browser starts a worker from there.
import helperUrl from './cutout-worker.mjs?worker&url';

export type FigurePicture={src:string;portrait:boolean};
type Person={id:string;ownerId:string};
type Maker={best:(sources:string[])=>{cut:string;framed:string;busy?:boolean};dispose:()=>void};
/** Only pictures this site delivers itself can be cut out on the device. */
export const ownPicture=(url:unknown):url is string=>typeof url==='string'&&(/^\/(?!\/)/.test(url)||/^data:image\/(png|jpe?g|webp|gif|avif);/i.test(url));
const again=180_000;
/** The stored preview is sharp enough for a figure on the table and a fraction of the original. Without one the original comes. */
const small=(url:string)=>/^\/api\/(live-participants|files)\?/.test(url)?url+'&size=thumb':url;
const fileOf=(src:string)=>{const query=new URLSearchParams(src.split('?')[1]||'');return query.get('fileId')||query.get('id')||'';};

/** Which kind of picture it was the last time: only this word stays on the device, never the picture itself. */
const noted='chroniplay:tisch-figuren';
function pictureNotes(){
 let notes:Record<string,string>={};
 try{const kept=JSON.parse(localStorage.getItem(noted)||'{}') as {version?:number;shows?:Record<string,string>};if(kept.version===1&&kept.shows&&typeof kept.shows==='object')notes=kept.shows;}catch{/* Then every picture is looked at again. */}
 return {
  get:(src:string)=>{const id=fileOf(src);return id&&Object.hasOwn(notes,id)&&kinds.includes(notes[id])?notes[id]:undefined;},
  set:(src:string,kind:string)=>{
   const id=fileOf(src);if(!id||notes[id]===kind)return;
   notes=Object.fromEntries([...Object.entries(notes).filter(([key])=>key!==id),[id,kind]].slice(-200));
   try{localStorage.setItem(noted,JSON.stringify({version:1,shows:notes}));}catch{/* A convenience only. */}
  },
 };
}

/**
 * Pictures of the player figures: everything a person shares with the round (portrait and gallery), cut out on this device.
 * Someone without a picture stands on the table as a silhouette. The figures themselves are neither uploaded nor stored.
 * If an own picture has no small preview yet, it gets one the way the gallery does it, so the round loads less next time.
 */
export function useFigurePictures(sessionId:string,people:readonly Person[],viewer:string):(id:string)=>FigurePicture{
 const [sources,setSources]=useState<Record<string,string[]>>({}),[maker,setMaker]=useState<Maker|null>(null),[,redraw]=useState(0),asked=useRef(new Map<string,number>()),own=useRef(new Set<string>());
 const some=people.length>0;
 useEffect(()=>{if(!some)return;let live=true,made:Maker|null=null;void import('./figure-pictures.mjs').then(m=>{if(!live)return;made=m.createFigurePictures(()=>{if(live)redraw(n=>n+1);},{helper:()=>new Worker(helperUrl,{type:'module'}),memory:pictureNotes(),onFile:(src,file,response)=>{const id=fileOf(src);if(id&&own.current.has(src)&&response.headers.get('X-CVK-Thumb')==='missing')void backfillFile(file,id);}}) as Maker;setMaker(made);}).catch(()=>{/* Silhouettes stay. */});return()=>{live=false;setMaker(null);made?.dispose();};},[some]);
 const key=people.map(p=>p.id+'\n'+p.ownerId).join('\n\n');
 useEffect(()=>{
  let live=true;const times=asked.current,list=key?key.split('\n\n').map(line=>line.split('\n')):[];
  const ask=()=>{
   if(document.visibilityState!=='visible')return;
   for(const [id,ownerId] of list){
    if(Date.now()-(times.get(id)??-again)<again)continue;times.set(id,Date.now());
    void fetch('/api/live-participants?view=profile&sessionId='+encodeURIComponent(sessionId)+'&memberId='+encodeURIComponent(ownerId)+'&characterId='+encodeURIComponent(id)).then(async response=>{
     // The answer is read in any case: an unread one keeps its connection open.
     const body=await response.text(),character=response.ok?(JSON.parse(body) as {character?:{portrait?:string|null;gallery?:{url:string}[]}|null}).character:null;if(!live)return;
     const next=[...character?.gallery?.map(g=>g.url)||[],character?.portrait].filter(ownPicture).map(small);if(ownerId===viewer)for(const src of next)own.current.add(src);setSources(old=>JSON.stringify(old[id]||[])===JSON.stringify(next)?old:{...old,[id]:next});
    }).catch(()=>{times.delete(id);});
   }
  };
  ask();const timer=setInterval(ask,30_000);return()=>{live=false;clearInterval(timer);};
 },[key,sessionId,viewer]);
 return id=>{const list=sources[id];if(!list?.length||!maker)return {src:'',portrait:false};const best=maker.best(list);return best.cut?{src:best.cut,portrait:false}:{src:best.framed,portrait:!!best.framed};};
}
