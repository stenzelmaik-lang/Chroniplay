/* eslint-disable @next/next/no-img-element -- Vorschau lädt geprüfte lokale Bilder über die eigene Middleware, kein Next-Bildserver. */
"use client";
import { assetUrl, type View } from './api';
import css from './novel.module.css';

/** Plätze der Figuren in Prozent der Bühnenbreite. Gesichter liegen oben, alle Einblendungen bleiben in der unteren Bühnenhälfte. */
function slots(n: number, akte: boolean) {
  const from = akte ? 48 : 0, span = akte ? 52 : 100;
  const base = n <= 1 ? [66] : n === 2 ? [30, 70] : n === 3 ? [20, 50, 80] : [14, 38, 62, 86];
  return base.map(x => from + (x * span) / 100);
}

export function Stage({ view, saveId, lastSpot, onSpot, disabled }: { view: View; saveId: string; lastSpot: string | null; onSpot: (id: string) => void; disabled: boolean }) {
  const st = view.stage, ex = view.mode === 'examine' ? view.examine : null;
  const bg = ex?.bg ?? st.bg, cast = ex ? [] : st.cast, pos = slots(cast.length, st.prop === 'akte');
  const anyActive = cast.some(c => c.active);
  const zoom = ex?.spots.find(s => s.id === lastSpot && s.crop);
  return <div className={css.stage} data-fx={st.fx ?? undefined} data-mode={view.mode}>
    {bg && <img key={bg} className={css.bg} src={assetUrl(bg, saveId)} alt="" />}
    {st.cut && !ex && <div className={css.cut}><img src={assetUrl(st.cut, saveId)} alt="Szenenbild" /></div>}

    <div className={css.cast}>
      {cast.map((c, i) => <figure key={c.who} className={css.figure} data-kind={c.kind} data-active={c.active || undefined} data-dim={anyActive && !c.active ? true : undefined}
        data-mask={c.mask ?? undefined} data-near={c.near || undefined} data-hero={c.isHero || undefined} style={{ left: `${pos[i]}%`, zIndex: c.active ? 5 : 2 + i }}>
        <img src={assetUrl(c.asset, saveId)} alt={c.name} />
        <figcaption>{c.name}</figcaption>
      </figure>)}
    </div>

    {st.prop === 'schluessel' && !ex && <ul className={css.keys} aria-label="Schlüssel auf dem Tisch">
      <li>Schlüssel 1</li><li>Schlüssel 2</li><li data-blue>Schlüssel 3 · blauer Ring · klemmt (Schäfers)</li>
    </ul>}
    {st.prop === 'akte' && <div className={css.akte} data-revealed={st.photo ? true : undefined} data-flip={view.mode === 'reveal' || undefined}>
      <div className={css.akteBack}><span>Foto</span><small>umgedreht</small></div>
      {st.photo && <figure className={css.akteFront}><img src={assetUrl(st.photo, saveId)} alt="Steckbrieffoto" /><figcaption>{st.photoName}</figcaption></figure>}
    </div>}

    {ex && <div className={css.spots}>{ex.spots.map((s, i) => <button key={s.id} className={css.spot} data-done={s.done || undefined} disabled={disabled}
      style={{ left: `${s.box[0]}%`, top: `${s.box[1]}%`, width: `${s.box[2]}%`, height: `${s.box[3]}%` }} onClick={() => onSpot(s.id)} aria-label={s.label} tabIndex={-1}>
      <span>{i + 1}</span></button>)}</div>}
    {zoom?.crop && bg && <figure className={css.zoom}>
      <div style={{ backgroundImage: `url(${assetUrl(bg, saveId)})`, backgroundSize: `${10000 / zoom.crop[2]}% ${10000 / zoom.crop[3]}%`,
        backgroundPosition: `${(zoom.crop[0] / (100 - zoom.crop[2])) * 100}% ${(zoom.crop[1] / (100 - zoom.crop[3])) * 100}%` }} />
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
