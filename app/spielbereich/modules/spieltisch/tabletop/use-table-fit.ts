import {useEffect,useLayoutEffect,useRef} from 'react';

/** Menu button with its gap; both side paddings of the header and the gaps between its three parts, see stage.module.css. */
const menu=56,edges=2*14+2*12;
/** What gives way when one line is too short: the pills take a line of their own, then names wrap without the condition below, then only faces stay. */
const steps=['pills','names','faces'];

/**
 * Header and tools of the 3D table fit themselves to the room there is. How wide the header gets depends on names,
 * states and on how many people sit there (`data-header`); how much height the tools have depends on the window and on
 * the own condition below them (`data-rail="wide"`: two columns instead of a cut-off list). Both are written to the
 * element that gets this ref. Phones have their own order.
 */
export function useTableFit(active:boolean){
 const table=useRef<HTMLDivElement>(null),known=useRef('');
 // Names, states, tools and the window can have changed with every render; the same content is not measured again.
 useLayoutEffect(()=>{
  const app=table.current,bar=app?.querySelector<HTMLElement>('[data-cover=top]');if(!app||!bar)return;
  if(!active){delete app.dataset.header;app.style.removeProperty('--tt-pills');known.current='';return;}
  const pills=app.querySelector<HTMLElement>('[data-side=pressure]'),seats=bar.querySelector<HTMLElement>('nav[aria-label=Spielerleiste],[data-folded=true]'),tools=bar.lastElementChild as HTMLElement;
  const content=[window.innerWidth,document.fonts.status,pills?.textContent,seats?.dataset.folded,seats?.textContent,tools.textContent,tools.childElementCount].join('|');
  if(content===known.current)return;
  known.current=content;delete app.dataset.header;app.style.removeProperty('--tt-pills');
  if(window.innerWidth<=700)return;
  const free=()=>bar.clientWidth-edges-Math.max(seats?.scrollWidth||0,seats?.offsetWidth||0)-tools.scrollWidth,wanted=Math.max(menu-10,pills?.offsetWidth?menu+pills.offsetWidth:0);
  if(wanted<=free()){app.style.setProperty('--tt-pills',wanted+'px');return;}
  for(const step of steps){app.dataset.header=step;if(free()>=menu-10)return;}
 });
 // The own condition reports its height as a custom property on the host around the table (useReserve in vitals.tsx).
 useEffect(()=>{
  const app=table.current,host=app?.closest<HTMLElement>('[data-chroniplay-stage]');if(!active||!app||!host)return;
  const fit=()=>{
   const rail=app.querySelector<HTMLElement>('[data-cover=left]'),before=app.dataset.rail;if(!rail)return;
   delete app.dataset.rail;if(window.innerWidth>700&&rail.scrollHeight>rail.clientHeight+1)app.dataset.rail='wide';
   if(app.dataset.rail!==before)app.dispatchEvent(new Event('transitionend')); // the camera looks again at what is covered
  };
  fit();const watch=new MutationObserver(fit);watch.observe(host,{attributes:true,attributeFilter:['style']});window.addEventListener('resize',fit);
  return()=>{watch.disconnect();window.removeEventListener('resize',fit);delete app.dataset.rail;};
 },[active]);
 return table;
}
