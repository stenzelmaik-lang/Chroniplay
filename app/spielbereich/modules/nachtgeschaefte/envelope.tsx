"use client";
import type { CSSProperties } from 'react';
import { Briefcase, Car, Coins, Crosshair, HandFist, KeyRound, Lamp, Skull, Spade, Sword, VenetianMask, type LucideIcon } from 'lucide-react';
import type { QuestLook, Seal } from '@/domain/quests/presentation';
import type { BoardQuest } from './types';
import { STATUS, euros } from './types';
import css from './envelope.module.css';

export const SEAL_ICON: Record<Seal, LucideIcon> = { key: KeyRound, dagger: Sword, fist: HandFist, fang: Crosshair, cards: Spade, coin: Coins, case: Briefcase, mask: VenetianMask, skull: Skull, car: Car, lantern: Lamp };

/** Wachssiegel mit geprägtem Zeichen. Beim Öffnen bricht es in zwei Hälften. */
export function WaxSeal({ look, broken = false, size = 64 }: { look: QuestLook; broken?: boolean; size?: number }) {
  const Icon = SEAL_ICON[look.seal];
  const blob = 'M50 4c8 0 10 6 17 8s14-1 18 5-1 12 2 18 9 9 7 17-9 9-10 16 3 13-3 18-13 1-19 5-8 9-16 9-10-6-17-8-14 1-18-5 1-12-2-18-9-9-7-17 9-9 10-16-3-13 3-18 13-1 19-5 8-9 16-9z';
  return <span className={css.seal} data-broken={broken || undefined} style={{ '--wax': look.wax, width: size, height: size } as CSSProperties} aria-hidden="true">
    {[0, 1].map(half => <svg key={half} className={css.sealHalf} data-half={half} viewBox="0 0 100 100">
      <defs><radialGradient id={`wax-${look.seed}-${half}`} cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset=".35" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".45" /></radialGradient>
        <clipPath id={`cut-${look.seed}-${half}`}><path d={half ? 'M52 0 L46 30 L56 48 L44 70 L54 100 H100 V0 Z' : 'M0 0 H52 L46 30 L56 48 L44 70 L54 100 H0 Z'} /></clipPath></defs>
      <g clipPath={`url(#cut-${look.seed}-${half})`}><path d={blob} fill="var(--wax)" /><path d={blob} fill={`url(#wax-${look.seed}-${half})`} />
        <circle cx="50" cy="50" r="30" fill="none" stroke="#000" strokeOpacity=".35" strokeWidth="3" /><circle cx="50" cy="50" r="30" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="1.5" transform="translate(-1 -1)" /></g>
    </svg>)}
    <Icon className={css.sealIcon} strokeWidth={2.2} />
  </span>;
}

/** Poststempel mit Ortsname im Kreis. */
function Postmark({ place, seed }: { place: string; seed: number }) {
  const town = (place.split(',').pop() ?? place).trim().toUpperCase().slice(0, 22);
  return <svg className={css.postmark} viewBox="0 0 120 120" style={{ rotate: `${(seed % 40) - 20}deg` }} aria-hidden="true">
    <defs><path id={`pm-${seed}`} d="M60,60 m-42,0 a42,42 0 1,1 84,0 a42,42 0 1,1 -84,0" /></defs>
    <circle cx="60" cy="60" r="52" /><circle cx="60" cy="60" r="30" />
    <text><textPath href={`#pm-${seed}`} startOffset="2%">{town} · NACHTS · {town} ·</textPath></text>
    <text x="60" y="66" textAnchor="middle" className={css.pmDate}>{String(seed % 28 + 1).padStart(2, '0')}.12.</text>
  </svg>;
}

/** Ein Umschlag auf dem Schreibtisch: Rückseite mit Klappe, Siegel, Adressfeld, Stempel. */
export function Envelope({ quest, forName, index, onOpen }: { quest: BoardQuest; forName: string; index: number; onOpen: () => void }) {
  const done = !!quest.run && quest.run.status !== 'active', running = quest.run?.status === 'active', look = quest.look;
  const tilt = ((look.seed % 9) - 4) * .7;
  return <li className={css.slot} style={{ '--tilt': `${tilt}deg`, '--delay': `${index * 140}ms` } as CSSProperties}>
    <button type="button" className={css.envelope} data-paper={look.paper} data-done={done || undefined} data-running={running || undefined} data-nav onClick={onOpen}
      aria-label={`${done ? 'Geöffneter' : 'Versiegelter'} Umschlag: ${quest.title}, ${quest.kind}, ${quest.place}${done ? ', ' + STATUS[quest.run!.status] : ''}`}>
      <span className={css.paper} />
      <svg className={css.seams} viewBox="0 0 160 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 100 L68 44 M160 100 L92 44" /></svg>
      <span className={css.flap} data-open={done || undefined}><span className={css.flapInner} /></span>
      <span className={css.address}>
        <span className={css.to}>für {forName}</span>
        <strong className={css.title}>{quest.title}</strong>
        <span className={css.place}>{quest.place}</span>
      </span>
      <Postmark place={quest.place} seed={look.seed} />
      <span className={css.kindStamp}>{quest.kind}</span>
      {!done && <span className={css.sealSpot}><WaxSeal look={look} size={58} /></span>}
      {done && <span className={css.result} data-status={quest.run!.status}>{STATUS[quest.run!.status]}{quest.run!.euroMinor > 0 && <small>{euros(quest.run!.euroMinor)}</small>}</span>}
      {running && <span className={css.ribbon}>Läuft noch</span>}
    </button>
  </li>;
}
