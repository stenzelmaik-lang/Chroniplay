/* eslint-disable @next/next/no-img-element -- Vorschau lädt geprüfte lokale Bilder über die eigene Middleware, kein Next-Bildserver. */
"use client";
import type { CSSProperties } from 'react';
import { assetUrl, type View } from './api';
import { Poster } from './poster';
import css from './novel.module.css';

type Sprite = NonNullable<View['stage']['layers']>['front'][number];

/** Plätze ohne Diorama-Angabe in Prozent der Bühnenbreite. */
function slots(n: number) { return n <= 1 ? [66] : n === 2 ? [30, 70] : n === 3 ? [20, 50, 80] : [14, 38, 62, 86]; }
const box = (b: [number, number, number, number]): CSSProperties => ({ left: `${b[0]}%`, top: `${b[1]}%`, width: `${b[2]}%`, height: `${b[3]}%` });
function spriteStyle(x: Sprite): CSSProperties {
  return { left: x.x !== undefined ? `${x.x}%` : undefined, right: x.r !== undefined ? `${x.r}%` : undefined, bottom: `${x.b}%`,
    width: x.w ? `${x.w}%` : 'auto', height: x.h ? `${x.h}%` : 'auto', opacity: x.opacity, transform: x.transform };
}

/** Oberste Kante, die ein Kopf erreichen darf: Kinobalken (7 %) plus Bildatmen der Welt plus etwas Luft. */
const HEAD_LINE = 10;
/** Kopfoberkante ohne Kamera (in % von oben). Platzierte Figuren werden notfalls verkleinert, damit der Kopf unter dem Balken bleibt. */
const SAFE_TOP = 12;
type Cast = View['stage']['cast'];
type Spot = { x: number; top: number; h: number; b: number };

/**
 * Plätze und Größen aller Figuren. Freie Figuren bekommen die Plätze, die am weitesten von den platzierten entfernt sind,
 * damit niemand in jemand anderem steht. Reihenfolge bleibt von links nach rechts.
 */
export function layout(cast: Cast): Spot[] {
  const placedX = cast.filter(c => c.place).map(c => c.place!.x);
  const free = cast.filter(c => !c.place).length;
  let pool = slots(cast.length);
  for (const x of placedX) { if (pool.length <= free) break; let bi = 0; pool.forEach((p, i) => { if (Math.abs(p - x) < Math.abs(pool[bi] - x)) bi = i; }); pool = pool.filter((_, i) => i !== bi); }
  if (placedX.length && pool.length === free) pool = pool.map(p => { const near = placedX.find(x => Math.abs(x - p) < 22); return near === undefined ? p : Math.max(12, Math.min(88, p + (p < near ? -1 : 1) * (22 - Math.abs(near - p)))); });
  let k = 0;
  return cast.map(c => {
    if (c.place) { const h = Math.min(c.place.h, 100 - SAFE_TOP - c.place.b); return { x: c.place.x, h, b: c.place.b, top: 100 - h - c.place.b }; }
    const x = pool[k++] ?? 50;
    if (c.near) return { x, h: 112, b: -26, top: 14 };
    if (c.kind === 'card') return { x, h: 78, b: 6, top: 16 };
    if (c.mask === 'counter') return { x, h: 60, b: 13, top: 27 };
    return { x, h: 86, b: 0, top: 14 };
  });
}

/** Größte Vergrößerung um (x, y0), bei der kein Kopf unter den Kinobalken rutscht. */
function fit(y0: number, want: number, tops: number[]) {
  let s = want;
  for (const t of tops) if (y0 > t) s = Math.min(s, (y0 - HEAD_LINE) / (y0 - t));
  return Math.max(1, s);
}

/**
 * Kamera wie im Film: Bei einer Gesprächszeile fährt sie auf die sprechende Figur (Ursprung an ihrem Gesicht),
 * bei Erzählung bleibt sie weit, bei Wahl und Untersuchung zieht sie zurück. Die Vergrößerung wird so begrenzt, dass alle Köpfe im Bild bleiben.
 */
export function shotFor(view: View): { x: number; y: number; scale: number; name: string } {
  const cast = view.stage.cast, L = layout(cast), tops = L.map(l => l.top);
  const i = cast.findIndex(c => c.active);
  if (view.stage.cut) return { x: 50, y: 50, scale: 1, name: 'insert' };
  if (view.mode === 'line' && i >= 0) {
    const l = L[i], y = Math.max(20, Math.min(60, l.top + l.h * 0.2)), x = Math.max(14, Math.min(86, l.x));
    return { x, y, scale: fit(y, 1.22, tops), name: 'nah' };
  }
  if (view.mode === 'line' && view.speaker?.isHero) return { x: 50, y: 40, scale: fit(40, 1.08, tops), name: 'halbnah' };
  if (view.mode === 'line') return { x: 50, y: 45, scale: fit(45, 1.04, tops), name: 'weit' };
  if (view.mode === 'choice' && i < 0 && cast.length === 1) return { x: L[0].x, y: 32, scale: fit(32, 1.1, tops), name: 'halbnah' };
  if (view.mode === 'reveal' && view.reveal?.hotspot) { const h = view.reveal.hotspot.box; return { x: h[0] + h[2] / 2, y: h[1] + h[3] / 2, scale: 1.3, name: 'detail' }; }
  return { x: 50, y: 50, scale: 1, name: 'total' };
}

