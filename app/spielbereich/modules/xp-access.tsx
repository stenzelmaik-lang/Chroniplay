"use client";
// EP-Abrechnung and engagement EP for the SL: its own Command-Center module (bereich=ep) since 29.11.2026.
import { useState } from 'react';
import type { Entry } from '@/domain/legacy';
import { XpSessionDesk } from './xp-session-desk';
import { api } from './api-client';
import type { campaignEngagementOverview } from '@/server/engagement-awards';
import styles from './xp-session-access.module.css';

/** Command-Center module "EP-Abrechnung" (since 29.11.2026). Same desk as before, opened directly; to be worked out later. */
export function XpModule({ entries, engagementAvailable }: { entries: Entry[]; engagementAvailable?: boolean }) {
  const [progress,setProgress]=useState<Awaited<ReturnType<typeof campaignEngagementOverview>> | null>(null);
  const [progressError,setProgressError]=useState('');
  return <section className={styles.entry} aria-label="EP-Abrechnung">
    <XpSessionDesk entries={entries}/>
    {engagementAvailable && <details className="panel" onToggle={event => {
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
