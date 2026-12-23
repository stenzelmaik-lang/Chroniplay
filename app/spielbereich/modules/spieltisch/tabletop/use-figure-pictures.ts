import {useEffect,useRef,useState} from 'react';

export type FigurePicture={src:string;portrait:boolean};
type Person={id:string;ownerId:string};
type Maker={best:(sources:string[])=>{cut:string;framed:string;busy?:boolean};dispose:()=>void};
/** Only pictures this site delivers itself can be cut out on the device. */
export const ownPicture=(url:unknown):url is string=>typeof url==='string'&&(/^\/(?!\/)/.test(url)||/^data:image\/(png|jpe?g|webp|gif|avif);/i.test(url));
const again=180_000;

/**
 * Pictures of the player figures: everything a person shares with the round (portrait and gallery), cut out on this device.
 * Someone without a picture stands on the table as a silhouette. Nothing is uploaded or stored.
 */
export function useFigurePictures(sessionId:string,people:readonly Person[]):(id:string)=>FigurePicture{
 const [sources,setSources]=useState<Record<string,string[]>>({}),[maker,setMaker]=useState<Maker|null>(null),[,redraw]=useState(0),asked=useRef(new Map<string,number>());
 const some=people.length>0;
 useEffect(()=>{if(!some)return;let live=true,made:Maker|null=null;void import('./figure-pictures.mjs').then(m=>{if(!live)return;made=m.createFigurePictures(()=>{if(live)redraw(n=>n+1);}) as Maker;setMaker(made);}).catch(()=>{/* Silhouettes stay. */});return()=>{live=false;setMaker(null);made?.dispose();};},[some]);
 const key=people.map(p=>p.id+'\n'+p.ownerId).join('\n\n');
 useEffect(()=>{
  let live=true;const times=asked.current,list=key?key.split('\n\n').map(line=>line.split('\n')):[];
  const ask=()=>{
   if(document.visibilityState!=='visible')return;
   for(const [id,ownerId] of list){
    if(Date.now()-(times.get(id)??-again)<again)continue;times.set(id,Date.now());
    void fetch('/api/live-participants?view=profile&sessionId='+encodeURIComponent(sessionId)+'&memberId='+encodeURIComponent(ownerId)+'&characterId='+encodeURIComponent(id)).then(async response=>{
     const character=response.ok?(await response.json() as {character?:{portrait?:string|null;gallery?:{url:string}[]}|null}).character:null;if(!live)return;
     const next=[...character?.gallery?.map(g=>g.url)||[],character?.portrait].filter(ownPicture);setSources(old=>JSON.stringify(old[id]||[])===JSON.stringify(next)?old:{...old,[id]:next});
    }).catch(()=>{times.delete(id);});
   }
  };
  ask();const timer=setInterval(ask,30_000);return()=>{live=false;clearInterval(timer);};
 },[key,sessionId]);
 return id=>{const list=sources[id];if(!list?.length||!maker)return {src:'',portrait:false};const best=maker.best(list);return best.cut?{src:best.cut,portrait:false}:{src:best.framed,portrait:!!best.framed};};
}
