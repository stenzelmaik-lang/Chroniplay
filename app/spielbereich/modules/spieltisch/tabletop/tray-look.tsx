import {Volume2,VolumeX} from 'lucide-react';
import type {TrayLook} from '@/domain/live-tabletop';
import {clothNames,metalNames,metalTones,trayTones} from './tabletop-view';
import css from './tabletop.module.css';

/** Everybody chooses the own dice tray. The others see it while this person throws. */
export function TrayLookPicker({look,sound,onChange,onSound}:{look:TrayLook;sound:boolean;onChange:(change:Partial<TrayLook>)=>void;onSound:(on:boolean)=>void}){
 const own=look.cloth.startsWith('#');
 return <section className={css.looks} aria-label="Deine Würfelschale">
  <h2>Deine Würfelschale</h2>
  <div role="group" aria-label="Farbe des Samts" className={css.swatches}>
   {Object.entries(clothNames).map(([id,name])=>{const {base,sheen}=trayTones({cloth:id,metal:look.metal});return <button type="button" key={id} aria-pressed={look.cloth===id} aria-label={name} title={name} style={{background:`linear-gradient(150deg,${sheen},${base} 62%)`}} onClick={()=>onChange({cloth:id})}/>;})}
   <label className={css.own} data-chosen={own||undefined} title="Eigene Farbe"><input type="color" aria-label="Eigene Farbe für den Samt" value={own?look.cloth:'#8a4fbf'} onChange={event=>onChange({cloth:event.target.value.toLowerCase()})}/></label>
  </div>
  <div role="group" aria-label="Metall der Beschläge" className={css.swatches}>
   {Object.entries(metalNames).map(([id,name])=><button type="button" key={id} data-metal aria-pressed={look.metal===id} aria-label={name} title={name} style={{background:`linear-gradient(150deg,#fff8,transparent 45%),${metalTones[id]}`}} onClick={()=>onChange({metal:id})}/>)}
  </div>
  <button type="button" className={css.quiet} aria-pressed={sound} onClick={()=>onSound(!sound)}>{sound?<Volume2 size={16} aria-hidden="true"/>:<VolumeX size={16} aria-hidden="true"/>} Würfelgeräusche {sound?'an':'aus'}</button>
 </section>;
}
