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

/**
 * Kamera wie im Film: Bei einer Gesprächszeile fährt sie auf die sprechende Figur (Ursprung an ihrem Platz, Gesicht oben),
 * bei Erzählung bleibt sie weit, bei Wahl und Untersuchung zieht sie zurück. Skalierung um einen Punkt im Bild zeigt nie Ränder.
 */
export function shotFor(view: View): { x: number; y: number; scale: number; name: string } {
  const cast = view.stage.cast, free = slots(cast.filter(c => !c.place).length);
  let k = 0;
  const xs = cast.map(c => c.place?.x ?? free[k++]);
  const i = cast.findIndex(c => c.active);
  if (view.stage.cut) return { x: 50, y: 50, scale: 1, name: 'insert' };
  if (view.mode === 'line' && i >= 0) {
    const c = cast[i], top = c.place ? 100 - (c.place.b + c.place.h) : 8, faceY = Math.max(10, Math.min(60, top + (c.place?.h ?? 90) * 0.18));
    return { x: Math.max(12, Math.min(88, xs[i])), y: faceY, scale: 1.24, name: 'nah' };
  }
  if (view.mode === 'line' && view.speaker?.isHero) return { x: 50, y: 40, scale: 1.08, name: 'halbnah' };
  if (view.mode === 'line') return { x: 50, y: 45, scale: 1.04, name: 'weit' };
  if (view.mode === 'choice' && i < 0 && cast.length === 1) return { x: xs[0], y: 30, scale: 1.1, name: 'halbnah' };
  if (view.mode === 'reveal' && view.reveal?.hotspot) { const h = view.reveal.hotspot.box; return { x: h[0] + h[2] / 2, y: h[1] + h[3] / 2, scale: 1.3, name: 'detail' }; }
  return { x: 50, y: 50, scale: 1, name: 'total' };
}

/** Diorama mit fünf Welt-Ebenen (Rückraum, Mittelgrund, Figuren, Greifbares, Sichtkante) hinter einer Kamera. Bedienung liegt darüber. */
export function Stage({ view, saveId, lastSpot, onSpot, onChoose, onReveal, onPoster, posterBig, disabled }: {
  view: View; saveId: string; lastSpot: string | null; disabled: boolean; posterBig: boolean;
  onSpot: (id: string) => void; onChoose: (id: string) => void; onReveal: () => void; onPoster: () => void;
}) {
  const st = view.stage, ex = view.mode === 'examine' ? view.examine : null;
  const bg = ex?.bg ?? st.bg, cast = st.cast, free = slots(cast.filter(c => !c.place).length);
  const anyActive = cast.some(c => c.active);
  const zoom = ex?.spots.find(s => s.id === lastSpot && (s.zoom || s.crop));
  const shot = shotFor(view);
  const layer = (xs: Sprite[] | undefined, cls: string) => (xs ?? []).map((x, i) => x.plate
    ? <img key={cls + i} className={css.plate} src={assetUrl(x.asset, saveId)} alt="" style={{ clipPath: x.plate, transform: x.transform, maskImage: x.mask, WebkitMaskImage: x.mask }} draggable={false} />
    : <img key={cls + i} className={css.sprite} src={assetUrl(x.asset, saveId)} alt="" style={spriteStyle(x)} draggable={false} />);
  let k = 0;
  return <div className={css.stage} data-fx={st.fx ?? undefined} data-mode={view.mode} data-shot={shot.name}>
    <div className={css.camera} style={{ transformOrigin: `${shot.x}% ${shot.y}%`, transform: `scale(${shot.scale})` }}>
      <div className={css.world}>
        {bg ? <img key={bg} className={css.bg} src={assetUrl(bg, saveId)} alt="" /> : <div className={css.bgEmpty} />}
        <div className={css.layerMid} aria-hidden="true">{layer(st.layers?.mid, 'm')}</div>
        <div className={css.cast}>
          {cast.map((c, i) => { const x = c.place?.x ?? free[k++];
            return <figure key={c.who + i} className={css.figure} data-kind={c.kind} data-active={c.active || undefined} data-dim={anyActive && !c.active ? true : undefined}
              data-mask={c.mask ?? undefined} data-near={c.near || undefined} data-hero={c.isHero || undefined} data-placed={c.place ? true : undefined}
              style={{ left: `${x}%`, zIndex: c.active ? 5 : 2 + i, ...(c.place ? { height: `${c.place.h}%`, bottom: `${c.place.b}%` } : {}) }}>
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

    {view.mode === 'closeup' && view.closeup && <div className={css.closeup} role="dialog" aria-label={view.closeup.title}>
      {view.closeup.seal && <span className={css.seal}>{view.closeup.seal}</span>}
      <strong>{view.closeup.title}</strong>
      <ul>{view.closeup.lines.map(l => <li key={l}>{l}</li>)}</ul>
    </div>}
    <div className={css.grade} aria-hidden="true" />
  </div>;
}
