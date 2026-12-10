/* eslint-disable @next/next/no-img-element -- Vorschau lädt geprüfte lokale Bilder über die eigene Middleware, kein Next-Bildserver. */
"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import type { NovelAction } from '@/domain/novel/engine';
import { DiceBowl, type Verdict } from '@/app/spielbereich/modules/nachtgeschaefte/dice-bowl';
import { api, assetUrl, type HeroCard, type Overview, type View } from './api';
import { Stage } from './stage';
import { DocumentView } from './document';
import { BoardView } from './board';
import { PosterSheet } from './poster';
import { Inventory, Journal, SheetPanel } from './panels';
import css from './novel.module.css';

const SAVE_KEY = 'cp.novel.letzter-spielstand';
const MOTION_KEY = 'cp.novel.bewegung';
const TIMER_KEY = 'cp.novel.zeitlimit';
type Tab = 'notizbuch' | 'inventar' | 'bogen' | 'fahndung' | 'spielstaende';
type Fx = { kind: 'reveal' | 'reward' | 'inspect' | 'note' | 'remember' | 'focus'; label: string; detail: string; n: number };
type Send = (a: Omit<NovelAction, 'at'> & Record<string, unknown>) => void;
const ADVANCE = ['line', 'closeup', 'chapter'];

function useSetting(key: string, on: string, initial: boolean) {
  // Reine Client-Vorschau (kein SSR): Einstellung direkt beim ersten Rendern lesen.
  const [v, setV] = useState(() => { if (typeof window === 'undefined') return initial; const s = localStorage.getItem(key); return s === null ? initial : s === on; });
  const toggle = () => setV(x => { localStorage.setItem(key, !x ? on : 'aus'); return !x; });
  return [v, toggle] as const;
}

