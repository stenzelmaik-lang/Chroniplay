"use client";
import { useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { assetUrl, type View } from './api';
import css from './novel.module.css';

type Board = NonNullable<View['stage']['board']>;
type Card = Board['cards'][number];

/**
 * Ermittlungsakte: Karten liegen auf einer aufgeschlagenen Mappe. Bei einer Wahl mit Karten wird die Antwort
 * durch Anklicken einer Karte gegeben, durch Ziehen einer Karte auf eine andere (drag) oder durch Ablegen
 * einer Antwortkarte auf die Zielkarte (target). Tasten 1–9 wählen wie bisher; der rote Faden zeigt, was schon verbunden ist.
 */
export function BoardView({ board, view, saveId, busy, onChoose }: { board: Board; view: View; saveId: string; busy: boolean; onChoose: (id: string) => void }) {
  const live = view.mode === 'choice' ? view.options.filter(o => o.card) : [];
  const optionOf = (cardId: string) => live.find(o => o.card === cardId) ?? null;
  const numberOf = (cardId: string) => { const i = view.options.findIndex(o => o.card === cardId); return i >= 0 ? i + 1 : null; };
  const mover = board.drag ?? null; // diese Karte wird auf eine Antwort gezogen
  const target = board.target ?? null; // auf diese Karte werden Antworten gelegt
  const area = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; over: string | null } | null>(null);
  const byId = new Map(board.cards.map(c => [c.id, c]));
  /** Fadenpunkt: oben auf der Karte, wo die Nadel steckt. */
  const pinAt = (c: Card): [number, number] => [c.at[0], c.at[1] - 8];

  const draggable = (c: Card) => live.length > 0 && !busy && (mover ? c.id === mover : target ? !!optionOf(c.id) : false);
  const pick = (c: Card) => {
    if (busy || !live.length) return;
    if (mover) { const o = optionOf(c.id); if (o) onChoose(o.id); return; }
    if (target) { const o = optionOf(c.id); if (o) onChoose(o.id); return; }
    const o = optionOf(c.id); if (o) onChoose(o.id);
  };
  const pct = (e: { clientX: number; clientY: number }) => { const r = area.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100]; };
  const hit = (x: number, y: number, self: string) => {
    for (const c of board.cards) { if (c.id === self) continue; if (Math.abs(c.at[0] - x) < 9 && Math.abs(c.at[1] - y) < 13) return c.id; }
    return null;
  };
  const accepts = (overId: string | null, dragged: string) => !!overId && (mover ? !!optionOf(overId) : target ? overId === target && !!optionOf(dragged) : false);
  const down = (c: Card) => (e: RPointerEvent) => {
    if (!draggable(c)) return;
    e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ id: c.id, dx: 0, dy: 0, over: null });
    const [sx, sy] = pct(e);
    const move = (ev: PointerEvent) => { const [x, y] = pct(ev); const over = hit(x, y, c.id); setDrag({ id: c.id, dx: x - sx, dy: y - sy, over }); };
    const up = (ev: PointerEvent) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      const [x, y] = pct(ev); const over = hit(x, y, c.id); setDrag(null);
      if (Math.hypot(x - sx, y - sy) < 1.5) { // Klick statt Ziehen
        if (target) { const o = optionOf(c.id); if (o) onChoose(o.id); }
        return;
      }
      if (!accepts(over, c.id)) return;
      const o = mover ? optionOf(over!) : optionOf(c.id); if (o) onChoose(o.id);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  };

  const place = (c: Card): CSSProperties => {
    const d = drag?.id === c.id ? drag : null;
    return { left: `${c.at[0] + (d?.dx ?? 0)}%`, top: `${c.at[1] + (d?.dy ?? 0)}%`, rotate: `${d ? 0 : c.rot ?? 0}deg`, zIndex: d ? 30 : undefined };
  };
  const cardState = (c: Card) => {
    if (drag && drag.over === c.id && accepts(c.id, drag.id)) return 'drop';
    if (draggable(c)) return 'grab';
    if (live.length && (mover ? optionOf(c.id) : target ? c.id === target : optionOf(c.id))) return 'pick';
    return undefined;
  };
  const stampsOf = (id: string) => board.stamps.filter(s => s.card === id);
  const hint = !live.length ? null : mover ? `Zieh „${byId.get(mover)?.title}“ auf die passende Karte.` : target ? `Leg eine Karte neben „${byId.get(target)?.title}“.` : 'Tipp auf die Karte, die es zeigt.';

  return <div className={css.board} style={board.bg ? { backgroundImage: `url(${assetUrl(board.bg, saveId)})` } : undefined} data-photo={board.bg ? true : undefined} data-live={live.length ? true : undefined} onClick={e => { if (live.length) e.stopPropagation(); }}>
    <div ref={area} className={css.boardArea} aria-label={board.title}>
      <p className={css.boardLabel}><b>{board.title}</b>{board.ref && <span>{board.ref}</span>}</p>
      <svg className={css.boardThreads} viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        {board.links.map(l => { const a = byId.get(l.from), b = byId.get(l.to); if (!a || !b) return null;
          const [ax, ay] = pinAt(a), [bx, by] = pinAt(b), mx = (ax + bx) / 2, my = Math.max(ay, by) + 5; // Faden hängt etwas durch
          const X = (x: number) => x * 16, Y = (y: number) => y * 9;
          return <path key={l.from + l.to} d={`M${X(ax)} ${Y(ay)} Q${X(mx)} ${Y(my)} ${X(bx)} ${Y(by)}`} data-tone={l.tone ?? 'fest'} pathLength={100} />; })}
      </svg>
      {board.links.filter(l => l.label).map(l => { const a = byId.get(l.from)!, b = byId.get(l.to)!;
        return <span key={'l' + l.from + l.to} className={css.threadLabel} data-tone={l.tone ?? 'fest'} style={{ left: `${(a.at[0] + b.at[0]) / 2}%`, top: `${(a.at[1] + b.at[1]) / 2 - 2}%` }}>{l.label}</span>; })}

      {board.cards.map(c => { const n = live.length ? numberOf(c.id) : null; const st = cardState(c);
        return <button key={c.id} type="button" className={css.bcard} data-kind={c.kind} data-state={st} data-dragging={drag?.id === c.id || undefined}
          style={place(c)} onPointerDown={down(c)} onClick={() => { if (!draggable(c)) pick(c); }} disabled={busy}
          aria-label={`${c.title}: ${c.text}${n ? ` (Taste ${n})` : ''}`}>
          {c.kind !== 'notiz' && c.kind !== 'frage' && <i className={css.clip} aria-hidden="true" />}
          {c.photo && <span className={css.bphoto} style={c.crop ? cropStyle(assetUrl(c.photo, saveId)!, c.crop) : { backgroundImage: `url(${assetUrl(c.photo, saveId)})` }} />}
          <strong>{c.title}</strong><span className={css.btext}>{c.text}</span>
          {n && <kbd className={css.bkey}>{n}</kbd>}
          {stampsOf(c.id).map(s => <em key={s.text} className={css.bstamp} data-tone={s.tone ?? 'rot'}>{s.text}</em>)}
        </button>; })}
      {board.links.map(l => [l.from, l.to]).flat().filter((id, i, all) => all.indexOf(id) === i).map(id => { const c = byId.get(id)!;
        const [x, y] = pinAt(c); return <i key={'p' + id} className={css.pin} style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true" />; })}
    </div>
    {live.length > 0 && <div className={css.boardTask}>{view.prompt && <p>{view.prompt}</p>}{hint && <small>{hint}</small>}</div>}
  </div>;
}

function cropStyle(url: string, [x, y, w, h]: [number, number, number, number]): CSSProperties {
  return { backgroundImage: `url(${url})`, backgroundSize: `${10000 / w}% ${10000 / h}%`, backgroundPosition: `${(x / (100 - w)) * 100}% ${(y / (100 - h)) * 100}%` };
}
