import {CATEGORIES,CHECK_LABELS,DAMAGE_LABELS,SPECIES_LABELS,FIGURE_TYPES,damageText,healthOf,threatDots,threatLabel,type FigureAction,type FigureStats,type FigureType} from '@/domain/standard-figures';
import styles from './figure-preview.module.css';
import {ThumbImage} from './file-thumb';

/** Option text in the figure select: name plus danger dots, so the GM sees the range at a glance. */
export const figureOptionLabel=(t:FigureType)=>`${t.name} ${threatDots(t.threat)}`;
/** Group option text with the number of figures in the group. */
export const groupOptionLabel=(c:typeof CATEGORIES[number])=>`${c.label} (${FIGURE_TYPES.filter(t=>t.category===c.id).length})`;

export const actionSource=(a:FigureAction)=>a.fixed?`fester Wert: ${a.attribute}`:`${a.attribute}${a.ability?` + ${a.ability}`:''}`;

export function soakText(stats:FigureStats){
 const s=stats.soak;
 if(!s)return 'kein Aufsaugen';
 return `${DAMAGE_LABELS.bashing} ${s.bashing} · ${DAMAGE_LABELS.lethal} ${s.lethal} · ${DAMAGE_LABELS.aggravated} ${s.aggravated}`;
}

/** Compact statblock of a base figure before it is added or inserted. `portraitId`: the half-body picture of the catalogue,
 *  only for the GM; `tableImage` says whether a full-body picture is ready for the table. */
export function FigurePreview({type,stats,portraitId,tableImage}:{type:FigureType;stats:FigureStats;portraitId?:string;tableImage?:boolean}){
 const health=healthOf(stats),disciplines=Object.entries(stats.disciplines||{});
 const swarm=type.species==='schwarm';
 return <section className={styles.preview} aria-label={`Vorschau: ${type.name}`}>
  {portraitId!==undefined&&<div className={styles.picture}>{portraitId?<ThumbImage id={portraitId} className={styles.portrait} alt={`Halbkörperbild: ${type.name}`}/>:<span className={styles.portrait} aria-hidden="true">kein Bild</span>}
   <small className={styles.muted}>{portraitId?'Halbkörperbild, nur für dich.':'Für diese Figur ist noch kein Katalogbild hinterlegt.'} {tableImage?'Beim Ausspielen sehen die Spieler das Ganzkörperbild.':'Ohne eigenes Bild kann die Figur nicht an den Tisch.'}</small></div>}
  <div className={styles.head}><strong>{type.name}</strong><span className={styles.threat} title="Gefahr der Basisfigur">{threatDots(type.threat)} {threatLabel(type.threat)}</span><span className={styles.muted}>{SPECIES_LABELS[type.species]} · {CHECK_LABELS[type.check]}</span></div>
  <p className={styles.muted}>{type.description} {type.behavior}</p>
  {stats.encounter&&<p className={styles.encounter}>{stats.encounterHint}</p>}
  <ul className={styles.facts}>
   <li>Gesundheit <b>{health.length}</b> Stufen</li>
   <li>Aufsaugen <b>{soakText(stats)}</b></li>
   <li>Initiative <b>1W10 + {stats.initiative??stats.attributes.Geschick+stats.attributes.Geistesschärfe}</b></li>
   {!swarm&&<li>Willenskraft <b>{stats.willpower}</b></li>}
   {stats.bloodMax!==null&&<li>{stats.resource||'Blut'} <b>{stats.bloodMax}</b></li>}
   {stats.armor&&<li>Rüstung <b>{stats.armor.rating}</b> (−{stats.armor.penalty} Geschick)</li>}
  </ul>
  {!!disciplines.length&&<p className={styles.muted}>Kräfte: {disciplines.map(([k,v])=>`${k} ${v}`).join(', ')}</p>}
  <ul className={styles.acts} aria-label="Schnellaktionen">{stats.actions.map(a=><li key={a.id}><span>{a.label} <small className={styles.muted}>({actionSource(a)})</small></span><span className={styles.pool}>{a.pool} Würfel</span>{a.damage&&<span>{damageText(a,stats.disciplines)}</span>}</li>)}</ul>
  {!!type.traits.length&&<ul className={styles.traits}>{type.traits.map(t=><li key={t}>{t}</li>)}</ul>}
  {type.note&&<p className={styles.muted}>{type.note}</p>}
  <p className={styles.muted}>Grundlage: {type.basis}</p>
 </section>;
}
