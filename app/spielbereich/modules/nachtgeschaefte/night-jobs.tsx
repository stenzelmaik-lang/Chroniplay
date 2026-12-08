"use client";
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Moon, Volume2, VolumeX, X } from 'lucide-react';
import { api } from '../api-client';
import { useHotkeys, useSpatialNav } from '../game-ui/use-game-controls';
import type { Board, BoardQuest, Run } from './types';
import { STATUS, euros, sceneSrc } from './types';
import { Envelope, WaxSeal } from './envelope';
import { Scenery } from './scenery';
import { Stage } from './stage';
import { setSound, sfx, soundOn } from './sfx';
import css from './night-jobs.module.css';
import env from './envelope.module.css';

const dateDe = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

export function SoundToggle({ className }: { className?: string }) {
  const [on, setOn] = useState(soundOn);
  return <button type="button" className={className} onClick={() => { setSound(!on); setOn(!on); }} aria-pressed={on} title={on ? 'Ton aus' : 'Ton an'}>
    {on ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}<span className={css.srOnly}>{on ? 'Ton ist an' : 'Ton ist aus'}</span></button>;
}

/** Nachtgeschäfte: Schreibtisch mit drei versiegelten Umschlägen und die Bühne, auf der sie gespielt werden. */
export function NightJobs({ activeCharacterId, onActiveCharacterChange }: { activeCharacterId: string | null; onActiveCharacterChange?: (id: string) => void }) {
  const [board, setBoard] = useState<Board | null>(null), [run, setRun] = useState<Run | null>(null), [error, setError] = useState(''), [reload, setReload] = useState(0);
  const [reading, setReading] = useState<BoardQuest | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void api<Board>('/api/quests' + (activeCharacterId ? '?characterId=' + encodeURIComponent(activeCharacterId) : '')).then(b => { if (live) { setBoard(b); setRun(b.active); setError(''); } })
      .catch(e => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [activeCharacterId, reload]);

  async function start(q: BoardQuest) {
    if (!board?.selectedCharacter) return;
    setError(''); setBusy(true);
    try { const r = await api<Run>('/api/quests', 'POST', { op: 'start', characterId: board.selectedCharacter.id, questId: q.id }); setReading(null); setRun(r); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  if (run) return <Stage key={run.id} initial={run} hero={board?.selectedCharacter?.name ?? 'Du'} npcs={board?.npcs ?? []} onLeave={() => { setRun(null); setReload(n => n + 1); }} />;
  const name = board?.selectedCharacter?.name ?? '';
  return <section className={css.desk} aria-labelledby="jobs-title">
    <div className={css.deskProps} aria-hidden="true"><span className={css.lamp} /><span className={css.map} /><span className={css.coin} style={{ '--x': '8%', '--y': '78%', '--r': '12deg' } as CSSProperties} />
      <span className={css.coin} style={{ '--x': '10.5%', '--y': '81%', '--r': '-30deg' } as CSSProperties} /><span className={css.coin} style={{ '--x': '2%', '--y': '34%', '--r': '50deg' } as CSSProperties} /><span className={css.ring} /><span className={css.smoke} /></div>
    <header className={css.head}>
      <div><p className={css.eyebrow}><Moon size={14} aria-hidden="true" /> Zwischen den Spielabenden</p>
        <h2 id="jobs-title" className={css.title}>Nachtgeschäfte</h2>
        <p className={css.lede}>Drei Umschläge liegen diese Woche für dich bereit. Was drinsteht, ist Glückssache: ein schneller Euro oder eine Nacht, die blutig endet. Du musst keinen annehmen.</p></div>
      <div className={css.headSide}>{board && <p className={css.calendar}><span>Neue Umschläge</span><strong>{dateDe(board.nextWeek)}</strong></p>}<SoundToggle className={css.sound} /></div>
    </header>
    {error && <p role="alert" className={css.error}>{error}</p>}
    {board && board.characters.length > 1 && <nav className={css.chars} aria-label="Figur wählen">{board.characters.map(c =>
      <button key={c.id} type="button" aria-pressed={board.selectedCharacter?.id === c.id} onClick={() => onActiveCharacterChange?.(c.id)}>{c.name}</button>)}</nav>}
    {!board ? <p className={css.muted}>Die Umschläge werden gebracht …</p>
      : !board.selectedCharacter ? <p className={css.muted}>{board.characters.length ? 'Wähle oben die Figur, die heute Nacht losgeht.' : 'Du brauchst eine fertige Figur, um Aufträge anzunehmen.'}</p>
        : <ol className={css.envelopes}>{board.quests.map((q, i) => <Envelope key={q.id} quest={q} forName={name} index={i} onOpen={() => { setReading(q); if (!q.run) sfx.seal(); else sfx.paper(); }} />)}</ol>}
    <p className={css.footnote}>Proben laufen über die Werte deines Charakterbogens. Fehlt dir eine Fähigkeit, wird es deutlich schwerer. Schaden bleibt bis zum nächsten Spielabend, wenn du ihn nicht heilst. Sterben kannst du hier nicht, und fliehen geht immer.</p>
    {reading && <Letter quest={reading} forName={name} busy={busy} onClose={() => setReading(null)} onAccept={() => void start(reading)} />}
  </section>;
}

/** Brief lesen: Siegel bricht, Klappe geht auf, der Brief gleitet heraus. */
function Letter({ quest, forName, busy, onClose, onAccept }: { quest: BoardQuest; forName: string; busy: boolean; onClose: () => void; onAccept: () => void }) {
  const done = !!quest.run && quest.run.status !== 'active', running = quest.run?.status === 'active';
  const [phase, setPhase] = useState<'sealed' | 'crack' | 'flap' | 'letter'>(() => quest.run || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'letter' : 'sealed');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase === 'letter') return;
    const next = { sealed: 'crack', crack: 'flap', flap: 'letter' } as const, wait = { sealed: 250, crack: 420, flap: 560 }[phase];
    const t = setTimeout(() => { setPhase(next[phase]); if (phase === 'crack') sfx.paper(); }, wait);
    return () => clearTimeout(t);
  }, [phase]);
  useSpatialNav(box, phase === 'letter');
  useHotkeys({ Escape: () => onClose(), ' ': () => setPhase('letter') }, true);
  useEffect(() => { if (phase === 'letter') box.current?.querySelector<HTMLButtonElement>('[data-primary]')?.focus(); }, [phase]);
  const look = quest.look;
  return <div className={css.reader} role="dialog" aria-modal="true" aria-labelledby="letter-title" onClick={onClose}>
    <div ref={box} className={css.readerStage} data-phase={phase} onClick={e => { e.stopPropagation(); if (phase !== 'letter') setPhase('letter'); }}>
      <div className={`${env.envelope} ${css.bigEnvelope}`} data-paper={look.paper} style={{ '--tilt': '0deg' } as CSSProperties} aria-hidden="true">
        <span className={env.paper} />
        <span className={env.flap} data-open={phase === 'flap' || phase === 'letter' || undefined}><span className={env.flapInner} /></span>
        <span className={env.sealSpot}><WaxSeal look={look} broken={phase !== 'sealed'} size={86} /></span>
      </div>
      <article className={css.letter} data-paper={look.paper}>
        <button type="button" className={css.letterClose} onClick={onClose} aria-label="Brief zurücklegen"><X size={18} /></button>
        <p className={css.letterHead}>Auftrag · {quest.kind}</p>
        <h3 id="letter-title" className={css.letterTitle}>{quest.title}</h3>
        <figure className={css.polaroid} style={{ rotate: `${(look.seed % 7) - 3}deg` }}>
          <div className={css.polaroidImg}><Scenery look={look} image={sceneSrc(quest)} still /></div>
          <figcaption>{quest.place}</figcaption><span className={css.clip} aria-hidden="true" />
        </figure>
        <p className={css.letterText}>{quest.teaser}</p>
        <p className={css.letterSign}>Kein Name, keine Fragen. Wenn du annimmst, beginnt es sofort.<br /><span>für {forName}</span></p>
        {done ? <div className={css.letterDone}><span className={env.result} data-status={quest.run!.status} style={{ position: 'static', translate: 'none' }}>{STATUS[quest.run!.status]}</span>
          {quest.run!.euroMinor > 0 && <span>{euros(quest.run!.euroMinor)} kassiert</span>}{quest.run!.items.length > 0 && <span>Beute: {quest.run!.items.join(', ')}</span>}
          <button type="button" data-nav data-primary className={css.ghost} onClick={onClose}>Zurücklegen</button></div>
          : <div className={css.letterActions}>
            <button type="button" data-nav data-primary className={css.accept} disabled={busy} onClick={onAccept}>{running ? 'Weiterspielen' : 'Auftrag annehmen'}</button>
            <button type="button" data-nav className={css.ghost} onClick={onClose}>Noch nicht</button></div>}
      </article>
    </div>
  </div>;
}
