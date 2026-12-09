/* eslint-disable @next/next/no-img-element -- Vorschau lädt geprüfte lokale Bilder über die eigene Middleware, kein Next-Bildserver. */
"use client";
import { assetUrl, type View } from './api';
import css from './novel.module.css';

type P = NonNullable<View['stage']['poster']>;

/** Fahndungsblatt als Objekt auf der Bühne: groß nach dem Umdrehen, danach angeheftet und per Klick wieder groß. Text ist echter Text, kein Bild. */
export function Poster({ poster, saveId, big, onToggle }: { poster: P; saveId: string; big: boolean; onToggle: () => void }) {
  return <button type="button" className={css.poster} data-big={big || undefined} onClick={onToggle} aria-label={big ? 'Fahndungsblatt ablegen' : 'Fahndungsblatt ansehen'} aria-expanded={big}>
    <PosterSheet poster={poster} saveId={saveId} />
  </button>;
}

export function PosterSheet({ poster, saveId }: { poster: P; saveId: string }) {
  return <article className={css.posterSheet}>
    <header>
      {poster.kicker && <small>{poster.kicker}</small>}
      <h3>{poster.title}</h3>
      {poster.ref && <span className={css.posterRef}>{poster.ref}</span>}
    </header>
    <div className={css.posterPhoto}>
      <img src={assetUrl(poster.photo ?? poster.asset, saveId)} alt={`Fahndungsfoto ${poster.name}`} data-fallback={poster.photo ? undefined : true}
        onError={e => { const img = e.currentTarget; if (poster.photo && !img.dataset.fallback) { img.dataset.fallback = '1'; img.src = assetUrl(poster.asset, saveId)!; } }} />
      {poster.stamp && <span className={css.posterStamp}>{poster.stamp}</span>}
    </div>
    <strong className={css.posterName}>{poster.name}</strong>
    <dl>{poster.fields.filter(([k]) => k !== 'Name').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {poster.note && <p className={css.posterNote}>{poster.note}</p>}
    {poster.sign && <p className={css.posterSign}>{poster.sign}</p>}
  </article>;
}
