/**
 * Turns every full-body picture into a standing figure by itself: one after the other, in the background, on this device.
 * Nothing is uploaded or stored. The results live only as long as this table is open.
 */
/** From this score a cut stands on the table. Below it the picture stays framed. */
export const usable=.6;
/** @param {()=>void} changed called as soon as a picture is ready */
export function createFigurePictures(changed){
 const known=new Map(),queue=[],open=new Map();let worker=null,number=0,running=false,rest=0,closed=false;
 const giveUp=()=>{worker=false;for(const {reject} of open.values())reject(Error('No background worker'));open.clear();};
 // The worker comes when there is work and leaves afterwards. Where it cannot start, this window computes.
 function hire(){
  if(worker!==null)return worker;
  try{
   const hired=worker=new Worker(new URL('./cutout-worker.mjs',import.meta.url),{type:'module'});
   hired.onmessage=({data})=>{const job=open.get(data.id);open.delete(data.id);if(data.error)job?.reject(Error(data.error));else job?.resolve(data);};
   hired.onerror=event=>{event.preventDefault?.();if(worker===hired)giveUp();};
  }catch{worker=false;}
  return worker;
 }
 async function cut(file){
  clearTimeout(rest);const hired=hire();
  if(hired){try{return await new Promise((resolve,reject)=>{open.set(++number,{resolve,reject});hired.postMessage({id:number,file});});}catch(error){if(worker)throw error;}}
  return (await import('./cutout.mjs')).cutImage(file);
 }
 async function work(){
  if(running||closed)return;const entry=queue.shift();if(!entry)return;running=true;entry.state='working';
  try{
   const response=await fetch(entry.src);if(!response.ok)throw Error('HTTP '+response.status);
   const result=await cut(await response.blob());if(closed)return;
   Object.assign(entry,{state:'ready',score:result.score,pose:result.pose,cut:result.blob&&result.score>=usable?URL.createObjectURL(result.blob):''});
  }catch{entry.state='failed';}
  running=false;changed();
  if(queue.length)void work();else rest=setTimeout(()=>{if(worker&&!open.size){worker.terminate();worker=null;}},20000);
 }
 const get=src=>{let entry=known.get(src);if(!entry){entry={src,state:'waiting',cut:'',score:0,pose:'half',since:performance.now()};known.set(src,entry);queue.push(entry);void work();}return entry;};
 return {
  /**
   * The best picture of a person for the table: from head to toe, otherwise half, otherwise the portrait.
   * `cut` is the free-standing figure, `framed` the picture as a card. Both empty while the first cut is about to be ready.
   * @param {string[]} sources
   */
  best(sources){
   const entries=[...new Set(sources.filter(Boolean))].map(get);
   for(const pose of ['full','half','portrait']){const found=entries.find(e=>e.cut&&e.pose===pose);if(found&&!entries.some(e=>e.state!=='ready'&&e.state!=='failed'&&pose!=='full'))return {cut:found.cut,framed:''};}
   const first=entries.find(e=>e.state!=='failed');if(!first)return {cut:'',framed:''};
   const busy=entries.some(e=>e.state==='waiting'||e.state==='working');
   return busy?{cut:entries.find(e=>e.cut)?.cut||'',framed:'',busy:true}:{cut:'',framed:first.src};
  },
  dispose(){closed=true;clearTimeout(rest);queue.length=0;open.clear();if(worker)worker.terminate();for(const entry of known.values())if(entry.cut)URL.revokeObjectURL(entry.cut);known.clear();},
 };
}
