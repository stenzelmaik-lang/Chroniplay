"use client";
/* eslint-disable @next/next/no-img-element -- Session-authorized media must bypass public image proxies. */
import {useEffect,useRef,useState,type PointerEvent as PE} from 'react';
import {Expand} from 'lucide-react';
import styles from './media-objects.module.css';

type Drag={onPointerDown:(e:PE<HTMLElement>)=>void;onPointerMove:(e:PE<HTMLElement>)=>void;onPointerUp:(e:PE<HTMLElement>)=>void;onPointerCancel:()=>void};

/** Stable small tilt per object, so every viewer sees the same card angle. */
export function tiltOf(id:string){let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))|0;return ((Math.abs(h)%9)-4)*.9;}

/** Photo card. Opening the detail view is personal and never changes the shared table. */
export function Polaroid({id,title,src,onOpen,drag}:{id:string;title:string;src:string;onOpen:()=>void;drag:Drag}){
 return <figure className={styles.polaroid} style={{rotate:tiltOf(id)+'deg'}} {...drag}>
  <button type="button" className={styles.photo} aria-label={title+' vergrößern'} onClick={e=>{e.stopPropagation();onOpen();}} onPointerDown={e=>e.stopPropagation()}><img draggable={false} src={src} alt={title} loading="lazy"/></button>
  <figcaption>{title}</figcaption>
 </figure>;
}



type Layer={id:string;key:string;src:string;title:string;leaving:boolean;transition?:string};
/** Scene backdrop with a slow crossfade: the new place fades in over the old one, which then fades out. */
export function StageBackdrop({image,className}:{image:{key:string;src:string;title:string;transition?:string}|null;className:string}){
 const [layers,setLayers]=useState<Layer[]>(()=>image?[{...image,id:crypto.randomUUID(),leaving:false}]:[]);
 const current=image?.key||'';
 useEffect(()=>{queueMicrotask(()=>setLayers(old=>{
  if((old.findLast(l=>!l.leaving)?.key||'')===current)return old;
  return [...old.map(l=>({...l,leaving:true})),...(image?[{...image,id:crypto.randomUUID(),leaving:false}]:[])];
 }));},[current,image]);
 useEffect(()=>{if(!layers.some(l=>l.leaving))return;const slow=layers.some(l=>l.transition==='slow');const t=window.setTimeout(()=>setLayers(old=>old.filter(l=>!l.leaving)),slow?3300:1500);return()=>window.clearTimeout(t);},[layers]);
 return <>{layers.map(l=><img key={l.id} className={className} data-leaving={l.leaving} data-transition={l.transition||'fade'} src={l.src} alt={l.leaving?'':'Schauplatz: '+l.title} decoding="async"/>)}</>;
}

/** Old CRT-style screen around the native video player. */
export function RetroScreen({title,src,onEnlarge,drag,skin}:{title:string;src:string;onEnlarge:()=>void;drag:Drag;skin?:string}){
 const video=useRef<HTMLVideoElement>(null);
 useEffect(()=>{const el=video.current;return()=>el?.pause();},[]);
 return <div className={styles.screen} data-skin={!!skin} style={skin?{backgroundImage:'url("'+skin+'")'}:undefined} {...drag}>
  <div className={styles.glass} onPointerDown={e=>e.stopPropagation()}><video ref={video} src={src} preload="none" controls playsInline aria-label={title}/></div>
  <div className={styles.panel}><strong>{title}</strong><button type="button" aria-label={title+' vergrößern'} onPointerDown={e=>e.stopPropagation()} onClick={()=>{video.current?.pause();onEnlarge();}}><Expand/></button></div>
 </div>;
}