export function NovelApp() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [tab, setTab] = useState<Tab | null>(null), [paused, setPaused] = useState(false);
  const [cards, setCards] = useState<string[]>([]), [rolling, setRolling] = useState<View['lastRoll']>(null);
  const [lastSpot, setLastSpot] = useState<string | null>(null), [fx, setFx] = useState<Fx | null>(null), [posterBig, setPosterBig] = useState(false);
  const [reducedPref, toggleMotion] = useSetting(MOTION_KEY, 'reduziert', typeof window !== 'undefined' && new URLSearchParams(location.search).get('bewegung') === 'reduziert');
  const reduced = reducedPref || (typeof window !== 'undefined' && new URLSearchParams(location.search).get('bewegung') === 'reduziert');
  const [timerOn, toggleTimer] = useSetting(TIMER_KEY, 'an', true);
  const [idle, setIdle] = useState(false);
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!fx) return; const t = setTimeout(() => setFx(null), fx.kind === 'remember' ? 3600 : 2600); return () => clearTimeout(t); }, [fx]);
  // Bedienleiste blendet sich aus, wenn niemand die Maus bewegt (wie im Spiel); Tastatur und Fokus holen sie zurück.
  useEffect(() => { let t = setTimeout(() => setIdle(true), 3500); const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 3500); };
    addEventListener('pointermove', wake); addEventListener('keydown', wake); return () => { clearTimeout(t); removeEventListener('pointermove', wake); removeEventListener('keydown', wake); }; }, []);

  const refresh = useCallback(() => api.overview().then(setOverview).catch(e => setError(e.message)), []);
  useEffect(() => { void refresh();
    // Direkteinstieg für Prüfläufe: ?spielstand=<id> lädt diesen Spielstand.
    const id = new URLSearchParams(location.search).get('spielstand'); if (id) api.load(id).then(setView).catch(e => setError(e.message)); }, [refresh]);
  useEffect(() => { if (view) localStorage.setItem(SAVE_KEY, view.saveId); }, [view?.saveId]); // eslint-disable-line react-hooks/exhaustive-deps

  const send: Send = useCallback(async action => {
    if (!view || busy) return;
    setBusy(true); setError('');
    try {
      const next = await api.act(view.saveId, { ...action, at: view.at } as NovelAction);
      if (next.lastRoll && !next.stale) setRolling(next.lastRoll);
      if (action.type === 'spot') setLastSpot(String(action.spot)); else if (action.type !== 'roll' && action.type !== 'focus') setLastSpot(null);
      if (!next.stale) { const e = effectOf(view, next, action); if (e) setFx(e); }
      if (next.stage.poster && !view.stage.poster) setPosterBig(true);
      if (next.mode === 'choice' && view.mode !== 'choice') setPosterBig(false);
      setCards([]); setView(next);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }, [view, busy]);

  const openTab = (t: Tab) => { setPaused(false); if (t === 'spielstaende') void refresh(); setTab(cur => cur === t ? null : t); };
  // Tastatur: Leertaste/Enter weiter, 1–9 wählen, N Notizbuch, I Inventar, B Bogen, F Fahndung, S Spielstände, P oder Esc Pause.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!view || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === 'Escape') { if (tab) setTab(null); else setPaused(p => !p); return; }
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (k === 'p') { setTab(null); setPaused(p => !p); return; }
      if (paused) return;
      if (k === 'n') return openTab('notizbuch');
      if (k === 'i') return openTab('inventar');
      if (k === 'b' && view.sheet) return openTab('bogen');
      if (k === 'f' && view.stage.poster) { if (tab) openTab('fahndung'); else setPosterBig(b => !b); return; }
      if (k === 's') return openTab('spielstaende');
      if (tab || rolling) return;
      if (view.mode === 'closeup' && view.closeup?.doc) return; // Schriftstück steuert sich selbst
      if ((e.key === ' ' || e.key === 'Enter') && tag !== 'BUTTON' && (ADVANCE.includes(view.mode) || view.mode === 'reveal')) { e.preventDefault(); void send({ type: 'next' }); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= 9) {
        if (view.mode === 'choice' && view.options[n - 1]) void send({ type: 'choose', option: view.options[n - 1].id });
        if (view.mode === 'examine' && view.examine?.spots[n - 1]) void send({ type: 'spot', spot: view.examine.spots[n - 1].id });
      }
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [view, tab, rolling, send, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!rolling && !tab && !paused) primary.current?.focus({ preventScroll: true }); }, [view?.at, view?.mode, rolling, tab, paused]);

  const start = async () => { setBusy(true); try { setView(await api.create()); setTab(null); void refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const open = async (id: string) => { setTab(null); setPaused(false); try { setView(await api.load(id)); } catch (e) { setError((e as Error).message); } };
  const toTitle = () => { setPaused(false); setTab(null); setView(null); void refresh(); };

  if (!view) return <TitleScreen overview={overview} error={error} onStart={start} onOpen={open} busy={busy} reduced={reduced} timerOn={timerOn} onMotion={toggleMotion} onTimer={toggleTimer} />;
  const v = view, save = v.saveId;
  const isHeroPick = v.mode === 'choice' && v.options.some(o => o.hero);
  const letterbox = ['line', 'chapter', 'closeup', 'reveal'].includes(v.mode) && !isHeroPick;
  const blocked = busy || !!rolling || !!tab || paused;
  const doc = v.mode === 'closeup' && v.closeup?.doc ? v.closeup.doc : null;
  const board = v.stage.board && !doc && v.mode !== 'end' ? v.stage.board : null;
  const boardPick = !!board && v.mode === 'choice' && v.options.length > 0 && v.options.every(o => o.card);

  return <div className={css.app} data-reduced={reduced || undefined}>
    <div className={css.frame} data-mode={v.mode} data-letterbox={letterbox || undefined} data-idle={idle && !tab && !paused ? true : undefined}
      onClick={e => { if (blocked || doc || !ADVANCE.includes(v.mode) || (e.target as HTMLElement).closest('button,a,input,label')) return; void send({ type: 'next' }); }}>
      <Stage view={v} saveId={save} lastSpot={lastSpot} disabled={busy} posterBig={posterBig}
        onSpot={id => send({ type: 'spot', spot: id })} onChoose={id => send({ type: 'choose', option: id })} onReveal={() => send({ type: 'next' })} onPoster={() => setPosterBig(b => !b)} />
      {board && <BoardView board={board} view={v} saveId={save} busy={busy} onChoose={id => send({ type: 'choose', option: id })} />}
      <div className={css.bars} aria-hidden="true"><i /><i /></div>

      <header className={css.hud}>
        <p className={css.where}>{v.chapterLabel && <span>{v.chapterLabel}</span>}<b>{v.scene}</b></p>
        <nav className={css.hudTools} aria-label="Spielmenü">
          <button onClick={() => openTab('notizbuch')} aria-pressed={!!tab}>Akte <kbd>N</kbd>{v.journal.length > 0 && <b className={css.count}>{v.journal.length}</b>}</button>
          <button onClick={() => openTab('inventar')}>Tasche <kbd>I</kbd></button>
          {v.sheet && <button onClick={() => openTab('bogen')}>Bogen <kbd>B</kbd></button>}
          <button onClick={() => { setTab(null); setPaused(true); }} aria-haspopup="dialog">Menü <kbd>Esc</kbd></button>
        </nav>
      </header>
      {v.hero && <PlayerBadge view={v} save={save} />}

      {fx && <p key={fx.n} className={css.notice} data-kind={fx.kind}><i aria-hidden="true" /><b>{fx.label}</b>{fx.detail && <span>{fx.detail}</span>}</p>}
      <p className={css.srOnly} role="status" aria-live="polite">{fx ? `${fx.label}${fx.detail ? ': ' + fx.detail : ''}` : ''}</p>

      {v.mode === 'chapter' && v.stage.chapter && <div className={css.chapterCard}>
        {v.stage.chapter.image && <img src={assetUrl(v.stage.chapter.image, save)} alt="" />}
        <div><small>{v.stage.chapter.label}</small><h2>{v.stage.chapter.title}</h2>{v.stage.caption && <p>{v.stage.caption}</p>}</div>
      </div>}

      {rolling && <div className={css.diceLayer}><DiceBowl key={rolling.at + rolling.checkId} id={`${save}:${rolling.at}:${rolling.checkId}`} dice={rolling.dice} successes={rolling.successes}
        verdict={(rolling.outcome === 'failure' ? 'fail' : rolling.outcome) as Verdict} label={rolling.label} docked={false}
        onSettled={() => setTimeout(() => setRolling(null), reduced ? 0 : 1300)} /></div>}

      {isHeroPick && <HeroPick prompt={v.prompt} options={v.options} heroes={overview?.heroes ?? []} onPick={id => send({ type: 'choose', option: id })} disabled={busy} firstRef={primary} />}
      <section className={css.ui} aria-label="Handlung" data-boardpick={boardPick || undefined}>
        {v.lastRoll && !rolling && v.mode !== 'check' && <RollLine roll={v.lastRoll} />}
        {v.mode === 'line' && <Subtitle view={v} onNext={() => send({ type: 'next' })} busy={busy} firstRef={primary} />}
        {v.mode === 'chapter' && <button ref={primary} className={css.cta} onClick={() => send({ type: 'next' })} disabled={busy}>Beginnen <kbd>Leertaste</kbd></button>}
        {v.mode === 'closeup' && v.closeup && !doc && <div className={css.subtitle}><p className={css.narration}>{v.closeup.title}. Kommt in deine Akte.</p>
          <button ref={primary} className={css.cta} onClick={() => send({ type: 'next' })} disabled={busy}>Einstecken <kbd>Leertaste</kbd></button></div>}
        {v.mode === 'reveal' && <div className={css.subtitle}>{v.reveal?.prompt && <p className={css.narration}>{v.reveal.prompt}</p>}
          <button ref={primary} className={css.cta} data-strong onClick={() => send({ type: 'next' })} disabled={busy}>{v.reveal?.hotspot?.label ?? 'Umdrehen'} <kbd>Leertaste</kbd></button></div>}
        {v.mode === 'choice' && !isHeroPick && <Choices view={v} send={send} busy={busy} firstRef={primary} timerOn={timerOn} halted={blocked} />}
        {v.mode === 'examine' && v.examine && <Examine view={v} cards={cards} setCards={setCards} send={send} busy={busy} firstRef={primary} />}
        {v.mode === 'check' && v.check && <CheckCard check={v.check} cards={cards} setCards={setCards} onRoll={() => send({ type: 'roll', check: v.check!.id, cards })} busy={busy} firstRef={primary} onSheet={() => openTab('bogen')} />}
        {error && <p className={css.error} role="alert">{error}</p>}
      </section>

      {doc && v.closeup && !tab && !paused && <DocumentView key={v.at} closeup={v.closeup} doc={doc} saveId={save} reduced={reduced} busy={busy} onDone={() => send({ type: 'next' })} />}

      {v.mode === 'end' && v.end && <EndCard view={v} onAkte={() => openTab('notizbuch')} onTitle={toTitle} firstRef={primary} />}
    </div>

    {tab && <Dossier view={v} tab={tab} setTab={t => openTab(t)} onClose={() => setTab(null)} busy={busy} overview={overview} onOpen={open} onNew={start}
      onFocus={id => send({ type: 'focus', focus: id })} />}
    {paused && <PauseMenu reduced={reduced} timerOn={timerOn} onMotion={toggleMotion} onTimer={toggleTimer} onClose={() => setPaused(false)} onTab={openTab} onTitle={toTitle} />}
  </div>;
}

/** Kurze Einblendung oben links. Ohne Animation bleibt derselbe Text sichtbar und wird vorgelesen. */
let fxN = 0;
function effectOf(prev: View, next: View, action: { type: string; option?: unknown }): Fx | null {
  fxN++;
  if (next.revealed.length > prev.revealed.length) return { kind: 'reveal', label: 'Enthüllt', detail: next.stage.poster?.name ?? '', n: fxN };
  if (next.xp > prev.xp) return { kind: 'reward', label: 'Belohnung', detail: `+${next.xp - prev.xp} Novel-EP`, n: fxN };
  if (action.type === 'choose') { const o = prev.options.find(x => x.id === action.option); if (o?.remember) return { kind: 'remember', label: o.remember, detail: '', n: fxN }; }
  const added = next.journal.filter(j => !prev.journal.some(p => p.id === j.id));
  if (added.length) return { kind: 'note', label: 'Akte ergänzt', detail: added.map(a => a.title).join(' · '), n: fxN };
  if (action.type === 'focus') return { kind: 'focus', label: 'Schwerpunkt', detail: next.sheet?.focus.options.find(f => f.id === next.sheet?.focus.chosen)?.label ?? '', n: fxN };
  return null;
}

type Ref = React.RefObject<HTMLButtonElement | null>;

function Subtitle({ view, onNext, busy, firstRef }: { view: View; onNext: () => void; busy: boolean; firstRef: Ref }) {
  // Sprecherin nicht im Bild (Gegenschuss fehlt): kleines Porträt am Namen, damit klar ist, wer redet.
  const offscreen = !!view.speaker && !view.stage.cut && !view.stage.cast.some(c => c.who === view.speaker!.id);
  return <div className={css.subtitle} key={view.at}>
    {view.speaker && <p className={css.speakerName} data-hero={view.speaker.isHero || undefined}>
      {offscreen && view.speaker.asset && <img className={css.offVoice} src={assetUrl(view.speaker.asset, view.saveId)} alt="" />}{view.speaker.name}</p>}
    <p className={view.narration ? css.narration : css.line} aria-live="polite">{view.line}</p>
    <button ref={firstRef} className={css.advance} onClick={onNext} disabled={busy} aria-label="Weiter (Leertaste)"><span>Weiter</span> <kbd>Leertaste</kbd></button>
  </div>;
}

/** Entscheidung: bis zu vier kurze Antworten. Mit Zeitlimit läuft ein Balken; ist er leer, gilt die Ruhe-Antwort des Skripts. */
function Choices({ view, send, busy, firstRef, timerOn, halted }: { view: View; send: Send; busy: boolean; firstRef: Ref; timerOn: boolean; halted: boolean }) {
  const [focus, setFocus] = useState<string | null>(null);
  const timer = timerOn ? view.timer : null;
  const [left, setLeft] = useState(() => timer?.seconds ?? 0);
  const sent = useRef(false);
  useEffect(() => {
    if (!timer || halted || busy) return;
    const t = setInterval(() => setLeft(l => Math.max(0, l - 0.1)), 100);
    return () => clearInterval(t);
  }, [timer, halted, busy]);
  useEffect(() => { if (timer && left <= 0 && !sent.current && !busy) { sent.current = true; send({ type: 'choose', option: timer.fallback }); } }, [left, timer, busy, send]);
  const hint = view.options.find(o => o.id === focus)?.hint;
  return <div className={css.choices}>
    {view.prompt && <p className={css.prompt}>{view.prompt}</p>}
    {timer && <div className={css.timer} role="timer" aria-label={`Noch ${Math.ceil(left)} Sekunden, danach: ${view.options.find(o => o.id === timer.fallback)?.label}`}>
      <i style={{ transform: `scaleX(${left / timer.seconds})` }} /></div>}
    <ol className={css.options} data-count={view.options.length}>{view.options.map((o, i) => <li key={o.id}>
      <button ref={i === 0 ? firstRef : undefined} onClick={() => send({ type: 'choose', option: o.id })} disabled={busy} data-intent={o.intent}
        data-fallback={timer?.fallback === o.id || undefined} onMouseEnter={() => setFocus(o.id)} onFocus={() => setFocus(o.id)}>
        <kbd>{i + 1}</kbd><span>{o.label}</span><em className={css.intent}>{o.intentLabel}</em>
      </button></li>)}</ol>
    <p className={css.hintLine} aria-live="polite">{hint ?? (timer ? `Wenn du nichts wählst: ${view.options.find(o => o.id === timer.fallback)?.label}` : '')}</p>
  </div>;
}

function PlayerBadge({ view, save }: { view: View; save: string }) {
  const speaking = view.speaker?.isHero;
  return <div className={css.badge} data-speaking={speaking || undefined}>
    <img src={assetUrl(view.hero!.portrait, save)} alt="" />
    <span><strong>{view.hero!.name}</strong><small>{view.hero!.clan}{view.sheet ? ` · ${view.sheet.health}` : ''}</small></span>
  </div>;
}

function RollLine({ roll }: { roll: NonNullable<View['lastRoll']> }) {
  return <p className={css.roll} data-outcome={roll.outcome}>
    <span>{roll.label} · {roll.poolLabel}{roll.bonusDice ? ` + ${roll.bonusDice} (Karte)` : ''}{roll.focus ? ` · Schwerpunkt ${roll.focus}` : ''}</span>
    <span className={css.faces}>{roll.dice.map((d, i) => <i key={i} data-one={d === 1 || undefined} data-ten={d === 10 || undefined}>{d}</i>)}</span>
    <b>{roll.successes} {roll.successes === 1 ? 'Erfolg' : 'Erfolge'} · {roll.outcome === 'success' ? 'Geschafft' : roll.outcome === 'botch' ? 'Patzer' : 'Daneben'}</b>
  </p>;
}

function HeroPick({ prompt, options, heroes, onPick, disabled, firstRef }: { prompt: string | null; options: View['options']; heroes: HeroCard[]; onPick: (id: string) => void; disabled: boolean; firstRef: Ref }) {
  return <div className={css.heroPick}>
    {prompt && <h2 className={css.heroPrompt}>{prompt}</h2>}
    <ol className={css.heroes}>{options.map((o, i) => { const h = heroes.find(x => x.id === o.hero?.id) ?? o.hero!;
      return <li key={o.id}><button ref={i === 0 ? firstRef : undefined} onClick={() => onPick(o.id)} disabled={disabled} className={css.heroCard}>
        <span className={css.heroBg} style={{ backgroundImage: `url(${assetUrl(h.bg)})` }} aria-hidden="true" />
        <img src={assetUrl(h.sprite)} alt="" className={css.heroSprite} />
        <span className={css.heroText}><kbd>{i + 1}</kbd><strong>{h.name}</strong><em>{h.clan} · {h.place}</em><small>{h.tagline}</small>
          <small className={css.heroMeta}>Stark in {h.top.map(([k]) => k).join(', ')}{h.tools.length ? ` · Dabei: ${h.tools.join(', ')}` : ''}</small>
          {h.focus?.length ? <small className={css.heroMeta}>Schwerpunkt: {h.focus.join(' oder ')}</small> : null}</span>
      </button></li>; })}</ol>
    <p className={css.small}>Die beiden anderen kommen später als Mitfiguren dazu. Startwerte sind Vorschauwerte, unabhängig von deinen Spielerbögen.</p>
  </div>;
}

function CardToggle({ card, on, toggle }: { card: { id: string; title: string; trigger: string; effect: string; consumption: string; window: string }; on: boolean; toggle: () => void }) {
  return <label className={css.card} data-on={on || undefined}>
    <input type="checkbox" checked={on} onChange={toggle} />
    <span><strong>{card.title}</strong> <em>{card.effect}</em><small>{card.window} · {card.consumption}</small></span>
  </label>;
}
function FocusLine({ focus, onSheet }: { focus: string | null; onSheet?: () => void }) {
  return focus ? <p className={css.focusLine}>Schwerpunkt <b>{focus}</b> greift: Zehnen zählen doppelt (Vorschauregel).</p>
    : onSheet ? <p className={css.focusLine}>Kein passender Schwerpunkt gewählt. <button type="button" className={css.link} onClick={onSheet}>Bogen öffnen</button></p> : null;
}
type CheckView = NonNullable<View['check']>;
function CheckBody({ c, cards, setCards }: { c: CheckView; cards: string[]; setCards: (c: string[]) => void }) {
  return <>
    <p className={css.pool}>{c.poolLabel} · <b>{c.dice + (cards.length ? 1 : 0)} Würfel</b>{c.untrained ? ' · ungeübt (schwerer)' : ''}</p>
    <p className={css.risk}>{c.risk}</p>
    {c.cards.map(card => <CardToggle key={card.id} card={card} on={cards.includes(card.id)} toggle={() => setCards(cards.includes(card.id) ? [] : [card.id])} />)}
  </>;
}
function CheckCard({ check, cards, setCards, onRoll, busy, firstRef, onSheet }: { check: CheckView; cards: string[]; setCards: (c: string[]) => void; onRoll: () => void; busy: boolean; firstRef: Ref; onSheet: () => void }) {
  return <div className={css.checkCard} role="group" aria-label={`Probe: ${check.label}`}>
    <small className={css.kicker}>Probe</small><h3>{check.label}</h3>
    <CheckBody c={check} cards={cards} setCards={setCards} />
    <FocusLine focus={check.focus} onSheet={onSheet} />
    <button ref={firstRef} className={css.cta} data-strong onClick={onRoll} disabled={busy}>Würfeln</button>
  </div>;
}
function Examine({ view, cards, setCards, send, busy, firstRef }: { view: View; cards: string[]; setCards: (c: string[]) => void; send: Send; busy: boolean; firstRef: Ref }) {
  const ex = view.examine!;
  return <div className={css.examine}>
    <p className={css.prompt}>{ex.prompt}</p>
    <ol className={css.spotList}>{ex.spots.map((s, i) => <li key={s.id}>
      <button ref={i === 0 ? firstRef : undefined} onClick={() => send({ type: 'spot', spot: s.id })} disabled={busy || s.done} data-done={s.done || undefined} title={s.hint}>
        <kbd>{i + 1}</kbd><span>{s.label}{s.done ? ' ✓' : ''}</span><small>{s.hint}</small>
      </button></li>)}</ol>
    {ex.checks.filter(c => !c.rolled).map(c => <div key={c.id} className={css.inlineCheck}>
      <p><small className={css.kicker}>Probe</small> <b>{c.label}</b></p>
      <CheckBody c={c} cards={cards} setCards={setCards} />
      <FocusLine focus={c.focus} />
      <button className={css.secondary} onClick={() => send({ type: 'roll', check: c.id, cards })} disabled={busy}>Würfeln</button>
    </div>)}
    <button className={css.cta} onClick={() => send({ type: 'leave' })} disabled={busy || !ex.canLeave} title={ex.canLeave ? '' : 'Erst eine Spur sichern'}>{ex.leaveLabel}</button>
  </div>;
}

function EndCard({ view, onAkte, onTitle, firstRef }: { view: View; onAkte: () => void; onTitle: () => void; firstRef: Ref }) {
  return <div className={css.endCard} role="dialog" aria-labelledby="end-h">
    <small className={css.kicker}>{view.chapterLabel}</small>
    <h2 id="end-h">{view.end!.title}</h2>
    <p>{view.end!.text}</p>
    {view.decisions.length > 0 && <section aria-labelledby="dec-h"><h3 id="dec-h">Deine Entscheidungen</h3>
      <ol className={css.decisions}>{view.decisions.map(d => <li key={d.id}><small>{d.title}</small><span>{d.choice}</span></li>)}</ol>
      <p className={css.small}>Nur dein Spielstand. Es gibt keine Vergleichszahlen anderer Spielerinnen.</p></section>}
    <p className={css.xp}>Novel-EP in diesem Spielstand: <b>{view.xp}</b></p>
    <div className={css.row}><button ref={firstRef} className={css.cta} onClick={onAkte}>Akte ansehen</button><button className={css.secondary} onClick={onTitle}>Zum Titelbildschirm</button></div>
  </div>;
}

function Dossier({ view, tab, setTab, onClose, busy, overview, onOpen, onNew, onFocus }: { view: View; tab: Tab; setTab: (t: Tab) => void; onClose: () => void; busy: boolean;
  overview: Overview | null; onOpen: (id: string) => void; onNew: () => void; onFocus: (id: string) => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  const tabs: [Tab, string][] = [['notizbuch', 'Notizbuch'], ['inventar', 'Tasche'], ...(view.sheet ? [['bogen', 'Bogen']] as [Tab, string][] : []),
    ...(view.stage.poster ? [['fahndung', 'Fahndung']] as [Tab, string][] : []), ['spielstaende', 'Spielstände']];
  return <div className={css.dossierBackdrop} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={css.dossier} role="dialog" aria-modal="true" aria-label="Akte">
      <nav className={css.dossierTabs} role="tablist">{tabs.map(([id, label], i) => <button key={id} ref={i === 0 ? first : undefined} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
        <button className={css.dossierClose} onClick={onClose} aria-label="Akte schließen">✕ <kbd>Esc</kbd></button></nav>
      <div className={css.dossierPage}>
        {tab === 'notizbuch' && <Journal view={view} />}
        {tab === 'inventar' && <Inventory view={view} />}
        {tab === 'bogen' && <SheetPanel view={view} busy={busy} onFocus={onFocus} />}
        {tab === 'fahndung' && view.stage.poster && <div className={css.panel}><div className={css.posterBox}><PosterSheet poster={view.stage.poster} saveId={view.saveId} /></div></div>}
        {tab === 'spielstaende' && <Saves overview={overview} current={view.saveId} onOpen={onOpen} onNew={onNew} />}
      </div>
    </div>
  </div>;
}

function Settings({ reduced, timerOn, onMotion, onTimer }: { reduced: boolean; timerOn: boolean; onMotion: () => void; onTimer: () => void }) {
  return <>
    <button onClick={onTimer} aria-pressed={timerOn}>Zeitlimit bei Entscheidungen: {timerOn ? 'an' : 'aus'}</button>
    <button onClick={onMotion} aria-pressed={reduced}>Reduzierte Bewegung: {reduced ? 'an' : 'aus'}</button>
  </>;
}
function PauseMenu({ reduced, timerOn, onMotion, onTimer, onClose, onTab, onTitle }: { reduced: boolean; timerOn: boolean; onMotion: () => void; onTimer: () => void; onClose: () => void; onTab: (t: Tab) => void; onTitle: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  return <div className={css.pauseBackdrop} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={css.pause} role="dialog" aria-modal="true" aria-labelledby="pause-h">
      <h2 id="pause-h">Pause</h2>
      <div className={css.menu}>
        <button ref={first} onClick={onClose}>Weiterspielen <kbd>Esc</kbd></button>
        <button onClick={() => onTab('notizbuch')}>Akte</button>
        <button onClick={() => onTab('spielstaende')}>Spielstände</button>
        <Settings reduced={reduced} timerOn={timerOn} onMotion={onMotion} onTimer={onTimer} />
        <button onClick={onTitle}>Zum Titelbildschirm</button>
      </div>
      <p className={css.small}>Gespeichert wird nach jedem Schritt, nur lokal.</p>
    </div>
  </div>;
}

function Saves({ overview, current, onOpen, onNew }: { overview: Overview | null; current?: string; onOpen: (id: string) => void; onNew: () => void }) {
  return <div className={css.panel}>
    <h2>Spielstände</h2>
    <p className={css.small}>Jeder Schritt wird sofort gespeichert. Getrennt von Hauptkampagne, Tisch und Nachtgeschäften.</p>
    <ul className={css.saves}>{overview?.saves.map(s => <li key={s.saveId} data-current={s.saveId === current || undefined}>
      <button onClick={() => onOpen(s.saveId)}><strong>{s.hero}</strong><span>{s.scene}{s.status === 'done' ? ' · abgeschlossen' : ''}</span><small>{new Date(s.updatedAt).toLocaleString('de-DE')} · {s.xp} Novel-EP</small></button>
    </li>)}</ul>
    <button className={css.secondary} onClick={onNew}>Neues Spiel</button>
  </div>;
}

function TitleScreen({ overview, error, onStart, onOpen, busy, reduced, timerOn, onMotion, onTimer }: { overview: Overview | null; error: string; onStart: () => void; onOpen: (id: string) => void; busy: boolean;
  reduced: boolean; timerOn: boolean; onMotion: () => void; onTimer: () => void }) {
  const [panel, setPanel] = useState<'saves' | 'settings' | null>(null);
  const last = typeof window !== 'undefined' ? localStorage.getItem(SAVE_KEY) : null;
  const resume = overview?.saves.find(s => s.saveId === last && s.status !== 'done') ?? overview?.saves.find(s => s.status !== 'done');
  const a = overview?.assets;
  return <div className={css.title} data-reduced={reduced || undefined}>
    {overview?.keyArt && <img className={css.titleArt} src={assetUrl(overview.keyArt)} alt="" />}
    <div className={css.titleShade} aria-hidden="true" />
    <div className={css.titleMain}>
      <p className={css.kicker}>ChroniPlay · Geschichten der Chronik</p>
      <h1>{overview?.title ?? '…'}</h1>
      {overview?.subtitle && <p className={css.titleSub}>{overview.subtitle}</p>}
      <div className={css.menu}>
        {resume && <button onClick={() => onOpen(resume.saveId)} autoFocus>Fortsetzen <small>{resume.hero} · {resume.scene}</small></button>}
        <button onClick={onStart} disabled={busy} autoFocus={!resume}>Neues Spiel</button>
        {!!overview?.saves.length && <button onClick={() => setPanel(p => p === 'saves' ? null : 'saves')} aria-expanded={panel === 'saves'}>Spielstände</button>}
        <button onClick={() => setPanel(p => p === 'settings' ? null : 'settings')} aria-expanded={panel === 'settings'}>Einstellungen</button>
      </div>
      {panel === 'settings' && <div className={css.menu} data-sub><Settings reduced={reduced} timerOn={timerOn} onMotion={onMotion} onTimer={onTimer} /></div>}
      {panel === 'saves' && overview && <Saves overview={overview} onOpen={onOpen} onNew={onStart} />}
      {error && <p className={css.error} role="alert">{error}</p>}
    </div>
    <footer className={css.titleFoot}>
      <span>Private Vorschau · nicht veröffentlicht</span>
      {a?.demo && <span className={css.warn}>Neutrale Testgeschichte aktiv: {a.problem}</span>}
      {a && !a.demo && a.ok === a.total && a.total > 0 && <span>Alle {a.total} Bilder gegen die Manifeste geprüft</span>}
      {a && !a.demo && a.ok < a.total && <span className={css.warn}>Bilder: {a.ok} von {a.total} geprüft · {a.problems.join(' · ')}</span>}
    </footer>
  </div>;
}
