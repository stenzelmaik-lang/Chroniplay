"use client";

import {Info} from 'lucide-react';
import {regieStatusLines} from '@/domain/regie-guide';
import type {Snapshot} from './types';
import styles from './regie-studio.module.css';

/**
 * CP-001 / CP-002: the evening status in the existing Regie head. One short line (what runs at the table, what the
 * GM looks at privately); details fold open in place, so the reading area stays. Only the GM's snapshot carries these
 * fields; nothing here is sent anywhere.
 */
export function RegieHeaderStatus({snapshot,offline,viewed}:{snapshot:Snapshot|null;offline:boolean;viewed:{id:string;title:string}}){
 const all=[...snapshot?.scenes||[],...snapshot?.moreScenes||[]];
 const tableId=snapshot?.stageSceneId||'';
 const tableScene=tableId?all.find(x=>x.id===tableId)?.title||'Szene außerhalb der Liste':'';
 const viewedIsTable=viewed.id===tableId;
 const lines=regieStatusLines({evening:snapshot?.evening||null,connected:!!snapshot&&!offline,tableScene,viewedScene:viewed.title,viewedIsTable,sharedNarration:snapshot?.sceneInfo?.title||''});
 return <details className={styles.headerStatus} data-regie-status="">
  <summary aria-label={'Abendstatus: am Tisch '+(tableScene||'keine Szene')+(viewedIsTable?'':', du siehst privat '+viewed.title)}>
   <Info size={14} aria-hidden="true"/><span className={styles.headerStatusText}>Am Tisch: <b data-table-scene="">{tableScene||'keine Szene'}</b>{!viewedIsTable&&<span data-private-view=""> · privat: {viewed.title}</span>}</span>
  </summary>
  <dl>{lines.map(line=><div key={line.id} style={{display:'contents'}}><dt>{line.label}</dt><dd data-tone={line.tone} data-status-line={line.id}>{line.value}</dd></div>)}</dl>
 </details>;
}
