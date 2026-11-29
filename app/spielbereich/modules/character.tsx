"use client";

import type { ReactNode } from "react";
import type {Entry} from "@/domain/legacy";
import { CharacterCreationFields } from "./character-creation-fields";

export const attrsGroups = [
  ["Körperlich", ["Körperkraft", "Geschick", "Widerstandsfähigkeit"]],
  ["Sozial", ["Charisma", "Manipulation", "Erscheinungsbild"]],
  ["Mental", ["Wahrnehmung", "Intelligenz", "Geistesschärfe"]],
] as const;
export const skillGroups = [
  ["Talente", ["Aufmerksamkeit", "Ausdruck", "Ausflüchte", "Einschüchtern", "Empathie", "Führungsqualitäten", "Handgemenge", "Magiegespür", "Sportlichkeit", "Szenekenntnis"]],
  ["Fertigkeiten", ["Diebstahl", "Etikette", "Fahren", "Handwerk", "Heimlichkeit", "Nahkampf", "Schusswaffen", "Tierkunde", "Überleben", "Vortrag"]],
  ["Kenntnisse", ["Akademisches Wissen", "Computer", "Finanzen", "Gesetzeskenntnis", "Medizin", "Nachforschungen", "Naturwissenschaften", "Okkultismus", "Politik", "Technologie"]],
] as const;
export type CharacterCompanionNote = { id:string; title:string; text:string; visibility:string; version:number; createdAt:string; updatedAt:string; canEdit:boolean };
export type CharacterCompanionMedia = { id:string; type:string; caption?:string; shared?:boolean; name:string; mime:string; visibility:string; src:string };
export type CharacterCompanionRelationship = { id:string; targetId:string; name:string; type:string; status:string; favor:number|null; role:string; visibility:string };
export type CharacterCompanionSession = { id:string; title:string; date:string; summary:string } | null;
export type CharacterDetailProjection = { identity: Record<string, unknown>; sheet: Record<string, unknown>; roleplay: Record<string, unknown>; progression: Record<string, unknown>; permissions: Record<string, unknown>; revision: {version:number;updatedAt?:string}; companion?: {media:CharacterCompanionMedia[];notes:CharacterCompanionNote[];relationships:CharacterCompanionRelationship[];lastSession:CharacterCompanionSession} };
type Item = {id?:string; name?:string; value?:number; cost?:number; category?:"Talent"|"Fertigkeit"|"Kenntnis"};
const list=(v:unknown):Item[]=>Array.isArray(v)?v as Item[]:[];
const clamp=(v:unknown,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))?Math.trunc(Number(v)):min));

export function Dots({value,onChange,max=5,disabled=false,label="Wert"}:{value:number;onChange?:(n:number)=>void;max?:number;disabled?:boolean;label?:string}){
 const safe=clamp(value,0,max); return <span className="dots" role="group" aria-label={label}>{!disabled&&<button type="button" className="dot-clear" aria-label={label+" auf null setzen"} onClick={()=>onChange?.(0)}>×</button>}{Array.from({length:max},(_,i)=><button type="button" key={i} className={i<safe?"dot active":"dot"} disabled={disabled} aria-label={label+": "+(i+1)+" von "+max} aria-pressed={i<safe} onClick={()=>onChange?.(i+1)}>●</button>)}</span>
}
export function RatingGroup({title,names,values,onChange,disabled=false}:{title:string;names:readonly string[];values:Record<string,number>;onChange?:(name:string,n:number)=>void;disabled?:boolean}){const stored=Object.keys(values);const missing=disabled&&!names.some(name=>name in values)&&(title==="Tugenden"?!stored.length:["Körperlich","Sozial","Mental"].includes(title));return <section className="rating-section"><h4>{title}</h4>{missing?<p className="muted">Noch nicht erfasst.</p>:<div className="v20-rating-list">{(title==="Tugenden"&&stored.length?stored:names).map(name=><div className="v20-rating-row" key={name}><span>{name}</span><Dots value={Number(values[name]??0)} onChange={n=>onChange?.(name,n)} max={disabled?Math.max(5,Number(values[name]??0)):5} disabled={disabled} label={name}/></div>)}</div>}</section>}
/** Rated lists (disciplines, backgrounds, extra abilities) read like the paper sheet: name and dots. */
export function CharacterListReadout({label,value,metric="value"}:{label:string;value:unknown;metric?:"value"|"cost"}){if(typeof value==="string")return <section className="rating-section"><h4>{label}</h4><p className="muted preserve-lines">{value||"Keine Einträge."}</p></section>;const rows=list(value);return <section className="rating-section"><h4>{label}</h4>{rows.length?metric==="value"?<div className="v20-rating-list">{rows.map((r,i)=><div className="v20-rating-row" key={i}><span>{r.category?r.category+": ":""}{r.name||"Unbenannt"}</span><Dots value={Number(r.value??0)} max={Math.max(5,Number(r.value??0))} disabled label={r.name||label}/></div>)}</div>:rows.map((r,i)=><p className="character-list-line" key={i}>{r.name||"Unbenannt"} <b>{r.cost??0} {(r.cost??0)===1?"Punkt":"Punkte"}</b></p>):<p className="muted">Keine Einträge.</p>}</section>}

export function CharacterFields({edit,patchBody,field,campaignId,isGm=false}:{edit:Entry;patchBody:(key:string,value:unknown)=>void;field:(label:string,key:string,large?:boolean,type?:string)=>ReactNode;campaignId:string;isGm?:boolean}){return <CharacterCreationFields edit={edit} patchBody={patchBody} field={field} campaignId={campaignId} isGm={isGm}/>;}


