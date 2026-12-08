"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, Coins, Crosshair, Dices, Droplet, Footprints, Hand, HandFist, Heart, Phone, Shield, ShieldHalf, Sparkles, Sword, X, Zap, type LucideIcon } from 'lucide-react';
import { api } from '../api-client';
import { useGameInput, useHotkeys, useSpatialNav } from '../game-ui/use-game-controls';
import { KeyHints } from '../game-ui/key-hints';
import type { Beat, LogEntry, Run } from './types';
import { STATUS, euros, sceneSrc, slug } from './types';
import { Scenery } from './scenery';
import { Figure, figureShape } from './figure';
import { DiceBowl, type Verdict } from './dice-bowl';
import { SoundToggle } from './night-jobs';
import { sfx } from './sfx';
import css from './stage.module.css';

const HEALTH = 7;
const FOE_HIT = /verliert (\d+) Stufen?/, ME_HIT = /: (\d+) Stufen? (?:tödlicher|Wucht-)schaden/;
/** Taktik-Symbol nach dem Text der Option (die Engine liefert Fäuste, Nahkampf, Schießen, Abwehr, Potenz). */
const tacticIcon = (label: string): LucideIcon => /übernatürlich/i.test(label) ? Zap : /bloßen Händen/i.test(label) ? HandFist : /Messer|Knüppel/i.test(label) ? Sword : /Schieß/i.test(label) ? Crosshair : /Deckung|abwehr/i.test(label) ? ShieldHalf : Hand;

function beatsFrom(log: LogEntry[]): Beat[] {
  return log.filter(l => !l.text.startsWith('» ')).map((l, i) => ({ speaker: null, text: l.text, tone: l.tone, dice: l.dice, successes: l.successes, system: true, id: `${i}` }));
}
function verdictOf(b: Beat): Verdict { return /Patzer/.test(b.text) ? 'botch' : b.tone === 'good' ? 'success' : 'fail'; }

/** Würfel-Augen als kleine Rauten: so viele W10 hat der Pool. */
function PoolDice({ n, untrained }: { n: number; untrained: boolean }) {
  return <span className={css.poolDice} data-untrained={untrained || undefined} aria-label={`${n} W10${untrained ? ', ungeübt' : ''}`}>{Array.from({ length: Math.min(n, 12) }, (_, i) => <i key={i} />)}{n > 12 && <b>+{n - 12}</b>}</span>;
}

