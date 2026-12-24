import {useCallback,useEffect,useLayoutEffect,useRef,useSyncExternalStore} from 'react';

/** A phone, upright or sideways: the own condition is one line there (vitals.module.css), and the others are read in its drawer. */
const small='(max-width:700px),(max-height:520px)';
const watchSmall=(changed:()=>void)=>{const query=window.matchMedia(small);query.addEventListener('change',changed);return()=>query.removeEventListener('change',changed);};
/** Asked for its width, a window lays out the page first; a media query does not. */
const narrow=()=>window.matchMedia('(max-width:700px)').matches;
export const useSmallTable=()=>useSyncExternalStore(watchSmall,()=>window.matchMedia(small).matches,()=>false);

/** Menu button with its gap; both side paddings of the header and the gaps between its three parts, see stage.module.css. */
const menu=56,edges=2*14+2*12;
/** The same on a phone, where faces and tools stand closer together. */
const smallMenu=46,smallEdges=2*8+2*8;
/** What gives way when one line is too short: the pills take a line of their own, then names wrap without the condition below, then only faces stay. */
const steps=['pills','names','faces'];

/**
 * Header and tools of the 3D table fit themselves to the room there is. How wide the header gets depends on names,
 * states and on how many people sit there (`data-header`); how much height the tools have depends on the window and on
 * the own condition below them (`data-rail="wide"`: two columns instead of a cut-off list). Both are written to the
 * element that gets this ref. Phones always show faces only. When a full round does not fit between menu and voice, the
 * button that folds the faces away gives its place first (`data-crowd`), then the faces move together (`--tt-stack`).
 */
export function useTableFit(active:boolean){
 const table=useRef<HTMLDivElement>(null),known=useRef('');
 // Names, states, tools and the window can have changed with every render; the same content is not measured again.
 const fitHeader=useCallback(()=>{
  const app=table.current,bar=app?.querySelector<HTMLElement>('[data-cover=top]');if(!app||!bar)return;
  const reset=()=>{delete app.dataset.header;delete app.dataset.crowd;app.style.removeProperty('--tt-pills');app.style.removeProperty('--tt-stack');};
  if(!active){reset();known.current='';return;}
  const pills=app.querySelector<HTMLElement>('[data-side=pressure]'),seats=bar.querySelector<HTMLElement>('nav[aria-label=Spielerleiste],[data-folded=true]'),tools=bar.lastElementChild as HTMLElement;
  const content=[document.fonts.status,pills?.textContent,seats?.dataset.folded,seats?.textContent,tools.textContent,tools.querySelectorAll('button').length].join('|');
  if(content===known.current)return;
  known.current=content;reset();
  if(narrow()){
   const faces=[...seats?.querySelectorAll<HTMLElement>(':scope>div')||[]],fold=seats?.querySelector<HTMLElement>('button[aria-label="Spielerleiste ausblenden"]');if(faces.length<2)return;
   const last=()=>(fold?.offsetWidth?fold:faces[faces.length-1]).getBoundingClientRect().right,over=()=>last()-faces[0].getBoundingClientRect().left+8-(bar.clientWidth-smallEdges-smallMenu-tools.scrollWidth);
   if(over()<=0)return;app.dataset.crowd='';const rest=over();if(rest>0)app.style.setProperty('--tt-stack',-Math.min(26,Math.ceil(rest/(faces.length-1)))+'px');
   return;
  }
  const free=()=>bar.clientWidth-edges-Math.max(seats?.scrollWidth||0,seats?.offsetWidth||0)-tools.scrollWidth,wanted=Math.max(menu-10,pills?.offsetWidth?menu+pills.offsetWidth:0);
  if(wanted<=free()){app.style.setProperty('--tt-pills',wanted+'px');return;}
  for(const step of steps){app.dataset.header=step;if(free()>=menu-10)return;}
 },[active]);
 useLayoutEffect(()=>{fitHeader();});
 // Faces and the voice button come and go on their own, without a render of the table.
 useEffect(()=>{
  const bar=table.current?.querySelector('[data-cover=top]');if(!active||!bar)return;
  const app=table.current,look=()=>{const before=app?.dataset.header;fitHeader();if(app?.dataset.header!==before)app?.dispatchEvent(new Event('transitionend'));}; // the camera looks again at what is covered
  const watch=new MutationObserver(look),again=()=>{known.current='';look();};watch.observe(bar,{childList:true,subtree:true,characterData:true});
  document.fonts.addEventListener('loadingdone',again);window.addEventListener('resize',again);
  return()=>{watch.disconnect();document.fonts.removeEventListener('loadingdone',again);window.removeEventListener('resize',again);};
 },[active,fitHeader]);
 // The own condition reports its height as a custom property on the host around the table (useReserve in vitals.tsx).
 useEffect(()=>{
  const app=table.current,host=app?.closest<HTMLElement>('[data-chroniplay-stage]');if(!active||!app||!host)return;
  const fit=()=>{
   const rail=app.querySelector<HTMLElement>('[data-cover=left]'),before=app.dataset.rail;if(!rail)return;
   delete app.dataset.rail;if(!narrow()&&rail.scrollHeight>rail.clientHeight+1)app.dataset.rail='wide';
   if(app.dataset.rail!==before)app.dispatchEvent(new Event('transitionend')); // the camera looks again at what is covered
  };
  fit();const watch=new MutationObserver(fit);watch.observe(host,{attributes:true,attributeFilter:['style']});window.addEventListener('resize',fit);
  return()=>{watch.disconnect();window.removeEventListener('resize',fit);delete app.dataset.rail;};
 },[active]);
 return table;
}
