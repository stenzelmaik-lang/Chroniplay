"use client";
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Menu,Square} from 'lucide-react';
import css from './tabletop.module.css';

/**
 * Everything that leaves the table or changes the view, in one place at the top left. A click elsewhere or Escape closes it.
 * Ending the evening counts for the whole round, so it asks once more here.
 */
export function TableMenu({title,children,onEnd}:{title:string;children:ReactNode;onEnd?:()=>void}){
 const [open,setOpen]=useState(false),[sure,setSure]=useState(false),box=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const close=()=>{setOpen(false);setSure(false);};
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(!box.current?.contains(event.target as Node))close();};
  const escape=(event:KeyboardEvent)=>{if(event.key!=='Escape')return;event.preventDefault();event.stopPropagation();close();trigger.current?.focus();};
  window.addEventListener('pointerdown',outside,true);window.addEventListener('keydown',escape,true);
  return()=>{window.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',escape,true);};
 },[open]);
 return <div ref={box} className={css.menu}>
  <button ref={trigger} type="button" className={css.round} aria-label="Menü" title="Menü" aria-expanded={open} aria-controls="tabletop-menu" onClick={()=>open?close():setOpen(true)}><Menu size={20}/></button>
  {open&&<div id="tabletop-menu" className={css.menuPanel} role="group" aria-label="Menü">
   <p>{title}</p>
   <div onClick={close}>{children}</div>
   {onEnd&&<div className={css.menuEnd}>{sure?<><strong>Den Abend für alle beenden?</strong><div><button type="button" autoFocus onClick={()=>{close();onEnd();}}>Ja, beenden</button><button type="button" onClick={()=>setSure(false)}>Nein</button></div></>:<button type="button" aria-label="Abend beenden" onClick={()=>setSure(true)}><Square size={16} aria-hidden="true"/> Abend beenden</button>}</div>}
  </div>}
 </div>;
}
