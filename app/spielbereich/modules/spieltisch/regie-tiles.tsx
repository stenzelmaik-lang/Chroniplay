"use client";

import {useCallback,useEffect,useState,type ReactNode} from 'react';
import {regieTileId} from '@/domain/regie-studio';

export type TileProps = {title:string; children:ReactNode; area?:string; open?:boolean};
type Layout = {order:string[]; hidden:string[]; wide:string[]};
const initial:Layout = {order:['narration','atmosphere','dialogue','interactions','material'],hidden:[],wide:[]};

export function Block(props:TileProps){return <>{props.children}</>;}

export function useRegieLayout(key:string){
 const [saved,setSaved]=useState<{key:string;layout:Layout}|null>(null);
 useEffect(()=>{
  let layout=initial;
  try {
   const raw=JSON.parse(localStorage.getItem(key)||'null');
   if(raw && ['order','hidden','wide'].every(field=>Array.isArray(raw[field])&&raw[field].every((item:unknown)=>typeof item==='string')))layout={order:raw.order.map(regieTileId),hidden:raw.hidden.map(regieTileId),wide:raw.wide.map(regieTileId)};
  } catch {/* A malformed or unavailable preference falls back to the default. */}
  queueMicrotask(()=>setSaved({key,layout}));
 },[key]);
 const change=useCallback((update:(layout:Layout)=>Layout)=>setSaved(current=>({key,layout:update(current?.key===key?current.layout:initial)})),[key]);
 useEffect(()=>{if(saved?.key===key)try{localStorage.setItem(key,JSON.stringify(saved.layout));}catch{/* Storage is optional. */}},[key,saved]);
 const reveal=useCallback((id:string)=>change(layout=>layout.hidden.includes(id)?{...layout,hidden:layout.hidden.filter(item=>item!==id)}:layout),[change]);
 return {layout:saved?.key===key?saved.layout:initial,change,reveal};
}


