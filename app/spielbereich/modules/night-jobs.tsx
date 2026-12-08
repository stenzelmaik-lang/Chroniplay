"use client";
/* eslint-disable @next/next/no-img-element -- Lokale Szenen- und Figurenbilder mit Ersatzdarstellung. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Coins, Dices, Droplet, Footprints, Heart, Moon, Phone, Shield, Sparkles, Swords, X } from 'lucide-react';
import { api } from './api-client';
import { useGameInput, useHotkeys, useSpatialNav } from './game-ui/use-game-controls';
import { KeyHints } from './game-ui/key-hints';
import ui from './night-jobs.module.css';

type Line = { speaker: string | null; text: string };
type Dice = { dice: number; label: string; untrained: boolean } | null;
type Option = { index: number; label: string; enabled: boolean; bloodCost: number; dice: Dice };
type LogEntry = { node: string; text: string; dice?: number[]; successes?: number; tone?: 'good' | 'bad' | 'neutral' };
type NodeView = { kind: 'scene' | 'check' | 'fight' | 'end'; title: string; lines: Line[]; outcome?: 'success' | 'partial' | 'fail';
  foe?: { name: string; figure: string; count: number; health: number; max: number; round: number; rounds: number | null } };
type Run = { id: string; questId: string; title: string; kind: string; place: string; image: string | null; status: string; revision: number; node: NodeView | null;
  options: Option[]; log: LogEntry[]; logTotal: number; jokerUsed: boolean; canJoker: boolean; vitals: { willpower: number; blood: number | null; damage: number; knockout: number };
  damageThisRun: number; reward: { euroMinor: number; items: string[] } | null };
type BoardQuest = { id: string; title: string; kind: string; place: string; teaser: string; image: string | null; run: { id: string; status: string; euroMinor: number; items: string[] } | null };
type Board = { characters: { id: string; name: string }[]; selectedCharacter: { id: string; name: string } | null; week: string; nextWeek: string; quests: BoardQuest[]; active: Run | null; npcs: { id: string; title: string }[] };
type Beat = Line & { tone?: LogEntry['tone']; dice?: number[]; successes?: number; system?: boolean };

const euros = (minor: number) => (minor / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const slug = (text: string) => text.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const dateDe = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const STATUS: Record<string, string> = { won: 'Erledigt', partial: 'Halb geschafft', failed: 'Gescheitert', fled: 'Geflohen', knocked_out: 'Niedergeschlagen', active: 'Läuft' };
const KIND_ICON: Record<string, typeof Swords> = { Kampf: Swords, Duell: Swords, Jagd: Swords };

/** Bild mit Ersatz: fehlt die Datei, bleibt die Silhouette bzw. die Stimmungsfläche stehen. */
function Art({ src, className, alt = '' }: { src: string; className?: string; alt?: string }) {
  const [failed, setFailed] = useState('');
  if (failed === src) return null;
  return <img className={className} src={src} alt={alt} decoding="async" onError={() => setFailed(src)} />;
}

