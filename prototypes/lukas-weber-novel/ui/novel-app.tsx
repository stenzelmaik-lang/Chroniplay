/* eslint-disable @next/next/no-img-element -- Vorschau lädt geprüfte lokale Bilder über die eigene Middleware, kein Next-Bildserver. */
"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import type { NovelAction } from '@/domain/novel/engine';
import { DiceBowl, type Verdict } from '@/app/spielbereich/modules/nachtgeschaefte/dice-bowl';
import { api, assetUrl, type HeroCard, type Overview, type View } from './api';
import { Stage } from './stage';
import { Journal, SheetPanel } from './panels';
import css from './novel.module.css';

const SAVE_KEY = 'cp.novel.letzter-spielstand';
type Panel = 'notizbuch' | 'bogen' | 'spielstaende' | null;

export function NovelApp() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [panel, setPanel] = useState<Panel>(null);
  const [cards, setCards] = useState<string[]>([]), [rolling, setRolling] = useState<View['lastRoll']>(null), [savedAt, setSavedAt] = useState(0);
  const [lastSpot, setLastSpot] = useState<string | null>(null);
  const reduced = typeof location !== 'undefined' && new URLSearchParams(location.search).get('bewegung') === 'reduziert';
  const primary = useRef<HTMLButtonElement>(null);

  const refresh = useCallback(() => api.overview().then(setOverview).catch(e => setError(e.message)), []);
  useEffect(() => { void refresh(); const last = localStorage.getItem(SAVE_KEY); if (last) api.load(last).then(setView).catch(() => localStorage.removeItem(SAVE_KEY)); }, [refresh]);
  useEffect(() => { if (view) localStorage.setItem(SAVE_KEY, view.saveId); }, [view?.saveId]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = useCallback(async (action: Omit<NovelAction, 'at'> & Record<string, unknown>) => {
    if (!view || busy) return;
    setBusy(true); setError('');
    try {
      const next = await api.act(view.saveId, { ...action, at: view.at } as NovelAction);
      if (next.lastRoll && !next.stale) setRolling(next.lastRoll);
      if (action.type === 'spot') setLastSpot(String(action.spot)); else if (action.type !== 'roll') setLastSpot(null);
      setCards([]); setView(next); if (!next.stale) setSavedAt(Date.now());
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }, [view, busy]);

  // Tastatur: Leertaste/Enter weiter, 1–9 wählen, N Notizbuch, B Bogen, S Spielstände, Esc schließen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!view || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === 'Escape') { setPanel(null); return; }
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (k === 'n') { setPanel(p => p === 'notizbuch' ? null : 'notizbuch'); return; }
      if (k === 'b' && view.sheet) { setPanel(p => p === 'bogen' ? null : 'bogen'); return; }
      if (k === 's') { setPanel(p => p === 'spielstaende' ? null : 'spielstaende'); return; }
      if (panel || rolling) return;
      if ((e.key === ' ' || e.key === 'Enter') && tag !== 'BUTTON' && ['line', 'closeup', 'reveal', 'chapter'].includes(view.mode)) { e.preventDefault(); void send({ type: 'next' }); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= 9) {
        if (view.mode === 'choice' && view.options[n - 1]) void send({ type: 'choose', option: view.options[n - 1].id });
        if (view.mode === 'examine' && view.examine?.spots[n - 1]) void send({ type: 'spot', spot: view.examine.spots[n - 1].id });
      }
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [view, panel, rolling, send]);
  useEffect(() => { if (!rolling) primary.current?.focus({ preventScroll: true }); }, [view?.at, view?.mode, rolling]);

  const start = async () => { setBusy(true); try { const v = await api.create(); setView(v); setSavedAt(Date.now()); void refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const open = async (id: string) => { setPanel(null); try { setView(await api.load(id)); } catch (e) { setError((e as Error).message); } };

  if (!view) return <StartScreen overview={overview} error={error} onStart={start} onOpen={open} busy={busy} />;
  const v = view, save = v.saveId;
  const heroCards = v.options.filter(o => o.hero);

  return <div className={css.app} data-reduced={reduced || undefined}>
    <header className={css.top}>
      <span className={css.chapter}>{v.hero ? 'Kapitel 1 · Der Ruf des Richters' : 'Intro · Die Saat des Zweifels'}</span>
      <span className={css.sceneName}>{v.scene}</span>
      <nav className={css.tools} aria-label="Werkzeuge">
        <button onClick={() => setPanel(p => p === 'notizbuch' ? null : 'notizbuch')} aria-pressed={panel === 'notizbuch'}>Notizbuch <kbd>N</kbd>{v.journal.length > 0 && <b className={css.count}>{v.journal.length}</b>}</button>
        {v.sheet && <button onClick={() => setPanel(p => p === 'bogen' ? null : 'bogen')} aria-pressed={panel === 'bogen'}>Bogen <kbd>B</kbd></button>}
        <button onClick={() => { void refresh(); setPanel(p => p === 'spielstaende' ? null : 'spielstaende'); }} aria-pressed={panel === 'spielstaende'}>Spielstände <kbd>S</kbd></button>
        <span className={css.saved} aria-live="polite">{savedAt ? 'Gespeichert' : ''}</span>
      </nav>
    </header>

    <div className={css.layout}>
      <main className={css.play}>
        <div className={css.stageWrap}>
          <Stage view={v} saveId={save} lastSpot={lastSpot} onSpot={id => send({ type: 'spot', spot: id })} disabled={busy} />
          {rolling && <DiceBowl key={rolling.at + rolling.checkId} id={`${save}:${rolling.at}:${rolling.checkId}`} dice={rolling.dice} successes={rolling.successes}
            verdict={(rolling.outcome === 'failure' ? 'fail' : rolling.outcome) as Verdict} label={rolling.label} docked={false}
            onSettled={() => setTimeout(() => setRolling(null), reduced ? 0 : 1100)} />}
        </div>

        <section className={css.dock} aria-label="Dialog">
          <PlayerCard view={v} save={save} />
          <div className={css.talk}>
            {v.lastRoll && !rolling && <RollLine roll={v.lastRoll} />}
            {v.mode === 'line' && <>
              {v.speaker ? <p className={css.speakerName} data-hero={v.speaker.isHero || undefined}>{v.speaker.name}</p> : null}
              <p className={v.narration ? css.narration : css.line} aria-live="polite">{v.line}</p>
              <button ref={primary} className={css.next} onClick={() => send({ type: 'next' })} disabled={busy}>Weiter <kbd>Leertaste</kbd></button>
            </>}
            {v.mode === 'chapter' && v.stage.chapter && <>
              <p className={css.narration}>{v.stage.chapter.label}: {v.stage.chapter.title}</p>
              <button ref={primary} className={css.next} onClick={() => send({ type: 'next' })} disabled={busy}>Beginnen <kbd>Leertaste</kbd></button>
            </>}
            {v.mode === 'closeup' && v.closeup && <>
              <p className={css.narration}>Betrachten: {v.closeup.title}. Das Schreiben kommt ins Notizbuch.</p>
              <button ref={primary} className={css.next} onClick={() => send({ type: 'next' })} disabled={busy}>Einstecken <kbd>Leertaste</kbd></button>
            </>}
            {v.mode === 'reveal' && <>
              <p className={css.narration}>Elara dreht das Foto um.</p>
              <button ref={primary} className={css.next} onClick={() => send({ type: 'next' })} disabled={busy}>Weiter <kbd>Leertaste</kbd></button>
            </>}
            {v.mode === 'choice' && heroCards.length > 0 && <HeroPick options={v.options} heroes={overview?.heroes ?? []} onPick={id => send({ type: 'choose', option: id })} disabled={busy} firstRef={primary} />}
            {v.mode === 'choice' && heroCards.length === 0 && <>
              {v.prompt && <p className={css.prompt}>{v.prompt}</p>}
              <ol className={css.options}>{v.options.map((o, i) => <li key={o.id}>
                <button ref={i === 0 ? primary : undefined} onClick={() => send({ type: 'choose', option: o.id })} disabled={busy}>
                  <kbd>{i + 1}</kbd><span className={css.optLabel}>{o.label}</span>
                  <span className={css.intent} data-intent={o.intent}>{o.intentLabel}</span>
                  {o.hint && <small className={css.hint}>{o.hint}</small>}
                </button></li>)}</ol>
            </>}
            {v.mode === 'examine' && v.examine && <Examine view={v} cards={cards} setCards={setCards} send={send} busy={busy} firstRef={primary} />}
            {v.mode === 'check' && v.check && <CheckPanel check={v.check} cards={cards} setCards={setCards} onRoll={() => send({ type: 'roll', check: v.check!.id, cards })} busy={busy} firstRef={primary} />}
            {v.mode === 'end' && v.end && <div className={css.end}>
              <h2>{v.end.title}</h2><p>{v.end.text}</p>
              <p className={css.xp}>Novel-EP in diesem Spielstand: <b>{v.xp}</b>{v.ledger.map((l, i) => <small key={i}>{l.label}{l.xp ? ` (+${l.xp})` : ''}</small>)}</p>
              <button ref={primary} className={css.next} onClick={() => setPanel('notizbuch')}>Notizbuch ansehen</button>
            </div>}
            {error && <p className={css.error} role="alert">{error}</p>}
          </div>
          <SpeakerPlate view={v} save={save} />
        </section>
      </main>

      <aside className={css.side} data-open={panel ? panel : undefined} aria-label="Notizbuch und Bogen">
        {panel && <button className={css.closeSide} onClick={() => setPanel(null)} aria-label="Schließen">✕ <kbd>Esc</kbd></button>}
        {(panel === 'notizbuch' || panel === null) && <Journal view={v} />}
        {panel === 'bogen' && <SheetPanel view={v} />}
        {panel === 'spielstaende' && <Saves overview={overview} current={save} onOpen={open} onNew={start} />}
      </aside>
    </div>
  </div>;
}

function PlayerCard({ view, save }: { view: View; save: string }) {
  const speaking = view.speaker?.isHero;
  if (!view.hero) return <div className={css.player} data-viewer><div className={css.viewerEye} aria-hidden="true">◉</div><strong>Zuschauer</strong><small>Prolog-Wissen gehört nur dir, nicht den Heldinnen.</small></div>;
  return <div className={css.player} data-speaking={speaking || undefined}>
    <img src={assetUrl(view.hero.portrait, save)} alt={`Porträt ${view.hero.name}`} />
    <strong>{view.hero.name}</strong><small>{view.hero.clan}{view.sheet ? ` · ${view.sheet.health}` : ''}</small>
  </div>;
}
function SpeakerPlate({ view, save }: { view: View; save: string }) {
  const s = view.speaker;
  if (!s || s.isHero) return <div className={css.speaker} aria-hidden="true" />;
  return <div className={css.speaker} data-on>
    {s.asset ? <img src={assetUrl(s.asset, save)} alt="" data-portrait={s.asset.includes('portraet') || undefined} /> : <span className={css.voice} aria-hidden="true">≋</span>}
    <strong>{s.name}</strong>
  </div>;
}
function RollLine({ roll }: { roll: NonNullable<View['lastRoll']> }) {
  return <p className={css.roll} data-outcome={roll.outcome}>
    <span>{roll.label} · {roll.poolLabel}{roll.bonusDice ? ` + ${roll.bonusDice} (Karte)` : ''}</span>
    <span className={css.faces}>{roll.dice.map((d, i) => <i key={i} data-one={d === 1 || undefined}>{d}</i>)}</span>
    <b>{roll.successes} {roll.successes === 1 ? 'Erfolg' : 'Erfolge'} · {roll.outcome === 'success' ? 'Geschafft' : roll.outcome === 'botch' ? 'Patzer' : 'Daneben'}</b>
  </p>;
}

type Ref = React.RefObject<HTMLButtonElement | null>;
function HeroPick({ options, heroes, onPick, disabled, firstRef }: { options: View['options']; heroes: HeroCard[]; onPick: (id: string) => void; disabled: boolean; firstRef: Ref }) {
  return <div className={css.heroPick}>
    <p className={css.prompt}>Drei Umschläge, drei Empfängerinnen. Mit wem beginnt die Geschichte?</p>
    <ol className={css.letters}>{options.map((o, i) => { const h = heroes.find(x => x.id === o.hero?.id) ?? o.hero!;
      return <li key={o.id}><button ref={i === 0 ? firstRef : undefined} onClick={() => onPick(o.id)} disabled={disabled} className={css.letter}>
        <span className={css.letterBg} style={{ backgroundImage: `url(${assetUrl(h.bg)})` }} aria-hidden="true" />
        <img src={assetUrl(h.portrait)} alt="" className={css.letterFace} />
        <span className={css.letterText}><kbd>{i + 1}</kbd><strong>{h.name}</strong><em>{h.clan} · {h.place}</em><small>{h.tagline}</small>
          <small className={css.letterSheet}>Stark in {h.top.map(([k]) => k).join(', ')} · {Object.entries(h.disciplines).map(([k, n]) => `${k} ${n}`).join(', ')}{h.tools.length ? ` · Dabei: ${h.tools.join(', ')}` : ''}</small></span>
      </button></li>; })}</ol>
    <p className={css.small}>Die beiden anderen kommen nach deinem eigenen Auftakt als Mitfiguren dazu. Startbögen sind Novel-Startwerte, unabhängig von deinen Spielerbögen.</p>
  </div>;
}

function CardToggle({ card, on, toggle }: { card: { id: string; title: string; trigger: string; effect: string; consumption: string; window: string }; on: boolean; toggle: () => void }) {
  return <label className={css.card} data-on={on || undefined}>
    <input type="checkbox" checked={on} onChange={toggle} />
    <span><strong>Karte: {card.title}</strong> <em>{card.effect}</em><small>Einsatzfenster: {card.window} · Auslöser: {card.trigger} · {card.consumption}</small></span>
  </label>;
}
function CheckPanel({ check, cards, setCards, onRoll, busy, firstRef }: { check: NonNullable<View['check']>; cards: string[]; setCards: (c: string[]) => void; onRoll: () => void; busy: boolean; firstRef: Ref }) {
  return <div className={css.check}>
    <p className={css.prompt}><span className={css.intent} data-intent="probe">Probe</span> {check.label}</p>
    <p className={css.pool}>{check.poolLabel} · {check.dice + (cards.length ? 1 : 0)} Würfel{check.untrained ? ' · ungeübt (schwerer)' : ''}</p>
    <p className={css.hint}>{check.risk}</p>
    {check.cards.map(c => <CardToggle key={c.id} card={c} on={cards.includes(c.id)} toggle={() => setCards(cards.includes(c.id) ? [] : [c.id])} />)}
    <button ref={firstRef} className={css.next} onClick={onRoll} disabled={busy}>Würfeln</button>
  </div>;
}
function Examine({ view, cards, setCards, send, busy, firstRef }: { view: View; cards: string[]; setCards: (c: string[]) => void; send: (a: Omit<NovelAction, 'at'> & Record<string, unknown>) => void; busy: boolean; firstRef: Ref }) {
  const ex = view.examine!;
  return <div className={css.examine}>
    <p className={css.prompt}>{ex.prompt}</p>
    <ol className={css.options}>{ex.spots.map((s, i) => <li key={s.id}>
      <button ref={i === 0 ? firstRef : undefined} onClick={() => send({ type: 'spot', spot: s.id })} disabled={busy || s.done} data-done={s.done || undefined}>
        <kbd>{i + 1}</kbd><span className={css.optLabel}>{s.label}{s.done ? ' ✓' : ''}</span>
        <span className={css.intent} data-intent={s.intent}>{s.intentLabel}</span><small className={css.hint}>{s.hint}</small>
      </button></li>)}</ol>
    {ex.checks.filter(c => !c.rolled).map(c => <div key={c.id} className={css.check}>
      <p className={css.prompt}><span className={css.intent} data-intent="probe">Probe</span> {c.label}</p>
      <p className={css.pool}>{c.poolLabel} · {c.dice + (cards.length ? 1 : 0)} Würfel{c.untrained ? ' · ungeübt (schwerer)' : ''}</p>
      <p className={css.hint}>{c.risk}</p>
      {c.cards.map(card => <CardToggle key={card.id} card={card} on={cards.includes(card.id)} toggle={() => setCards(cards.includes(card.id) ? [] : [card.id])} />)}
      <button className={css.secondary} onClick={() => send({ type: 'roll', check: c.id, cards })} disabled={busy}>Würfeln</button>
    </div>)}
    <button className={css.next} onClick={() => send({ type: 'leave' })} disabled={busy || !ex.canLeave} title={ex.canLeave ? '' : 'Erst eine Spur sichern'}>{ex.leaveLabel}</button>
  </div>;
}

function Saves({ overview, current, onOpen, onNew }: { overview: Overview | null; current: string; onOpen: (id: string) => void; onNew: () => void }) {
  return <div className={css.panel}>
    <h2>Spielstände</h2>
    <p className={css.small}>Jeder Schritt wird sofort gespeichert. Spielstände dieser Novel sind von Hauptkampagne, Tisch und Nachtgeschäften getrennt.</p>
    <ul className={css.saves}>{overview?.saves.map(s => <li key={s.saveId} data-current={s.saveId === current || undefined}>
      <button onClick={() => onOpen(s.saveId)}><strong>{s.hero}</strong><span>{s.scene}{s.status === 'done' ? ' · abgeschlossen' : ''}</span><small>{new Date(s.updatedAt).toLocaleString('de-DE')} · {s.xp} Novel-EP</small></button>
    </li>)}</ul>
    <button className={css.secondary} onClick={onNew}>Neues Spiel</button>
  </div>;
}

function StartScreen({ overview, error, onStart, onOpen, busy }: { overview: Overview | null; error: string; onStart: () => void; onOpen: (id: string) => void; busy: boolean }) {
  return <div className={css.start}>
    <p className={css.kicker}>ChroniPlay · Visual Novel · lokale Vorschau</p>
    <h1>{overview?.title ?? '…'}</h1>
    <p>Intro „Die Saat des Zweifels“ und Kapitel 1 „Der Ruf des Richters“.</p>
    {overview && overview.assets.ok < overview.assets.total && <p className={css.error}>Bilder: {overview.assets.ok} von {overview.assets.total} geprüft. {overview.assets.problems.join(' · ')}</p>}
    {overview && !overview.assets.dir && <p className={css.error}>Übergabeordner nicht gefunden. Pfad mit LUKAS_NOVEL_ASSETS setzen.</p>}
    {overview && overview.assets.ok === overview.assets.total && overview.assets.total > 0 && <p className={css.small}>Alle {overview.assets.total} Bilder gegen das Manifest geprüft.</p>}
    <button className={css.next} onClick={onStart} disabled={busy} autoFocus>Neues Spiel</button>
    {!!overview?.saves.length && <><h2>Weiterspielen</h2><ul className={css.saves}>{overview.saves.slice(0, 6).map(s => <li key={s.saveId}><button onClick={() => onOpen(s.saveId)}><strong>{s.hero}</strong><span>{s.scene}</span><small>{new Date(s.updatedAt).toLocaleString('de-DE')}</small></button></li>)}</ul></>}
    {error && <p className={css.error} role="alert">{error}</p>}
  </div>;
}
