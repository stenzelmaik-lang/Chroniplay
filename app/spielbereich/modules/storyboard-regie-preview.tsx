"use client";

import {CheckCircle2,CircleDashed,AlertCircle} from 'lucide-react';
import {regieReadiness,type RegieReadinessState} from '@/domain/regie-guide';
import type {SceneDocument} from '@/domain/story-scene';
import styles from './storyboard-regie-preview.module.css';

const stateText:Record<RegieReadinessState,string>={ready:'Bereit',missing:'Leer',unassigned:'Nicht zugeordnet'};
const stateIcon={ready:CheckCircle2,missing:CircleDashed,unassigned:AlertCircle};

/**
 * CP-002 P0a: "In der Regie" in the Werkbank. Before play the GM sees per scene what is ready, where it appears in the
 * Regie and what players see (and when). Reading only: nothing is saved, nothing is released. Empty blocks are fine;
 * the GM decides what the scene needs.
 */
export function RegiePreview({doc}:{doc:SceneDocument}){
 const rows=regieReadiness(doc),ready=rows.filter(r=>r.state==='ready').length;
 return <details className={styles.preview} data-regie-preview="">
  <summary><strong>In der Regie</strong><span>{ready} von {rows.length} Bausteinen vorbereitet · was die SL wo findet und was der Tisch sieht</span></summary>
  <table>
   <thead><tr><th scope="col">Baustein</th><th scope="col">Stand</th><th scope="col">In der Regie</th><th scope="col">Am Tisch</th></tr></thead>
   <tbody>{rows.map(row=>{const Icon=stateIcon[row.state];return <tr key={row.id} data-readiness={row.id} data-state={row.state}>
    <th scope="row">{row.label}</th>
    <td><span className={styles.state} data-state={row.state}><Icon size={14} aria-hidden="true"/>{stateText[row.state]}</span><small>{row.detail}</small></td>
    <td>{row.regie}</td><td>{row.table}</td>
   </tr>;})}</tbody>
  </table>
  <p className={styles.note}>Diese Vorschau liest nur. Änderungen an der Vorbereitung kommen beim nächsten Laden in der Regie an; ausgespielt wird dadurch nichts.</p>
 </details>;
}
