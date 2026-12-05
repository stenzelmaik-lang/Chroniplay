"use client";
// Szene 2.0 in der Regie (Drawer und Zweitfenster): what the SL prepared in the workshop beyond the classic fields.
// Reading never releases anything; the only action here is "Stimmung aktivieren", built from existing stage commands.
import type {ReactNode} from 'react';
import {Palette,Play} from 'lucide-react';
import {castPresenceLabels,castRoleLabels,materialHowLabels,type RegieCast,type RegieMaterialUse,type RegieMood,type RegieNpcBlock,type RegieNpcFact,type RegieOverview,type RegiePassage} from '@/domain/regie-workshop';
import {effectLabels} from './atmosphere';
import {ThumbImage} from '../file-thumb';
import styles from './regie-workshop.module.css';

type TextView=(props:{value:string;empty:string})=>ReactNode;

export function RegieOverviewBox({overview}:{overview:RegieOverview|null|undefined}){
 if(!overview)return null;
 const rows:[string,string][]=([['Ausgangslage',overview.situation],['Zweck',overview.purpose],['Voraussetzungen',overview.prerequisites],['Grundton',overview.tone]] as [string,string][]).filter(([,v])=>v.trim());
 return <section className={styles.overview} aria-label="Überblick der Szene">
  <dl>{rows.map(([k,v])=><div key={k} style={{display:'contents'}}><dt>{k}</dt><dd>{v}</dd></div>)}
   {!!overview.entries.length&&<><dt>Einstiege</dt><dd><ul>{overview.entries.map((e,i)=><li key={i}>{e}</li>)}</ul></dd></>}
   <dt>Ende</dt><dd>{overview.ending==='fixed'?'Festes Ende':'Offen'}</dd>
  </dl>
 </section>;
}

/**
 * Narration passages in order. The read-aloud text is what the players may hear; the direction is SL-only and is never
 * part of the released narration (the server builds that from the texts alone).
 */
export function RegiePassages({passages,Text,busy,onMood,current,onCurrent}:{passages:RegiePassage[];Text:TextView;busy:boolean;onMood?:(moodId:string)=>void;
 /** Reaktionspult: the passage the GM is reading now; earlier ones go quiet. Local only, nothing is shared. */ current?:string;onCurrent?:(id:string)=>void}){
 const at=current?passages.findIndex(p=>p.id===current):-1;
 return <ol className={styles.passages} aria-label="Erzählabschnitte">
  {passages.map((p,i)=><li key={p.id} className={styles.passage} data-passage={p.id} data-current={i===at||undefined} data-done={at>=0&&i<at||undefined}>
   <header>{onCurrent?<button type="button" className={styles.passageMark} aria-pressed={i===at} title="Hier lese ich gerade" onClick={()=>onCurrent(p.id)}><span>{i+1}</span></button>:<small>Abschnitt {i+1}</small>}{p.title.trim()&&<h4>{p.title}</h4>}</header>
   {p.direction.trim()&&<p className={styles.direction} data-direction=""><strong>Regie · nur SL</strong>{p.direction}</p>}
   <Text value={p.text} empty="Kein Vorlesetext in diesem Abschnitt."/>
   {p.moodId&&onMood&&<button type="button" disabled={busy} onClick={()=>onMood(p.moodId)}><Palette/> Stimmung „{p.moodName}“ starten</button>}
  </li>)}
 </ol>;
}

export function moodSummary(m:RegieMood){
 const parts=[m.backdrop?'Bild':'',m.youtube.length?m.youtube.length+' Musiktitel':'',m.effects.length?m.effects.map(e=>effectLabels[e]).join(', '):'keine Effekte'].filter(Boolean);
 return parts.join(' · ');
}