/** Die Bühne: Kulisse, Figuren, Würfelschale, Dialog, Entscheidungen, Kampf und Abschluss. */
export function Stage({ initial, hero, npcs, onLeave }: { initial: Run; hero: string; npcs: { id: string; title: string }[]; onLeave: () => void }) {
  const [run, setRun] = useState(initial), [queue, setQueue] = useState<Beat[]>(() => initial.node?.lines ?? []), [pos, setPos] = useState(0);
  const [base, setBase] = useState(() => ({ foe: initial.node?.foe?.health ?? 0, damage: initial.damageThisRun }));
  const [typing, setTyping] = useState({ key: '', n: 0 }), [busy, setBusy] = useState(false), [error, setError] = useState(''), [willpower, setWillpower] = useState(false);
  const [joker, setJoker] = useState(false), [confirmFlee, setConfirmFlee] = useState(false), [rolled, setRolled] = useState('');
  const stageRef = useRef<HTMLDivElement>(null), inputMode = useGameInput();
  const beat = queue[pos], lastBeat = pos >= queue.length - 1, beatKey = `${run.revision}|${pos}`;
  const rolling = !!beat?.dice && rolled !== beatKey;
  const text = rolling ? '' : beat?.text ?? '';
  const typed = typing.key === beatKey ? typing.n : 0, done = !rolling && typed >= text.length;
  const finished = run.status !== 'active';
  const showOptions = lastBeat && done && !busy;
  const node = run.node, foe = node?.foe, speaker = beat?.speaker ?? null;

  // Was bis zur aktuellen Zeile passiert ist: so sinken die Leisten im Takt der Erzählung, nicht auf einen Schlag.
  const shown = useMemo(() => {
    let foeHp = base.foe, dmg = base.damage;
    for (const b of queue.slice(0, pos + 1)) { if (!b.system) continue; const f = FOE_HIT.exec(b.text), m = ME_HIT.exec(b.text); if (f) foeHp -= Number(f[1]); if (m) dmg += Number(m[1]); }
    return { foe: lastBeat && done ? foe?.health ?? 0 : Math.max(0, foeHp), damage: lastBeat && done ? run.damageThisRun : dmg };
  }, [queue, pos, base, lastBeat, done, foe?.health, run.damageThisRun]);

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

  // Treffer, Fehlschläge und Siege bekommen Effekt und Klang, sobald ihre Zeile erscheint.
  const fx = useMemo(() => {
    if (!beat?.system || rolling) return null;
    const f = FOE_HIT.exec(beat.text), m = ME_HIT.exec(beat.text);
    const kind = m ? 'hurt' : f ? 'strike' : /zu Boden|hebt die Hände/.test(beat.text) ? 'win' : /verfehlt|daneben/i.test(beat.text) ? 'miss' : '';
    return kind ? { kind, n: Number((m ?? f)?.[1] ?? 0) } : null;
  }, [beat, rolling]);
  useEffect(() => {
    if (!fx) return;
    if (fx.kind === 'hurt') sfx.hurt(); else if (fx.kind === 'strike') sfx.strike(); else if (fx.kind === 'miss') sfx.miss(); else sfx.success();
  }, [beatKey, fx?.kind]); // eslint-disable-line react-hooks/exhaustive-deps -- Einmal je Zeile.

  useEffect(() => { if (finished && showOptions) { sfx.stamp(); if ((run.reward?.euroMinor ?? 0) > 0) setTimeout(() => sfx.coins(10), 500); } }, [finished, showOptions]); // eslint-disable-line react-hooks/exhaustive-deps

  const advance = useCallback(() => {
    if (rolling) return;
    if (!done) { setTyping({ key: beatKey, n: text.length }); return; }
    if (!lastBeat) setPos(p => p + 1);
  }, [rolling, done, lastBeat, text.length, beatKey]);

  async function act(action: Record<string, unknown>) {
    setBusy(true); setError(''); setJoker(false); setConfirmFlee(false);
    try {
      const next = await api<Run>('/api/quests', 'POST', { op: 'act', runId: run.id, expectedRevision: run.revision, action });
      const count = Math.min(next.log.length, Math.max(0, next.logTotal - run.logTotal));
      const added = beatsFrom(next.log.slice(next.log.length - count));
      const sameFight = next.node?.kind === 'fight' && run.node?.kind === 'fight' && next.node.title === run.node.title;
      const lines: Beat[] = [...added, ...(sameFight ? [] : next.node?.lines ?? [])];
      setBase({ foe: sameFight ? shown.foe : next.node?.foe?.max ?? 0, damage: run.damageThisRun });
      setRun(next); setWillpower(false);
      setQueue(lines.length ? lines : [{ speaker: null, text: '…' }]);
      setPos(0);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  useSpatialNav(stageRef, showOptions && !joker && !confirmFlee);
  useHotkeys({
    ' ': () => advance(),
    Enter: (e) => { if (!showOptions && (e.target as HTMLElement).tagName !== 'BUTTON') advance(); },
    f: () => { if (!finished) setConfirmFlee(true); },
    j: () => { if (run.canJoker && showOptions) setJoker(true); },
    w: () => { if (showOptions && run.vitals.willpower > 0) setWillpower(v => !v); },
    Escape: () => { if (joker) setJoker(false); else if (confirmFlee) setConfirmFlee(false); else if (finished) onLeave(); },
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [String(n), () => { const o = run.options[n - 1]; if (showOptions && o?.enabled) void act({ type: 'choose', index: o.index, ...(willpower ? { willpower: true } : {}) }); }])),
  }, true);

  // vitals.damage enthält den Schaden dieses Auftrags schon; angezeigt wird er erst im Takt der Erzählung.
  const healthLeft = Math.max(0, HEALTH - (run.vitals.damage - run.damageThisRun) - shown.damage);
  let lastDice: { beat: Beat; index: number } | null = null;
  for (let i = pos; i >= 0; i--) if (queue[i]?.dice) { lastDice = { beat: queue[i], index: i }; break; }
  const mood = finished && showOptions ? (run.status === 'won' ? 'won' : run.status === 'partial' ? 'calm' : 'lost') : node?.kind === 'fight' ? 'fight' : 'calm';
  const fighting = node?.kind === 'fight' && foe && !(finished && showOptions);
  const ending = finished && showOptions;
  const fxKind = fx?.kind ?? '';

  return <div ref={stageRef} className={css.stage} data-kind={node?.kind} data-fx={fxKind || undefined} data-ending={ending || undefined} aria-labelledby="stage-title">
    <Scenery look={run.look} image={sceneSrc(run)} mood={mood} />

    <header className={css.hud}>
      <button type="button" className={css.hudBack} onClick={onLeave} title="Zum Schreibtisch (der Auftrag bleibt offen)"><ArrowLeft size={16} aria-hidden="true" /> Schreibtisch</button>
      <div className={css.hudTitle}><strong id="stage-title">{run.title}</strong><span>{node?.title ?? run.place}</span></div>
      <div className={css.hudStats}>
        <span className={css.stat} title={`Gesundheit: ${healthLeft} von ${HEALTH}`}><Heart size={15} aria-hidden="true" /><span className={css.track} data-tone="health">{Array.from({ length: HEALTH }, (_, i) => <i key={i} data-on={i < healthLeft || undefined} />)}</span></span>
        <span className={css.stat} data-will title={`Willenskraft: ${run.vitals.willpower}`}><Shield size={15} aria-hidden="true" /><b className={css.num}>{run.vitals.willpower}</b><span className={css.track} data-tone="will">{Array.from({ length: Math.max(run.vitals.willpower, 1) }, (_, i) => <i key={i} data-on={i < run.vitals.willpower || undefined} />)}</span></span>
        {run.vitals.blood !== null && <span className={`${css.stat} ${css.blood}`} title="Blutvorrat"><Droplet size={15} aria-hidden="true" />{run.vitals.blood}</span>}
        <SoundToggle className={css.sound} />
      </div>
    </header>

    {!finished && <aside className={css.side}>
      <button type="button" className={css.flee} onClick={() => setConfirmFlee(true)} disabled={busy}><Footprints size={16} aria-hidden="true" /> Fliehen</button>
      <button type="button" className={css.joker} onClick={() => setJoker(true)} disabled={busy || !run.canJoker || !showOptions} title={run.jokerUsed ? 'Joker schon eingesetzt' : 'Nur bei einer Probe oder im Kampf'}>
        <Phone size={16} aria-hidden="true" /> {run.jokerUsed ? 'Joker verbraucht' : 'Joker'}</button>
    </aside>}

    {fighting && foe.round === 0 && !beat?.system && <div className={css.fightIntro} key={node?.title} aria-hidden="true"><b>Kampf</b><span>{foe.name}{foe.count > 1 ? ` ×${foe.count}` : ''}</span></div>}
    {fighting && <div className={css.arena}>
      <div className={css.versus} aria-hidden="true"><span>Runde {Math.max(1, foe.round)}{foe.rounds ? <small> / {foe.rounds}</small> : null}</span></div>
      <div className={css.foe} data-hit={fxKind === 'strike' || undefined} data-down={fxKind === 'win' || undefined}>
        <Figure key={foe.figure} src={`/images/quests/figuren/${foe.figure}.webp`} shape={figureShape(foe.figure)} foe className={css.foeFigure} />
        {fxKind === 'strike' && <span className={css.slash} aria-hidden="true" />}
        {(fxKind === 'strike') && <span className={css.popup} data-tone="good" aria-hidden="true">−{fx?.n}</span>}
        <div className={css.foePlate}>
          <strong>{foe.name}{foe.count > 1 ? ` ×${foe.count}` : ''}</strong>
          <span className={css.foeBar} aria-label={`Gegner: ${shown.foe} von ${foe.max}`}>{Array.from({ length: foe.max }, (_, i) => <i key={i} data-on={i < shown.foe || undefined} />)}</span>
        </div>
      </div>
      <div className={css.heroPlate} data-hit={fxKind === 'hurt' || undefined}>
        <span className={css.heroName}>{hero}</span>
        <span className={css.track} data-tone="health" data-big>{Array.from({ length: HEALTH }, (_, i) => <i key={i} data-on={i < healthLeft || undefined} />)}</span>
        {fxKind === 'hurt' && <span className={css.popup} data-tone="bad" aria-hidden="true">−{fx?.n}</span>}
      </div>
    </div>}

    {!fighting && !ending && speaker && speaker !== 'Du' && <div className={css.sprite} key={speaker}><Figure src={`/images/quests/figuren/${slug(speaker)}.webp`} shape="human" /></div>}

    {lastDice?.beat.dice && !ending && <DiceBowl key={`${run.revision}-${lastDice.index}`} id={`${run.id}|${run.revision}|${lastDice.index}`} dice={lastDice.beat.dice} successes={lastDice.beat.successes ?? 0}
      verdict={verdictOf(lastDice.beat)} label={lastDice.beat.text.split(':')[0]} docked={!rolling} onSettled={() => setRolled(`${run.revision}|${lastDice.index}`)} />}

    {ending ? <Ending run={run} onLeave={onLeave} /> : <div className={css.dialog} onClick={advance} role="group" aria-live="polite" data-rolling={rolling || undefined}>
      {speaker ? <span className={css.name}>{speaker === 'Du' ? hero : speaker}</span> : beat?.system ? <span className={css.name} data-system>{beat.dice ? <><Dices size={13} aria-hidden="true" /> Probe</> : 'Die Nacht'}</span> : null}
      <p className={css.text} data-system={beat?.system || undefined} data-tone={beat?.tone}>{text.slice(0, typed)}{!done && !rolling && <span className={css.caret} />}{rolling && <span className={css.wait}>Die Würfel rollen …</span>}</p>
      {!showOptions && done && !lastBeat && <span className={css.more} aria-hidden="true">▾</span>}
      {error && <p role="alert" className={css.error}>{error}</p>}

      {showOptions && !finished && run.options.length > 0 && <div className={css.choices} data-kind={node?.kind} onClick={e => e.stopPropagation()}>
        {node?.kind !== 'scene' && run.vitals.willpower > 0 && <label className={css.will}><input type="checkbox" checked={willpower} onChange={e => setWillpower(e.target.checked)} /><Shield size={14} aria-hidden="true" /> Willenskraft einsetzen: ein Erfolg ist sicher</label>}
        <div className={css.choiceList} data-kind={node?.kind}>
          {run.options.map((o, i) => { const Icon = node?.kind === 'fight' ? tacticIcon(o.label) : null;
            return <button key={o.index} type="button" data-nav className={css.choice} disabled={!o.enabled || busy} style={{ '--i': i } as CSSProperties}
              onClick={() => void act({ type: 'choose', index: o.index, ...(willpower && node?.kind !== 'scene' ? { willpower: true } : {}) })}>
              <kbd>{i + 1}</kbd>{Icon && <Icon className={css.tactic} size={26} aria-hidden="true" />}<span className={css.choiceLabel}>{o.label}</span>
              {o.dice && <span className={css.pool} data-untrained={o.dice.untrained || undefined}><PoolDice n={o.dice.dice} untrained={o.dice.untrained} /><small>{o.dice.label}{o.dice.untrained ? ' · ungeübt' : ''}</small></span>}
              {o.bloodCost > 0 && <small className={css.cost}><Droplet size={12} aria-hidden="true" />{o.bloodCost}</small>}
            </button>; })}
        </div>
        {node?.kind !== 'scene' && <p className={css.hint}>Wie schwer es wird, verrät dir niemand.</p>}
      </div>}
    </div>}

    {confirmFlee && <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flee-title"><div className={css.modalBox}>
      <h3 id="flee-title">Abhauen?</h3><p>{node?.kind === 'fight' ? 'Mitten im Kampf kann dich ein letzter Treffer erwischen.' : 'Du verlässt den Auftrag ohne Beute.'} Den Umschlag bekommst du diese Woche nicht zurück.</p>
      <div className={css.modalRow}><button type="button" className={css.ghost} onClick={() => setConfirmFlee(false)} autoFocus>Bleiben</button><button type="button" className={css.primary} disabled={busy} onClick={() => void act({ type: 'flee' })}>Fliehen</button></div>
    </div></div>}

    {joker && <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="joker-title"><div className={css.modalBox}>
      <button type="button" className={css.close} onClick={() => setJoker(false)} aria-label="Schließen"><X size={16} /></button>
      <h3 id="joker-title">Wen rufst du an?</h3><p>Einmal pro Auftrag kannst du jemanden um Hilfe bitten. Die Probe oder der Kampf gelingt, aber du schuldest der Person einen Gefallen. Die Münze landet im Netz der Schuld.</p>
      {npcs.length ? <ul className={css.npcs}>{npcs.map(n => <li key={n.id}><button type="button" data-nav onClick={() => void act({ type: 'joker', npcId: n.id })} disabled={busy}><Phone size={14} aria-hidden="true" /> {n.title}</button></li>)}</ul>
        : <p className={css.muted}>Du kennst noch niemanden, den du anrufen könntest. Die Spielleitung muss dir erst Persönlichkeiten freigeben.</p>}
    </div></div>}

    <KeyHints mode={inputMode} hints={showOptions ? [{ keys: ['1', '2', '3'], label: 'Wählen' }, { keys: ['W'], label: 'Willenskraft' }, { keys: ['J'], label: 'Joker' }, { keys: ['F'], label: 'Fliehen' }]
      : [{ keys: ['Leertaste'], pad: 'A', label: 'Weiter' }, { keys: ['F'], label: 'Fliehen' }]} />
  </div>;
}

