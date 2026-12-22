import styles from './dice-pad.module.css';
export type DieTone='neutral'|'success'|'one'|'cancelled'|'idle';
export const dieTone=(value:number,target:number,cancelled:boolean):DieTone=>cancelled?'cancelled':value===1?'one':value>=target?'success':'neutral';
/** Ein W10 von vorn. Nur Zeichnung: Zahl und Bedeutung kommen fertig herein. */
export function DieFace({value,tone='neutral',className}:{value?:number;tone?:DieTone;className?:string}){
 return <svg viewBox="0 0 44 48" className={styles.face+(className?' '+className:'')} data-tone={tone} aria-hidden="true" focusable="false">
  <path className={styles.side} d="M22 1 41 16v15L22 47 3 31V16Z"/>
  <path className={styles.sideLight} d="M22 1 3 16l4 11L22 6Z"/>
  <path className={styles.sideDark} d="M22 47 41 31l-4-4-15 8Z"/>
  <path className={styles.front} d="M22 5 37 27 22 35 7 27Z"/>
  <path className={styles.edge} d="M22 1 41 16v15L22 47 3 31V16ZM22 5 37 27 22 35 7 27ZM22 1v4M3 16l4 11-4 4M41 16l-4 11 4 4M22 35v12"/>
  {value!==undefined&&<text x="22" y="28" textAnchor="middle">{value}</text>}
  {tone==='cancelled'&&<path className={styles.strike} d="M8 33 36 13"/>}
 </svg>;
}
