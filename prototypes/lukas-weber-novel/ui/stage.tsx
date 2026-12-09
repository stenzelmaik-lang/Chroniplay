/* eslint-disable @next/next/no-img-element -- Vorschau lädt geprüfte lokale Bilder über die eigene Middleware, kein Next-Bildserver. */
"use client";
import type { CSSProperties } from 'react';
import { assetUrl, type View } from './api';
import css from './novel.module.css';

type Sprite = NonNullable<View['stage']['layers']>['front'][number];

/** Plätze ohne Diorama-Angabe in Prozent der Bühnenbreite. Gesichter liegen oben, Einblendungen bleiben in der unteren Hälfte. */
function slots(n: number) { return n <= 1 ? [66] : n === 2 ? [30, 70] : n === 3 ? [20, 50, 80] : [14, 38, 62, 86]; }
const box = (b: [number, number, number, number]): CSSProperties => ({ left: `${b[0]}%`, top: `${b[1]}%`, width: `${b[2]}%`, height: `${b[3]}%` });
function spriteStyle(x: Sprite): CSSProperties {
  return { left: x.x !== undefined ? `${x.x}%` : undefined, right: x.r !== undefined ? `${x.r}%` : undefined, bottom: `${x.b}%`,
    width: x.w ? `${x.w}%` : 'auto', height: x.h ? `${x.h}%` : 'auto', opacity: x.opacity };
}

/** Diorama mit fünf Welt-Ebenen (Rückraum, Mittelgrund, Figuren, Greifbares, Sichtkante). Bedienung liegt immer darüber. */
export function Stage({ view, saveId, lastSpot, onSpot, onChoose, onReveal, disabled }: {
  view: View; saveId: string; lastSpot: string | null; disabled: boolean;
  onSpot: (id: string) => void; onChoose: (id: string) => void; onReveal: () => void;
}) {
  const st = view.stage, ex = view.mode === 'examine' ? view.examine : null;
  const bg = ex?.bg ?? st.bg, cast = st.cast, free = slots(cast.filter(c => !c.place).length);
  const anyActive = cast.some(c => c.active);
  const zoom = ex?.spots.find(s => s.id === lastSpot && (s.zoom || s.crop));
  const layer = (xs: Sprite[] | undefined, cls: string) => (xs ?? []).map((x, i) => x.plate
    ? <img key={cls + i} className={css.plate} src={assetUrl(x.asset, saveId)} alt="" style={{ clipPath: x.plate }} draggable={false} />
    : <img key={cls + i} className={css.sprite} src={assetUrl(x.asset, saveId)} alt="" style={spriteStyle(x)} draggable={false} />);
  let k = 0;
  return <div className={css.stage} data-fx={st.fx ?? undefined} data-mode={view.mode}>
    {bg && <img key={bg} className={css.bg} src={assetUrl(bg, saveId)} alt="" />}
    <div className={css.layerMid} aria-hidden="true">{layer(st.layers?.mid, 'm')}</div>

    <div className={css.cast}>
      {cast.map((c, i) => { const x = c.place?.x ?? free[k++];
        return <figure key={c.who + i} className={css.figure} data-kind={c.kind} data-active={c.active || undefined} data-dim={anyActive && !c.active ? true : undefined}
          data-mask={c.mask ?? undefined} data-near={c.near || undefined} data-hero={c.isHero || undefined} data-placed={c.place ? true : undefined}
          style={{ left: `${x}%`, zIndex: c.active ? 5 : 2 + i, ...(c.place ? { height: `${c.place.h}%`, bottom: `${c.place.b}%` } : {}) }}>
          <img src={assetUrl(c.asset, saveId)} alt={c.name} />
          <figcaption>{c.name}</figcaption>
        </figure>; })}
    </div>

    <div className={css.layerProps} aria-hidden="true">{layer(st.layers?.props, 'p')}</div>
    <div className={css.layerFront} aria-hidden="true">{layer(st.layers?.front, 'f')}</div>

    {st.prop === 'akte' && <div className={css.akte} data-revealed={st.photo ? true : undefined}>
      {view.mode === 'reveal'
        ? <button type="button" className={css.akteBack} onClick={onReveal} disabled={disabled} tabIndex={-1} aria-label={view.reveal?.hotspot?.label ?? 'Foto umdrehen'}>
            <img src={assetUrl('prop-foto-rueckseite', saveId)} alt="" /><span>Umdrehen</span></button>
        : <div className={css.akteBack}><img src={assetUrl('prop-foto-rueckseite', saveId)} alt="Foto, Rückseite oben" /></div>}
      {st.photo && <figure className={css.akteFront}><img src={assetUrl(st.photo, saveId)} alt="Steckbrieffoto" /><figcaption>{st.photoName}</figcaption></figure>}
    </div>}

    {st.cut && !ex && <div className={css.cut}><img src={assetUrl(st.cut, saveId)} alt="Nahaufnahme" /></div>}

    {view.mode === 'choice' && <div className={css.spots}>{view.options.filter(o => o.hotspot).map(o =>
      <button key={o.id} type="button" className={css.hotspot} style={box(o.hotspot!.box)} onClick={() => onChoose(o.id)} disabled={disabled} tabIndex={-1} aria-label={o.label}>
        <span>{o.hotspot!.label}</span></button>)}</div>}

    {ex && <div className={css.spots}>{ex.spots.map((s, i) => <button key={s.id} className={css.spot} data-done={s.done || undefined} disabled={disabled}
      style={box(s.box)} onClick={() => onSpot(s.id)} aria-label={s.label} tabIndex={-1}>
      <span>{i + 1}</span></button>)}</div>}
    {zoom && bg && <figure className={css.zoom}>
      {zoom.zoom ? <img src={assetUrl(zoom.zoom, saveId)} alt="" />
        : <div style={{ backgroundImage: `url(${assetUrl(bg, saveId)})`, backgroundSize: `${10000 / zoom.crop![2]}% ${10000 / zoom.crop![3]}%`,
          backgroundPosition: `${(zoom.crop![0] / (100 - zoom.crop![2])) * 100}% ${(zoom.crop![1] / (100 - zoom.crop![3])) * 100}%` }} />}
      <figcaption>Nahansicht · {zoom.label}</figcaption>
    </figure>}

    {view.mode === 'closeup' && view.closeup && <div className={css.closeup} role="dialog" aria-label={view.closeup.title}>
      {view.closeup.seal && <span className={css.seal}>{view.closeup.seal}</span>}
      <strong>{view.closeup.title}</strong>
      <ul>{view.closeup.lines.map(l => <li key={l}>{l}</li>)}</ul>
    </div>}

    {st.chapter && view.mode === 'chapter' && <div className={css.chapterCard}>
      {st.chapter.image && <img src={assetUrl(st.chapter.image, saveId)} alt="" />}
      <div><small>{st.chapter.label}</small><h2>{st.chapter.title}</h2></div>
    </div>}
    {st.caption && <p className={css.caption}>{st.caption}</p>}
  </div>;
}
