"use client";
/* eslint-disable @next/next/no-img-element -- Freigestellte Figuren mit gezeichneter Silhouette als Ersatz. */
import { useState } from 'react';
import css from './stage.module.css';

/** Welche Silhouette passt zu einer Gegner-ID aus dem Katalog (animal_…, swarm_…, spirit_…). */
export function figureShape(id: string): 'human' | 'animal' | 'swarm' | 'spirit' {
  return id.startsWith('animal_') ? 'animal' : id.startsWith('swarm_') ? 'swarm' : id.startsWith('spirit_') ? 'spirit' : 'human';
}

const HUMAN = 'M100 14c25 0 42 19 42 45 0 17-8 31-19 39 30 8 54 26 64 56 7 22 9 62 9 106H4c0-44 2-84 9-106 10-30 34-48 64-56-11-8-19-22-19-39 0-26 17-45 42-45z';
const DOG = 'M14 196c4-30 14-54 34-66 18-10 54-12 84-14 10-18 18-36 30-46l6-22 10 20c16 4 26 16 30 30l-20 8c-4 16-12 28-26 34l6 56h-16l-10-46c-20 4-48 4-68 0l-10 46H52l2-40c-12 10-24 22-38 40z';
const SPIRIT = 'M100 10c46 0 66 42 66 96 0 46 12 86 28 150-22-14-34-2-48-14-14 12-30 2-46-10-16 12-32 22-46 10-14 12-26 0-48 14 16-64 28-104 28-150 0-54 20-96 66-96z';

/** Gezeichnete Silhouette je Figurart; Augen glimmen bei Gegnern. */
export function Silhouette({ shape, foe = false, className }: { shape: ReturnType<typeof figureShape>; foe?: boolean; className?: string }) {
  if (shape === 'swarm') return <svg className={className} viewBox="0 0 200 260" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => {
    const x = 20 + (i * 53) % 160, y = 150 + (i * 37) % 100, s = .6 + (i % 4) * .15;
    return <g key={i} transform={`translate(${x} ${y}) scale(${s}) rotate(${(i * 47) % 360})`}><ellipse rx="16" ry="9" /><path d="M14 0 q16 4 24 -6" stroke="currentColor" strokeWidth="2" fill="none" />{foe && <circle cx="-10" cy="-3" r="1.6" className={css.eye} />}</g>;
  })}</svg>;
  const d = shape === 'animal' ? DOG : shape === 'spirit' ? SPIRIT : HUMAN;
  const eyes = shape === 'animal' ? [[168, 86]] : shape === 'spirit' ? [[80, 80], [120, 80]] : [[86, 56], [114, 56]];
  return <svg className={className} viewBox="0 0 200 260" aria-hidden="true"><path d={d} />{foe && eyes.map(([x, y]) => <circle key={x} cx={x} cy={y} r={shape === 'spirit' ? 6 : 3} className={css.eye} />)}</svg>;
}

/** Figur: gemaltes, freigestelltes Bild, solange keins da ist die Silhouette. */
export function Figure({ src, shape, foe = false, className }: { src: string; shape: ReturnType<typeof figureShape>; foe?: boolean; className?: string }) {
  const [state, setState] = useState<'loading' | 'ok' | 'none'>('loading');
  return <div className={`${css.figure} ${className ?? ''}`} data-shape={shape} data-foe={foe || undefined} data-art={state}>
    {state !== 'ok' && <Silhouette shape={shape} foe={foe} className={css.silhouette} />}
    {state !== 'none' && <img className={css.figureImg} src={src} alt="" decoding="async" onLoad={() => setState('ok')} onError={() => setState('none')} />}
  </div>;
}
