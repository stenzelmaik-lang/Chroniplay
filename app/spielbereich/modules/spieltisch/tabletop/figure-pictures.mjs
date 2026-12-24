/**
 * Turns every full-body picture into a standing figure by itself: one after the other, in the background, on this device.
 * Only as many pictures are fetched as needed: once one shows a whole person, the rest of that gallery stays where it is.
 * The figures are neither uploaded nor stored. They live only as long as this table is open.
 */
/** From this score a cut stands on the table. Below it the picture stays framed. */
export const usable=.6;
/** What a picture shows, the best first: a whole person, half, head and shoulders, or a picture that only works as a card. */
export const kinds=['full','half','portrait','card'];
/**
 * @param {()=>void} changed called as soon as a picture is ready
 * @param {{memory?:{get:(src:string)=>string|undefined,set:(src:string,kind:string)=>unknown},onFile?:(src:string,file:Blob,response:Response)=>void,helper?:()=>Worker,cut?:(file:Blob)=>Promise<{blob?:Blob,score:number,pose:string}>}} [options]
 * `memory` knows what a picture showed the last time, so a later visit fetches only the one that is needed.
 * `helper` starts cutout-worker.mjs, which cuts in the background. Without it, or where it cannot start, this window cuts (`cut`).
 */
export function createFigurePictures(changed,{memory=new Map(),onFile,helper,cut:cutter}={}){
 const known=new Map(),queue=[],open=new Map();let worker=null,number=0,running=false,rest=0,closed=false;
 const giveUp=()=>{worker=false;for(const {reject} of open.values())reject(Error('No background worker'));open.clear();};
 // The worker comes when there is work and leaves afterwards. Where it cannot start, this window computes.
 function hire(){
  if(worker!==null)return worker;
  try{
   const hired=worker=helper?helper():false;if(!hired)return false;
   hired.onmessage=({data})=>{const job=open.get(data.id);open.delete(data.id);if(data.error)job?.reject(Error(data.error));else job?.resolve(data);};
   hired.onerror=event=>{event.preventDefault?.();if(worker===hired)giveUp();};
  }catch{worker=false;}
  return worker;
 }
 async function cut(file){
  clearTimeout(rest);const hired=hire();
  if(hired){try{return await new Promise((resolve,reject)=>{open.set(++number,{resolve,reject});hired.postMessage({id:number,file});});}catch(error){if(worker)throw error;}}
  return cutter?cutter(file):(await import('./cutout.mjs')).cutImage(file);
 }
 async function work(){
  if(running||closed)return;const entry=queue.shift();if(!entry)return;running=true;entry.state='working';
  try{
   const response=await fetch(entry.src),file=await response.blob();if(!response.ok)throw Error('HTTP '+response.status);
   const result=await cut(file);if(closed)return;
   Object.assign(entry,{state:'ready',pose:result.pose,cut:result.blob&&result.score>=usable?URL.createObjectURL(result.blob):''});
   memory.set(entry.src,entry.cut?entry.pose:'card');onFile?.(entry.src,file,response);
  }catch{entry.state='failed';}
  running=false;changed();
  if(queue.length)void work();else rest=setTimeout(()=>{if(worker&&!open.size){worker.terminate();worker=null;}},20000);
 }
 const get=src=>{let entry=known.get(src);if(!entry){entry={src,state:'waiting',cut:'',pose:'half'};known.set(src,entry);queue.push(entry);void work();}return entry;};
 const done=src=>['ready','failed'].includes(known.get(src)?.state);
 /** One of `kinds`, 'none' for a picture that cannot be loaded, '' as long as nobody knows. */
 const shows=src=>{const entry=known.get(src);return done(src)?entry.state==='failed'?'none':entry.cut?entry.pose:'card':memory.get(src)||'';};
 return {
  /**
   * The best picture of a person for the table: from head to toe, otherwise half, otherwise the portrait.
   * `cut` is the free-standing figure, `framed` the picture as a card. Both empty while the first cut is about to be ready.
   * Looks at one picture after the other and stops at the first whole person.
   * @param {string[]} sources
   */
  best(sources){
   const list=[...new Set(sources.filter(Boolean))];
   const wanted=list.find(src=>shows(src)==='full')||list.find(src=>!shows(src))||kinds.map(kind=>list.find(src=>shows(src)===kind)).find(Boolean);
   if(!wanted)return {cut:'',framed:''};
   const entry=get(wanted);if(done(wanted))return entry.cut?{cut:entry.cut,framed:''}:{cut:'',framed:entry.src};
   return {cut:list.map(src=>known.get(src)?.cut).find(Boolean)||'',framed:'',busy:true};
  },
  dispose(){closed=true;clearTimeout(rest);queue.length=0;open.clear();if(worker)worker.terminate();for(const entry of known.values())if(entry.cut)URL.revokeObjectURL(entry.cut);known.clear();},
 };
}