/** Abschluss: Stempel, Beute zählt hoch, Münzen regnen, Narben bleiben. */
function Ending({ run, onLeave }: { run: Run; onLeave: () => void }) {
  const euro = run.reward?.euroMinor ?? 0, [count, setCount] = useState(0);
  useEffect(() => {
    if (!euro) return; let raf = 0; const t0 = performance.now() + 450;
    const tick = (now: number) => { const p = Math.min(1, Math.max(0, (now - t0) / 1200)); setCount(Math.round(euro * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [euro]);
  const last = [...run.log].reverse().find(l => !l.text.startsWith('» '))?.text;
  return <div className={css.ending} data-status={run.status} role="group" aria-labelledby="end-title">
    {euro > 0 && <div className={css.coinRain} aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i % 6) * 90}ms`, '--s': `${.7 + (i % 3) * .2}` } as CSSProperties} />)}</div>}
    <p id="end-title" className={css.endStamp}>{STATUS[run.status]}</p>
    <h3 className={css.endTitle}>{run.title}</h3>
    {run.node?.kind === 'end' ? <p className={css.endText}>{run.node.lines.map(l => l.text).join(' ')}</p> : last && <p className={css.endText}>{last}</p>}
    <div className={css.loot}>
      {euro > 0 && <div className={css.lootCard} data-kind="money"><Coins size={28} aria-hidden="true" /><strong>{euros(count)}</strong><small>aufs Konto</small></div>}
      {(run.reward?.items ?? []).map(item => <div key={item} className={css.lootCard} data-kind="item"><Sparkles size={28} aria-hidden="true" /><strong>{item}</strong><small>ins Lager</small></div>)}
      {euro === 0 && !(run.reward?.items.length) && <div className={css.lootCard} data-kind="none"><Hand size={28} aria-hidden="true" /><strong>Leere Hände</strong><small>keine Beute</small></div>}
      {run.damageThisRun > 0 && <div className={css.lootCard} data-kind="scar"><Heart size={28} aria-hidden="true" /><strong>−{run.damageThisRun} Gesundheit</strong><small>bleibt bis zur Heilung</small></div>}
    </div>
    <button type="button" data-nav className={css.primary} onClick={onLeave} autoFocus>Zurück zum Schreibtisch</button>
  </div>;
}
