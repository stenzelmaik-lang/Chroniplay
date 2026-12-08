"use client";
import { useEffect, useRef, useState } from 'react';
import { lookSeed } from '@/domain/quests/presentation';
import { sfx } from './sfx';
import css from './stage.module.css';

type View = { ready: Promise<void>; dispose: () => void; finish: () => void };
export type Verdict = 'success' | 'fail' | 'botch';

/**
 * Würfelschale: echte, physikalisch geworfene W10 (dieselbe 3D-Schale wie am Spieltisch).
 * Die Augen stehen vorher fest (Server), die Physik inszeniert nur. Ohne WebGL oder bei reduzierter Bewegung: flache Würfel.
 * Die Schwierigkeit bleibt verborgen: Einsen sind rot, sonst zählt nur, wie viele Erfolge es waren.
 */
export function DiceBowl({ id, dice, successes, verdict, label, docked, onSettled }: { id: string; dice: number[]; successes: number; verdict: Verdict; label: string; docked: boolean; onSettled: () => void }) {
  const host = useRef<HTMLDivElement>(null), view = useRef<View | null>(null), settledRef = useRef(false);
  const [phase, setPhase] = useState<'rolling' | 'settled' | 'flat'>('rolling'), [reason, setReason] = useState('');
  const settle = useRef(onSettled);
  useEffect(() => { settle.current = onSettled; }, [onSettled]);

  useEffect(() => {
    const controller = new AbortController(), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const done = (flat: boolean) => { if (settledRef.current) return; settledRef.current = true; setPhase(flat ? 'flat' : 'settled'); if (verdict === 'botch') sfx.botch(); else if (verdict === 'success') sfx.success(); settle.current(); };
    if (reduced || dice.length > 30) { queueMicrotask(() => done(true)); return () => controller.abort(); }
    sfx.dice(dice.length);
    const h = lookSeed(id), seed = [h, lookSeed(id + 'b'), lookSeed(id + 'c'), (lookSeed(id + 'd') | 1) >>> 0];
    void (async () => {
      try {
        const { createDiceView } = await import('../spieltisch/dice-webgl.mjs');
        if (controller.signal.aborted || !host.current) return;
        const created = createDiceView(host.current, { dice, motionSeed: seed }, { signal: controller.signal, onSettled: () => done(false), onFailure: (e: Error) => { setReason(e.message); done(true); } }) as View;
        view.current = created; await created.ready;
      } catch (e) { if (!controller.signal.aborted) { setReason((e as Error).message); done(true); } }
    })();
    return () => { controller.abort(); view.current?.dispose(); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- Ein Wurf, eine Schale: neu rendern darf den Wurf nicht wiederholen.

  const skip = () => { if (phase === 'rolling') view.current?.finish(); };
  return <div className={css.bowl} data-phase={phase} data-reason={reason || undefined} data-docked={docked || undefined} data-verdict={verdict} onClick={skip} role="group" aria-label={`Würfelwurf: ${label}`}>
    <div className={css.bowlCanvas} ref={host} aria-hidden="true" />
    {phase === 'flat' && <div className={css.flatDice} aria-hidden="true">{dice.map((f, i) => <span key={i} className={css.flatDie} data-one={f === 1 || undefined} style={{ animationDelay: `${i * 70}ms` }}>{f}</span>)}</div>}
    <div className={css.bowlReadout} aria-live="polite">
      {phase === 'rolling' ? <span className={css.rolling}>Die Würfel fallen …<small>Klick: sofort zeigen</small></span> : <>
        <ol className={css.faces} aria-label="Gewürfelte Augen">{dice.map((f, i) => <li key={i} data-one={f === 1 || undefined}>{f}</li>)}</ol>
        <strong className={css.successes}><b>{successes}</b> {successes === 1 ? 'Erfolg' : 'Erfolge'}</strong>
        <span className={css.verdict}>{verdict === 'botch' ? 'Patzer!' : verdict === 'success' ? 'Geschafft' : 'Daneben'}</span>
      </>}
    </div>
  </div>;
}