/** Diorama mit fünf Welt-Ebenen (Rückraum, Mittelgrund, Figuren, Greifbares, Sichtkante) hinter einer Kamera. Bedienung liegt darüber. */
export function Stage({ view, saveId, lastSpot, onSpot, onChoose, onReveal, onPoster, posterBig, disabled }: {
  view: View; saveId: string; lastSpot: string | null; disabled: boolean; posterBig: boolean;
  onSpot: (id: string) => void; onChoose: (id: string) => void; onReveal: () => void; onPoster: () => void;
}) {
  const st = view.stage, ex = view.mode === 'examine' ? view.examine : null;
  const bg = ex?.bg ?? st.bg, cast = st.cast, spots = layout(cast);
  const anyActive = cast.some(c => c.active);
  const zoom = ex?.spots.find(s => s.id === lastSpot && (s.zoom || s.crop));
  const shot = shotFor(view);
  const layer = (xs: Sprite[] | undefined, cls: string) => (xs ?? []).map((x, i) => x.plate
    ? <img key={cls + i} className={css.plate} src={assetUrl(x.asset, saveId)} alt="" style={{ clipPath: x.plate, transform: x.transform, maskImage: x.mask, WebkitMaskImage: x.mask }} draggable={false} />
    : <img key={cls + i} className={css.sprite} src={assetUrl(x.asset, saveId)} alt="" style={spriteStyle(x)} draggable={false} />);
  return <div className={css.stage} data-fx={st.fx ?? undefined} data-mode={view.mode} data-shot={shot.name}>
    <div className={css.camera} style={{ transformOrigin: `${shot.x}% ${shot.y}%`, transform: `scale(${shot.scale})` }}>
      <div className={css.world}>
        {bg ? <img key={bg} className={css.bg} src={assetUrl(bg, saveId)} alt="" /> : <div className={css.bgEmpty} />}
        <div className={css.layerMid} aria-hidden="true">{layer(st.layers?.mid, 'm')}</div>
        <div className={css.cast}>
          {cast.map((c, i) => { const l = spots[i];
            return <figure key={c.who + i} className={css.figure} data-kind={c.kind} data-active={c.active || undefined} data-dim={anyActive && !c.active ? true : undefined}
              data-mask={c.mask ?? undefined} data-near={c.near || undefined} data-hero={c.isHero || undefined} data-placed={c.place ? true : undefined}
              style={{ left: `${l.x}%`, zIndex: c.active ? 5 : 2 + i, height: `${l.h}%`, bottom: `${l.b}%` }}>
              <img key={c.asset} src={assetUrl(c.asset, saveId)} alt={c.name} />
            </figure>; })}
        </div>
        <div className={css.layerProps} aria-hidden="true">{layer(st.layers?.props, 'p')}</div>
        <div className={css.layerFront} aria-hidden="true">{layer(st.layers?.front, 'f')}</div>
      </div>
      {view.mode === 'choice' && <div className={css.spots}>{view.options.filter(o => o.hotspot).map(o =>
        <button key={o.id} type="button" className={css.hotspot} style={box(o.hotspot!.box)} onClick={() => onChoose(o.id)} disabled={disabled} tabIndex={-1} aria-label={o.label}>
          <i aria-hidden="true" /><span>{o.hotspot!.label}</span></button>)}</div>}

      {view.mode === 'reveal' && view.reveal?.hotspot && <div className={css.spots}>
        <button type="button" className={css.hotspot} data-strong style={box(view.reveal.hotspot.box)} onClick={onReveal} disabled={disabled} tabIndex={-1} aria-label={view.reveal.hotspot.label}>
          <i aria-hidden="true" /><span>{view.reveal.hotspot.label}</span></button></div>}

      {ex && <div className={css.spots}>{ex.spots.map((s, i) => <button key={s.id} className={css.spot} data-done={s.done || undefined} disabled={disabled}
        style={box(s.box)} onClick={() => onSpot(s.id)} aria-label={s.label} tabIndex={-1}>
        <i aria-hidden="true" /><span><b>{i + 1}</b> {s.label}</span></button>)}</div>}
    </div>

    {st.cut && !ex && <div className={css.cut} key={st.cut}><img src={assetUrl(st.cut, saveId)} alt="Nahaufnahme" /></div>}

    {zoom && bg && <figure className={css.zoom} key={zoom.id}>
      {zoom.zoom ? <img src={assetUrl(zoom.zoom, saveId)} alt="" />
        : <div style={{ backgroundImage: `url(${assetUrl(bg, saveId)})`, backgroundSize: `${10000 / zoom.crop![2]}% ${10000 / zoom.crop![3]}%`,
          backgroundPosition: `${(zoom.crop![0] / (100 - zoom.crop![2])) * 100}% ${(zoom.crop![1] / (100 - zoom.crop![3])) * 100}%` }} />}
      <figcaption>{zoom.label}</figcaption>
    </figure>}

    {st.poster && view.mode !== 'end' && <Poster poster={st.poster} saveId={saveId} big={posterBig} onToggle={onPoster} />}

    {view.mode === 'closeup' && view.closeup && !view.closeup.doc && <div className={css.closeup} role="dialog" aria-label={view.closeup.title} data-doc={view.closeup.lines.length > 4 ? '' : undefined} tabIndex={-1}>
      {view.closeup.seal && <span className={css.seal}>{view.closeup.seal}</span>}
      <strong>{view.closeup.title}</strong>
      <ul>{view.closeup.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </div>}
    <div className={css.grade} aria-hidden="true" />
  </div>;
}
