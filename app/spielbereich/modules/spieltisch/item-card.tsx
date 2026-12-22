/* eslint-disable @next/next/no-img-element -- Freigestellte Gegenstandsbilder in fester Größe. */
"use client";
import type {PointerEvent as PE,ReactNode} from 'react';
import {Hand,Package,Sparkles,X} from 'lucide-react';
import type {StageItem} from '@/domain/live-stage';
import styles from './item-card.module.css';

type Drag={onPointerDown:(e:PE<HTMLElement>)=>void;onPointerMove:(e:PE<HTMLElement>)=>void;onPointerUp:(e:PE<HTMLElement>)=>void;onPointerCancel:(e:PE<HTMLElement>)=>void};
/**
 * Ausrüstung am Spieltisch: the card of an item a player shows or uses. It looks like the inventory slot (same frame
 * and ornament) so the equipment reads the same at the table. A bag lists what is inside. The owner (and the GM)
 * can take the card away; the item itself never leaves the inventory through this card.
 */
export function TableItemCard({title,item,text,src,busy,onRemove,drag,children}:{children?:ReactNode;title:string;item:StageItem;text?:string;src?:string;busy:boolean;onRemove?:()=>void;drag:Drag}){
 const lines=(text||'').split(/\n+/).map(s=>s.trim()).filter(Boolean);
 return <article className={styles.card} data-play={children?true:undefined} data-used={item.used||undefined} aria-label={(item.used?'Eingesetzt: ':'Gezeigt: ')+title} {...drag}>
  <header className={styles.head}><span>{item.used?<Sparkles size={13}/>:<Hand size={13}/>} {item.used?'setzt ein':'zeigt'}</span><strong>{item.holder}</strong>{onRemove&&<button type="button" className={styles.remove} disabled={busy} aria-label={title+' vom Tisch nehmen'} title="Vom Tisch nehmen" onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();onRemove();}}><X size={13}/></button>}</header>
  <div className={styles.frame}>{src?<img draggable={false} src={src} alt=""/>:<Package className={styles.placeholder} aria-hidden="true"/>}{item.quantity>1&&<span className={styles.count}>×{item.quantity}</span>}</div>
  <div className={styles.body}><small>{item.category}</small><h3>{title}</h3>{children}
   {item.contents?<><p className={styles.contentsHead}>Inhalt</p>{item.contents.length?<ul className={styles.contents}>{item.contents.map((c,i)=><li key={i}>{c}</li>)}</ul>:<p className={styles.muted}>Leer.</p>}</>:lines.length?<p className={styles.text}>{lines.join(' ')}</p>:null}
  </div>
 </article>;
}
