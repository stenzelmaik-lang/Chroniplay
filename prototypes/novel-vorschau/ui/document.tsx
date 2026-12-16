/* eslint-disable @next/next/no-img-element -- Vorschau lädt geprüfte lokale Bilder über die eigene Middleware, kein Next-Bildserver. */
"use client";
import { useEffect, useRef, useState } from 'react';
import { assetUrl, type View } from './api';
import css from './novel.module.css';

type Closeup = NonNullable<View['closeup']>;
type Doc = NonNullable<Closeup['doc']>;
type Phase = 'sealed' | 'breaking' | 'open' | 'reading';

/**
 * Schriftstück als echtes Papier: ein versiegelter Umschlag wird geöffnet, das Blatt kommt heraus und liegt lesbar vor einem.
 * Mehrseitige Schriftstücke werden umgeblättert, sehr lange Seiten lassen sich scrollen. Der Lesetext (lines) ist jederzeit abrufbar,
 * damit das Bild nicht allein für den Zugang steht. Steuerung: Leertaste/Enter weiter, Pfeile blättern, L Lesetext.
 */
export function DocumentView({ closeup, doc, saveId, reduced, busy, onDone }: { closeup: Closeup; doc: Doc; saveId: string; reduced: boolean; busy: boolean; onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>(doc.envelope ? 'sealed' : 'reading');
  const [page, setPage] = useState(0), [dir, setDir] = useState(1);
  const [text, setText] = useState(false);
  const [tall, setTall] = useState<boolean[]>([]);
  const primary = useRef<HTMLButtonElement>(null), sheet = useRef<HTMLDivElement>(null);
  const last = page >= doc.pages.length - 1;

  useEffect(() => { primary.current?.focus({ preventScroll: true }); }, [phase, page]);
  const tallNow = !!tall[page];
  useEffect(() => { sheet.current?.scrollTo({ top: 0 }); }, [page, tallNow]);
  // Seitenformat vorab lesen: lange Seiten (Memoranden) werden gescrollt statt verkleinert.
  useEffect(() => { doc.pages.forEach((id, i) => { const im = new Image(); im.onload = () => setTall(x => { const n = [...x]; n[i] = im.naturalHeight / im.naturalWidth > 1.5; return n; }); im.src = assetUrl(id, saveId) ?? ""; }); }, [doc.pages, saveId]);
  // Siegel bricht, dann liegt der offene Umschlag kurz da, bevor das Blatt herauskommt.
  useEffect(() => {
    if (phase === 'breaking') { const t = setTimeout(() => setPhase('open'), reduced ? 0 : 650); return () => clearTimeout(t); }
    if (phase === 'open') { const t = setTimeout(() => setPhase('reading'), reduced ? 0 : 900); return () => clearTimeout(t); }
  }, [phase, reduced]);

  const turn = (d: number) => { const n = page + d; if (n < 0 || n >= doc.pages.length) return; setDir(d); setPage(n); };
  const advance = () => {
    if (busy) return;
    if (phase === 'sealed') return setPhase('breaking');
    if (phase === 'breaking' || phase === 'open') return setPhase('reading');
    if (!last) return turn(1);
    onDone();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (k === 'l' && phase === 'reading') { setText(x => !x); return; }
      if (phase === 'reading' && (e.key === 'ArrowRight' || e.key === 'PageDown')) { e.preventDefault(); turn(1); return; }
      if (phase === 'reading' && (e.key === 'ArrowLeft' || e.key === 'PageUp')) { e.preventDefault(); turn(-1); return; }
      if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement)?.tagName !== 'BUTTON') { e.preventDefault(); advance(); }
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  });

  const env = doc.envelope;
  const label = phase === 'sealed' ? 'Siegel brechen' : phase === 'reading' ? (last ? 'Einstecken' : 'Umblättern') : 'Herausnehmen';
  const deskStyle = doc.desk ? { backgroundImage: `url(${assetUrl(doc.desk, saveId)})` } : undefined;
  return <div className={css.desk} data-phase={phase} data-text={text || undefined} data-photo={doc.desk ? true : undefined} style={deskStyle} role="dialog" aria-label={closeup.title} onClick={e => e.stopPropagation()}>
    {env && phase !== 'reading' && <div className={css.envelope} data-phase={phase}>
      <button type="button" className={css.envelopeHit} onClick={advance} disabled={busy} aria-label={phase === 'sealed' ? 'Siegel brechen' : 'Blatt herausnehmen'}>
        <img className={css.envSealed} src={assetUrl(env.sealed, saveId)} alt="" draggable={false} />
        <img className={css.envOpen} src={assetUrl(env.open, saveId)} alt="" draggable={false} />
        {doc.pages[0] && phase === 'open' && <span className={css.envPocket}><img src={assetUrl(doc.pages[0], saveId)} alt="" draggable={false} /></span>}
        {env.shard && phase !== 'sealed' && <img className={css.shard} src={assetUrl(env.shard, saveId)} alt="" draggable={false} />}
      </button>
    </div>}

    {phase === 'reading' && doc.pages[page] && <div ref={sheet} className={css.sheetWrap} data-tall={tall[page] || undefined} data-entering={env && page === 0 ? 'envelope' : undefined}>
      <div key={page} className={css.sheet} data-dir={dir > 0 ? 'next' : 'prev'}>
        <img src={assetUrl(doc.pages[page], saveId)} draggable={false} alt={`${closeup.title}${doc.pages.length > 1 ? `, Seite ${page + 1} von ${doc.pages.length}` : ''}`} />
        {doc.paper && !tallNow && <span className={css.paperTex} aria-hidden="true"
          style={{ backgroundImage: `url(${assetUrl(doc.paper, saveId)})`, maskImage: `url(${assetUrl(doc.pages[page], saveId)})`, WebkitMaskImage: `url(${assetUrl(doc.pages[page], saveId)})` }} />}
      </div>
    </div>}

    {text && phase === 'reading' && <aside className={css.readText} aria-label="Lesetext"><strong>{closeup.title}</strong>{closeup.lines.map((l, i) => <p key={i}>{l || ' '}</p>)}</aside>}

    <div className={css.deskBar}>
      <p className={css.deskTitle}>{closeup.title}{phase === 'reading' && doc.pages.length > 1 && <span> · Seite {page + 1}/{doc.pages.length}</span>}</p>
      {phase === 'reading' && doc.pages.length > 1 && <button type="button" onClick={() => turn(-1)} disabled={page === 0} aria-label="Vorige Seite">‹ Zurück <kbd>←</kbd></button>}
      {phase === 'reading' && <button type="button" onClick={() => setText(x => !x)} aria-pressed={text}>Lesetext <kbd>L</kbd></button>}
      <button ref={primary} type="button" className={css.cta} data-strong={phase === 'sealed' || undefined} onClick={advance} disabled={busy}>{label} <kbd>Leertaste</kbd></button>
    </div>
  </div>;
}
