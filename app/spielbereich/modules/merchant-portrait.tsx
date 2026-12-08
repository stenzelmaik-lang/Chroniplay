"use client";
/* eslint-disable @next/next/no-img-element -- Small local portrait files, no remote images. */
import {useState} from 'react';

/** Stable file name for a merchant portrait: "Späti bei Kaya" → "spaeti-bei-kaya". */
export function merchantSlug(name:string){
  return name.toLocaleLowerCase('de-DE').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').replace(/^(der|die|das)-/,'');
}

/** Portrait under /images/merchants/<slug>.webp; falls back to a monogram when no portrait exists. */
export function MerchantPortrait({name,className}:{name:string;className?:string}){
  const [missing,setMissing]=useState(false);
  const initials=name.replace(/[„“"]/g,'').split(/\s+/).filter(w=>/^\p{L}/u.test(w)&&!/^(der|die|das|bei|am|und|test)$/i.test(w)).slice(0,2).map(w=>w[0]).join('').toLocaleUpperCase('de-DE');
  if(missing)return <span className={className} data-monogram aria-hidden="true">{initials||'?'}</span>;
  return <img className={className} src={`/images/merchants/${merchantSlug(name)}.webp`} alt="" width={320} height={320} loading="lazy" decoding="async" onError={()=>setMissing(true)}/>;
}