function Silhouette({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 200 260" aria-hidden="true"><path d="M100 18c26 0 44 20 44 47 0 20-10 36-24 44 34 9 62 32 70 70 4 22 6 50 6 81H4c0-31 2-59 6-81 8-38 36-61 70-70-14-8-24-24-24-44 0-27 18-47 44-47z" /></svg>;
}

function Pips({ count, filled, tone, label }: { count: number; filled: number; tone: 'blood' | 'will' | 'health'; label: string }) {
  return <span className={ui.pips} data-tone={tone} aria-label={`${label}: ${filled} von ${count}`}>{Array.from({ length: count }, (_, i) => <i key={i} data-on={i < filled || undefined} />)}</span>;
}

/** Nachtgeschäfte: Brett mit drei verdeckten Aufträgen und der Novel-Bühne, auf der sie gespielt werden. */
export function NightJobs({ activeCharacterId, onActiveCharacterChange }: { activeCharacterId: string | null; onActiveCharacterChange?: (id: string) => void }) {
  const [board, setBoard] = useState<Board | null>(null), [run, setRun] = useState<Run | null>(null), [error, setError] = useState(''), [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    void api<Board>('/api/quests' + (activeCharacterId ? '?characterId=' + encodeURIComponent(activeCharacterId) : '')).then(b => { if (live) { setBoard(b); setRun(b.active); setError(''); } })
      .catch(e => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [activeCharacterId, reload]);

  async function start(q: BoardQuest) {
    if (!board?.selectedCharacter) return;
    setError('');
    try { setRun(await api<Run>('/api/quests', 'POST', { op: 'start', characterId: board.selectedCharacter.id, questId: q.id })); }
    catch (e) { setError((e as Error).message); }
  }

  if (run) return <Stage key={run.id} initial={run} npcs={board?.npcs ?? []} onLeave={() => { setRun(null); setReload(n => n + 1); }} />;
  return <section className={ui.board} aria-labelledby="jobs-title">
    <header className={ui.boardHead}>
      <div className={ui.boardTitle}><p className={ui.eyebrow}><Moon size={14} aria-hidden="true" /> Zwischen den Spielabenden</p>
        <h2 id="jobs-title">Nachtgeschäfte</h2>
        <p className={ui.lede}>Drei Umschläge liegen diese Woche für dich bereit. Was drinsteht, ist Glückssache: ein schneller Euro oder eine Nacht, die blutig endet. Du musst keinen annehmen.</p></div>
      {board && <div className={ui.week}><span>Neue Umschläge</span><strong>{dateDe(board.nextWeek)}</strong></div>}
    </header>
    {error && <p role="alert" className={ui.error}>{error}</p>}
    {board && board.characters.length > 1 && <nav className={ui.chars} aria-label="Figur wählen">{board.characters.map(c =>
      <button key={c.id} type="button" aria-pressed={board.selectedCharacter?.id === c.id} onClick={() => onActiveCharacterChange?.(c.id)}>{c.name}</button>)}</nav>}
    {!board ? <p className={ui.muted}>Die Umschläge werden gebracht …</p>
      : !board.selectedCharacter ? <p className={ui.muted}>{board.characters.length ? 'Wähle oben die Figur, die heute Nacht losgeht.' : 'Du brauchst eine fertige Figur, um Aufträge anzunehmen.'}</p>
        : <ol className={ui.envelopes}>{board.quests.map((q, i) => {
          const Icon = KIND_ICON[q.kind] ?? Sparkles, done = q.run && q.run.status !== 'active';
          return <li key={q.id} className={ui.envelope} data-done={done || undefined} style={{ animationDelay: `${i * 120}ms` }}>
            <div className={ui.envArt}><Art src={q.image ?? `/images/quests/szenen/${q.id}.webp`} className={ui.envImg} /><span className={ui.seal} aria-hidden="true"><Icon size={20} /></span></div>
            <div className={ui.envBody}><p className={ui.kind}>{q.kind}</p><h3>{q.title}</h3><p className={ui.place}>{q.place}</p><p className={ui.teaser}>{q.teaser}</p>
              {done ? <p className={ui.stamp} data-status={q.run!.status}>{STATUS[q.run!.status]}{q.run!.euroMinor > 0 && <> · {euros(q.run!.euroMinor)}</>}{q.run!.items.length > 0 && <> · {q.run!.items.join(', ')}</>}</p>
                : <button type="button" className={ui.open} data-nav onClick={() => void start(q)}>{q.run ? 'Weiterspielen' : 'Umschlag öffnen'}</button>}</div>
          </li>;
        })}</ol>}
    <p className={ui.footnote}>Proben laufen über die Werte deines Charakterbogens. Fehlt dir eine Fähigkeit, wird es deutlich schwerer. Schaden bleibt bis zum nächsten Spielabend, wenn du ihn nicht heilst. Sterben kannst du hier nicht, und fliehen geht immer.</p>
  </section>;
}

function beatsFrom(log: LogEntry[]): Beat[] {
  return log.filter(l => !l.text.startsWith('» ')).map(l => ({ speaker: null, text: l.text, tone: l.tone, dice: l.dice, successes: l.successes, system: true }));
}

function Stage({ initial, npcs, onLeave }: { initial: Run; npcs: { id: string; title: string }[]; onLeave: () => void }) {
  const [run, setRun] = useState(initial), [queue, setQueue] = useState<Beat[]>(() => initial.node?.lines ?? []), [pos, setPos] = useState(0);
  const [typing, setTyping] = useState({ key: '', n: 0 }), [busy, setBusy] = useState(false), [error, setError] = useState(''), [willpower, setWillpower] = useState(false);
  const [joker, setJoker] = useState(false), [fxDone, setFxDone] = useState(''), [confirmFlee, setConfirmFlee] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null), inputMode = useGameInput();
  const beat = queue[pos], lastBeat = pos >= queue.length - 1, text = beat?.text ?? '', beatKey = `${run.revision}|${pos}|${text}`;
  const typed = typing.key === beatKey ? typing.n : 0, done = typed >= text.length;
  const fxKind = !beat?.system ? '' : beat.dice ? 'roll' : beat.tone === 'bad' && /schaden|trifft dich|erwischt/i.test(beat.text) ? 'hit' : beat.tone === 'good' && /zu Boden|hebt die Hände/i.test(beat.text) ? 'win' : '';
  const fx = fxDone === beatKey ? '' : fxKind;
  const showOptions = lastBeat && done && !busy;
  const finished = run.status !== 'active';

  // Schreibmaschine: Zeichen für Zeichen, ein Klick zeigt die Zeile ganz.
  useEffect(() => {
    if (!text) return;
    const t = setInterval(() => setTyping(prev => {
      const n = prev.key === beatKey ? prev.n : 0;
      if (n >= text.length) { clearInterval(t); return prev; }
      return { key: beatKey, n: n + 2 };
    }), beat?.system ? 9 : 16);
    return () => clearInterval(t);
  }, [text, beatKey, beat?.system]);

  // Effekte (Würfeln, Treffer, Sieg) laufen kurz und klingen dann aus.
  useEffect(() => {
    if (!fxKind) return;
    const t = setTimeout(() => setFxDone(beatKey), fxKind === 'hit' ? 520 : fxKind === 'win' ? 900 : 700);
    return () => clearTimeout(t);
  }, [fxKind, beatKey]);

  const advance = useCallback(() => {
    if (!done) { setTyping({ key: beatKey, n: text.length }); return; }
    if (!lastBeat) setPos(p => p + 1);
  }, [done, lastBeat, text.length, beatKey]);

  async function act(action: Record<string, unknown>) {
    setBusy(true); setError(''); setJoker(false); setConfirmFlee(false);
    try {
      const next = await api<Run>('/api/quests', 'POST', { op: 'act', runId: run.id, expectedRevision: run.revision, action });
      const count = Math.min(next.log.length, Math.max(0, next.logTotal - run.logTotal));
      const added = beatsFrom(next.log.slice(next.log.length - count));
      const sameFight = next.node?.kind === 'fight' && run.node?.kind === 'fight' && next.node.title === run.node.title;
      const lines: Beat[] = [...added, ...(sameFight ? [] : next.node?.lines ?? [])];
      setRun(next); setWillpower(false);
      setQueue(lines.length ? lines : [{ speaker: null, text: '…' }]);
      setPos(0);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  useSpatialNav(stageRef, showOptions && !joker);
  useHotkeys({
    ' ': () => advance(),
    Enter: (e) => { if (!showOptions && (e.target as HTMLElement).tagName !== 'BUTTON') advance(); },
    f: () => { if (!finished) setConfirmFlee(true); },
    j: () => { if (run.canJoker && showOptions) setJoker(true); },
    w: () => { if (showOptions && run.vitals.willpower > 0) setWillpower(v => !v); },
    Escape: () => { if (joker) setJoker(false); else if (confirmFlee) setConfirmFlee(false); else if (finished) onLeave(); },
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [String(n), () => { const o = run.options[n - 1]; if (showOptions && o?.enabled) void act({ type: 'choose', index: o.index, ...(willpower ? { willpower: true } : {}) }); }])),
  }, true);

  const node = run.node, foe = node?.foe, speaker = beat?.speaker ?? null;
  const healthLeft = Math.max(0, 7 - run.vitals.damage);
  const lastDice = useMemo(() => [...queue.slice(0, pos + 1)].reverse().find(b => b.dice), [queue, pos]);
  const sceneSrc = run.image ?? `/images/quests/szenen/${run.questId}.webp`;

  return <div ref={stageRef} className={ui.stage} data-fx={fx || undefined} data-kind={node?.kind} aria-labelledby="stage-title">
    <div className={ui.backdrop} aria-hidden="true"><div className={ui.mood} /><Art src={sceneSrc} className={ui.sceneImg} /><div className={ui.rain} /><div className={ui.fog} /><div className={ui.vignette} /></div>

    <header className={ui.hud}>
      <button type="button" className={ui.hudBack} onClick={onLeave} title="Zum Brett (der Auftrag bleibt offen)"><ArrowLeft size={16} aria-hidden="true" /> Brett</button>
      <div className={ui.hudTitle}><strong id="stage-title">{run.title}</strong><span>{node?.title ?? run.place}</span></div>
      <div className={ui.hudStats}>
        <span title="Gesundheit"><Heart size={14} aria-hidden="true" /><Pips count={7} filled={healthLeft} tone="health" label="Gesundheit" /></span>
        <span title="Willenskraft"><Shield size={14} aria-hidden="true" /><Pips count={Math.max(run.vitals.willpower, 1)} filled={run.vitals.willpower} tone="will" label="Willenskraft" /></span>
        {run.vitals.blood !== null && <span title="Blutvorrat" className={ui.blood}><Droplet size={14} aria-hidden="true" />{run.vitals.blood}</span>}
      </div>
    </header>

    {!finished && <aside className={ui.side}>
      <button type="button" className={ui.flee} onClick={() => setConfirmFlee(true)} disabled={busy}><Footprints size={16} aria-hidden="true" /> Fliehen</button>
      <button type="button" className={ui.joker} onClick={() => setJoker(true)} disabled={busy || !run.canJoker || !showOptions} title={run.jokerUsed ? 'Joker schon eingesetzt' : 'Nur bei einer Probe oder im Kampf'}>
        <Phone size={16} aria-hidden="true" /> {run.jokerUsed ? 'Joker verbraucht' : 'Joker'}</button>
    </aside>}

    {node?.kind === 'fight' && foe && !(finished && showOptions) && <div className={ui.arena}>
      <div className={ui.foeCard} data-hurt={foe.health < foe.max || undefined}>
        <div className={ui.foeArt}><Silhouette className={ui.silhouette} /><Art src={`/images/quests/figuren/${foe.figure}.webp`} className={ui.foeImg} /></div>
        <div className={ui.foeInfo}><strong>{foe.name}{foe.count > 1 ? ` ×${foe.count}` : ''}</strong>
          <span className={ui.bar}><i style={{ width: `${foe.max ? (foe.health / foe.max) * 100 : 0}%` }} /></span>
          <small>Runde {foe.round}{foe.rounds ? ` von ${foe.rounds}` : ''}</small></div>
      </div>
    </div>}

    {node?.kind !== 'fight' && speaker && speaker !== 'Du' && <div className={ui.sprite} key={speaker}><Silhouette className={ui.silhouette} /><Art src={`/images/quests/figuren/${slug(speaker)}.webp`} className={ui.spriteImg} /></div>}

    {lastDice?.dice && !(finished && showOptions) && <div className={ui.tray} aria-label="Würfelergebnis" key={queue.indexOf(lastDice)}>
      {lastDice.dice.map((f, i) => <span key={i} className={ui.die} data-face={f === 1 ? 'one' : f >= 8 ? 'high' : undefined} style={{ animationDelay: `${i * 60}ms` }}>{f}</span>)}
      <strong data-tone={lastDice.tone}>{lastDice.successes ?? 0} {lastDice.successes === 1 ? 'Erfolg' : 'Erfolge'}</strong>
    </div>}

    <div className={ui.dialog} onClick={advance} role="group" aria-live="polite">
      {speaker ? <span className={ui.name}>{speaker}</span> : beat?.system ? <span className={ui.name} data-system>{beat.dice ? <><Dices size={13} aria-hidden="true" /> Probe</> : 'Die Nacht'}</span> : null}
      <p className={ui.text} data-system={beat?.system || undefined} data-tone={beat?.tone}>{text.slice(0, typed)}{!done && <span className={ui.caret} />}</p>
      {!showOptions && done && !lastBeat && <span className={ui.more} aria-hidden="true">▾</span>}
      {error && <p role="alert" className={ui.error}>{error}</p>}

      {showOptions && !finished && run.options.length > 0 && <div className={ui.choices} data-kind={node?.kind} onClick={e => e.stopPropagation()}>
        {node?.kind !== 'scene' && run.vitals.willpower > 0 && <label className={ui.will}><input type="checkbox" checked={willpower} onChange={e => setWillpower(e.target.checked)} /> Willenskraft einsetzen (+1 Erfolg sicher)</label>}
        {run.options.map((o, i) => <button key={o.index} type="button" data-nav className={ui.choice} disabled={!o.enabled || busy} onClick={() => void act({ type: 'choose', index: o.index, ...(willpower && node?.kind !== 'scene' ? { willpower: true } : {}) })}>
          <kbd>{i + 1}</kbd><span className={ui.choiceLabel}>{o.label}</span>
          {o.dice && <small className={ui.pool} data-untrained={o.dice.untrained || undefined}>{o.dice.label} · {o.dice.dice} W10</small>}
          {o.bloodCost > 0 && <small className={ui.cost}><Droplet size={12} aria-hidden="true" />{o.bloodCost}</small>}
        </button>)}
        {node?.kind !== 'scene' && <p className={ui.hint}>Wie schwer es wird, verrät dir niemand.</p>}
      </div>}

      {showOptions && finished && <div className={ui.ending} data-status={run.status} onClick={e => e.stopPropagation()}>
        <p className={ui.endStamp}>{STATUS[run.status]}</p>
        {run.reward && run.reward.euroMinor > 0 && <p className={ui.loot}><Coins size={18} aria-hidden="true" /> {euros(run.reward.euroMinor)} aufs Konto</p>}
        {run.reward && run.reward.items.length > 0 && <p className={ui.loot}><Sparkles size={18} aria-hidden="true" /> Ins Lager: {run.reward.items.join(', ')}</p>}
        {run.damageThisRun > 0 && <p className={ui.scar}>Du hast {run.damageThisRun} {run.damageThisRun === 1 ? 'Stufe' : 'Stufen'} Schaden genommen. Er bleibt, bis du ihn heilst.</p>}
        <button type="button" data-nav className={ui.open} onClick={onLeave}>Zurück zum Brett</button>
      </div>}
    </div>

    {confirmFlee && <div className={ui.modal} role="dialog" aria-modal="true" aria-labelledby="flee-title"><div className={ui.modalBox}>
      <h3 id="flee-title">Abhauen?</h3><p>{node?.kind === 'fight' ? 'Mitten im Kampf kann dich ein letzter Treffer erwischen.' : 'Du verlässt den Auftrag ohne Beute.'} Den Umschlag bekommst du diese Woche nicht zurück.</p>
      <div className={ui.modalRow}><button type="button" className={ui.ghost} onClick={() => setConfirmFlee(false)} autoFocus>Bleiben</button><button type="button" className={ui.open} disabled={busy} onClick={() => void act({ type: 'flee' })}>Fliehen</button></div>
    </div></div>}

    {joker && <div className={ui.modal} role="dialog" aria-modal="true" aria-labelledby="joker-title"><div className={ui.modalBox}>
      <button type="button" className={ui.close} onClick={() => setJoker(false)} aria-label="Schließen"><X size={16} /></button>
      <h3 id="joker-title">Wen rufst du an?</h3><p>Einmal pro Auftrag kannst du jemanden um Hilfe bitten. Die Probe oder der Kampf gelingt, aber du schuldest der Person einen Gefallen. Die Münze landet im Netz der Schuld.</p>
      {npcs.length ? <ul className={ui.npcs}>{npcs.map(n => <li key={n.id}><button type="button" data-nav onClick={() => void act({ type: 'joker', npcId: n.id })} disabled={busy}><Phone size={14} aria-hidden="true" /> {n.title}</button></li>)}</ul>
        : <p className={ui.muted}>Du kennst noch niemanden, den du anrufen könntest. Die Spielleitung muss dir erst Persönlichkeiten freigeben.</p>}
    </div></div>}

    <KeyHints mode={inputMode} hints={showOptions ? [{ keys: ['1', '2', '3'], label: 'Wählen' }, { keys: ['W'], label: 'Willenskraft' }, { keys: ['J'], label: 'Joker' }, { keys: ['F'], label: 'Fliehen' }]
      : [{ keys: ['Leertaste'], pad: 'A', label: 'Weiter' }, { keys: ['F'], label: 'Fliehen' }]} />
  </div>;
}
