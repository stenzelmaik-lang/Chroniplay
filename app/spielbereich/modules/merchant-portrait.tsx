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

const GREETINGS: Record<string, string> = {
  rost: "Schlüssel? Werkzeug? Ich frag nicht, woher. Du fragst nicht, wohin.",
  kurator: "Treten Sie ein. Fassen Sie bitte nichts an, das Sie nicht bezahlen können.",
  "nachtapotheke-am-ring": "Notdienst. Rezept dabei, oder brauchen Sie nur Verbandszeug?",
  "dr-hagen": "Keine Namen, keine Akte. Zeigen Sie mir, wo es blutet.",
  sendemast: "Vorne Displays, hinten Wanzen. Was darf's sein?",
  "spaeti-bei-kaya": "Na, auch wach? Kaffee ist frisch, der Rest ist ehrlich.",
  "fundus-lindner": "Für jeden Auftritt die passende Hülle. Bis morgen früh geändert.",
  "waidwerk-kessler": "Ausweis und Grund, dann reden wir über Kaliber.",
  "arbeitsschutz-nord": "Großhandel. Wer hier kauft, plant für schlechte Nächte.",
  "copyshop-schluesseldienst-behrens": "Kopien vorne. Was Sie wirklich wollen, liegt unter der Theke.",
};
const FALLBACK = ["Was darf's sein? Ich hab nicht ewig Zeit.", "Kommen Sie rein, bevor jemand Sie sieht.", "Bar oder gar nicht. Was suchen Sie?", "Für Stammkunden liegt immer was unter der Theke.", "Nachts sind die Preise ehrlicher. Meistens."];

/** A short in-character line for the shop screen; stable per merchant. */
export function merchantGreeting(name: string) {
  const slug = merchantSlug(name);
  if (GREETINGS[slug]) return GREETINGS[slug];
  let h = 0; for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}
