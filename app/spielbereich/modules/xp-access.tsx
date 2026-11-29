"use client";
// EP-Abrechnung and engagement EP for the SL. Moved unchanged out of the classic preparation view (29.11.2026);
// it now sits on the Chronik level of the Storyboard.
import { useState } from 'react';
import { ClipboardList, ChevronDown, ChevronUp } from 'lucide-react';
import type { Entry } from '@/domain/legacy';
import { XpSessionDesk } from './xp-session-desk';
import { api } from './api-client';
import type { campaignEngagementOverview } from '@/server/engagement-awards';
import styles from './xp-session-access.module.css';

export function XpAccess({ entries, engagementAvailable }: { entries: Entry[]; engagementAvailable?: boolean }) {
  const [xpOpen,setXpOpen]=useState(false);
  const [progress,setProgress]=useState<Awaited<ReturnType<typeof campaignEngagementOverview>> | null>(null);
  const [progressError,setProgressError]=useState('');
  return <section className={styles.entry} aria-label="Erfahrungspunkte nach Spielabenden">
    <button type="button" className={styles.toggle} aria-expanded={xpOpen} onClick={()=>setXpOpen(open=>!open)}>
      <ClipboardList size={20} aria-hidden="true"/>
      <span><strong>EP-Abrechnung</strong><small>Anwesenheit, Belohnungen und gespielte Abende</small></span>
      {xpOpen?<ChevronUp size={18} aria-hidden="true"/>:<ChevronDown size={18} aria-hidden="true"/>}
    </button>
    {xpOpen&&<XpSessionDesk entries={entries}/>}
    {xpOpen && engagementAvailable && <details className="panel" onToggle={event => {
      if (!event.currentTarget.open) return;
      setProgress(null); setProgressError('');
      void api<Awaited<ReturnType<typeof campaignEngagementOverview>>>('/api/engagement?view=sl')
        .then(setProgress).catch(error => setProgressError((error as Error).message));
    }}>
      <summary>Engagement-EP im aktuellen Intervall</summary>
      {progressError ? <p role="alert">{progressError}</p> : !progress ? <p role="status">Summen werden geladen …</p> :
        progress.progress.length === 0 ? <p>Für dieses Intervall liegt noch keine bestätigte Vorbereitung vor.</p> :
        <ul>{progress.progress.map((row,index)=><li key={index}>{row.recipient} · {Math.floor(row.verifiedSeconds / 60)} Min. bestätigt · {row.bookedStages.length} von 2 EP gebucht</li>)}</ul>}
    </details>}
  </section>;
}