/** Named moods of the scene; one click sets picture, effects and music for the whole round. */
export function RegieMoods({moods,activeBackdrop,busy,onMood}:{moods:RegieMood[];activeBackdrop?:string;busy:boolean;onMood:(moodId:string)=>void}){
 if(!moods.length)return <p className={styles.use}>Für diese Szene sind keine Stimmungen vorbereitet. Du legst sie in der Werkbank unter „Atmosphäre“ an.</p>;
 return <ul className={styles.moods} aria-label="Stimmungen der Szene">
  {moods.map(m=><li key={m.id} className={styles.mood} data-mood={m.id} data-active={!!m.backdrop&&m.backdrop.fileId===activeBackdrop}>
   <div className={styles.moodThumb}>{m.backdrop?<ThumbImage id={m.backdrop.fileId}/>:<span>Bild bleibt</span>}</div>
   <div className={styles.moodBody}>
    <h4>{m.name}{m.isDefault&&<> <span className={styles.badge}>Szenenstandard</span></>}</h4>
    <p>{moodSummary(m)}</p>
    <button type="button" disabled={busy} onClick={()=>onMood(m.id)}><Play/> Stimmung aktivieren · alle</button>
   </div>
  </li>)}
 </ul>;
}

/** The SL's role for one NPC in this scene (Beteiligte). */
export function RegieCastRole({cast,Text}:{cast:RegieCast|undefined;Text:TextView}){
 if(!cast)return null;
 const rows=(Object.keys(castRoleLabels) as (keyof RegieCast['role'])[]).filter(k=>cast.role[k].trim());
 return <div data-cast-role="">
  <p className={styles.use}><span className={styles.badge}>{castPresenceLabels[cast.presence]}</span></p>
  {!!rows.length&&<dl className={styles.role}>{rows.map(k=><div key={k} style={{display:'contents'}}><dt>{castRoleLabels[k]}</dt><dd>{cast.role[k]}</dd></div>)}</dl>}
  {cast.dialogue.trim()&&<><p className={styles.use}><b>Dialoghilfen</b></p><Text value={cast.dialogue} empty=""/></>}
  {cast.cardNote.trim()&&<p className={styles.use}><b>Zusatz für die Spielerkarte (noch nicht ausgespielt):</b> {cast.cardNote}</p>}
 </div>;
}

/** How a library material comes into play in this scene (Verwendung). */
export function MaterialUseHint({use}:{use:RegieMaterialUse|undefined}){
 if(!use)return null;
 return <p className={styles.use} data-material-use=""><b>{materialHowLabels[use.how]}</b>{use.how==='handover'&&use.byNpc?' von '+use.byNpc:''}{use.condition.trim()?' · Bedingung: '+use.condition:''}{use.audience.trim()?' · Für: '+use.audience:''}{use.takeable?'':' · nicht einsteckbar'}</p>;
}

export function PlaceNote({note,unlockable}:{note?:string;unlockable?:boolean}){
 if(!note?.trim()&&!unlockable)return null;
 return <p className={styles.placeNote} data-place-note="">{unlockable&&<span className={styles.badge}>In dieser Szene freischaltbar</span>}{unlockable&&note?.trim()?' ':''}{note}</p>;
}

/** NSC-Akte at a glance: identity facts and the dossier blocks (profile, secrets, agenda, playstyle). SL only. */
export function RegieNpcDossier({facts,blocks,Text}:{facts?:RegieNpcFact[];blocks?:RegieNpcBlock[];Text:TextView}){
 if(!facts?.length&&!blocks?.length)return null;
 return <div data-npc-dossier="">
  {!!facts?.length&&<dl className={styles.role}>{facts.map(f=><div key={f.label} style={{display:'contents'}}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
  {blocks?.map((b,i)=><details key={b.kind+i} open={b.kind==='short_profile'||b.kind==='profile'}><summary className={styles.use}><b>{b.label}</b>{b.kind.startsWith('sl_')?' · nur SL':''}</summary><Text value={b.content} empty=""/></details>)}
 </div>;
}
