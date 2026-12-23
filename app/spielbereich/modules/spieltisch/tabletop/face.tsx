"use client";
/* eslint-disable @next/next/no-img-element -- Private participant pictures, and figures cut out on this device. */
import {useState,type CSSProperties} from 'react';
import type {Snapshot} from '../types';
import css from './face.module.css';

export const initials=(name:string)=>name.split(/\s+/).map(word=>/[\p{L}\p{N}]/u.exec(word)?.[0]||'').join('').slice(0,2).toUpperCase();

/** Head and shoulders of a person in a circle; initials until a picture is there or when it cannot be loaded. */
export function Face({name,src,ring,presence}:{name:string;src?:string|null;ring?:string;presence?:string}){
 const [broken,setBroken]=useState('');
 return <span className={css.face} style={ring?{'--face-ring':ring} as CSSProperties:undefined} data-presence={presence} aria-hidden="true">
  <span className={css.round}>{initials(name)}{src&&broken!==src&&<img src={src} alt="" draggable={false} decoding="async" onError={()=>setBroken(src)}/>}</span>
 </span>;
}

/** The players of the campaign at a glance: who is in the room right now and who is still missing. */
export function RoundFaces({members=[],crew}:{members?:NonNullable<Snapshot['campaignCrew']>;crew:Snapshot['crew']}){
 const players=members.filter(m=>!m.gm),here=players.filter(m=>m.presence!=='disconnected').length,shown=players.slice(0,8);
 return <><span className={css.faces}>{shown.map((m,i)=><span key={m.id} style={{zIndex:shown.length-i}}><Face name={m.name} src={crew.find(c=>c.id===m.id)?.avatar} presence={m.presence}/></span>)}{players.length>shown.length&&<b>+{players.length-shown.length}</b>}</span>
  <span className={css.count}>{players.length?here+' von '+players.length+(here===1?' ist da':' sind da'):'Noch niemand eingeladen'}</span></>;
}
