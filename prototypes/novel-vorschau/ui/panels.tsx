"use client";
import type { View } from './api';
import css from './novel.module.css';

const kindLabel: Record<string, string> = { spur: 'Spur', gegenstand: 'Gegenstand', vorhaben: 'Vorhaben', notiz: 'Notiz', arbeitsweise: 'Arbeitsweise' };

export function Journal({ view }: { view: View }) {
  return <div className={css.panel}>
    <h2>Notizbuch</h2>
    {!view.hero && <p className={css.small}>Noch leer. Was du als Zuschauer siehst, wissen die Figuren nicht. Es kommt nicht in die Akte.</p>}
    {view.hero && !view.journal.length && <p className={css.small}>Noch keine Einträge.</p>}
    <ul className={css.journal}>{view.journal.map(j => <li key={j.id} data-kind={j.kind}><small>{kindLabel[j.kind] ?? j.kind}</small><strong>{j.title}</strong><span>{j.text}</span></li>)}</ul>
    {view.xp > 0 && <p className={css.small}>Novel-EP: {view.xp} (nur dieser Spielstand)</p>}
  </div>;
}

export function Inventory({ view }: { view: View }) {
  const items = view.inventory.filter(i => i.item?.kind !== 'journal');
  return <div className={css.panel}>
    <h2>Tasche</h2>
    <p className={css.small}>Gegenstände und Karten dieses Novel-Spielstands. Karten setzt du im Würfelfenster ihres Einsatzfensters ein, nicht hier.</p>
    {!view.hero && <p className={css.small}>Noch leer. Erst mit deiner Figur kommen ihre Sachen dazu.</p>}
    <ul className={css.journal}>{items.map(i => <li key={i.id} data-kind={i.card ? 'karte' : 'gegenstand'}>
      <small>{i.card ? 'Karte' : i.item?.kind === 'tool' ? 'Werkzeug' : 'Gegenstand'}</small>
      <strong>{i.card?.title ?? i.item?.title ?? i.id}{i.card ? (i.charges > 0 ? ' · bereit' : ' · verbraucht') : ''}</strong>
      <span>{i.card ? `${i.card.effect}. Einsatzfenster: ${i.card.window}. ${i.card.consumption}` : i.item?.text}</span>
    </li>)}</ul>
    {view.inventory.some(i => i.item?.kind === 'journal') && <p className={css.small}>Schriftstücke stehen im Notizbuch.</p>}
  </div>;
}

export function SheetPanel({ view, onFocus, busy }: { view: View; onFocus: (id: string) => void; busy: boolean }) {
  const s = view.sheet; if (!s || !view.hero) return null;
  const dots = (n: number) => '●'.repeat(n) + '○'.repeat(Math.max(0, 5 - n));
  return <div className={css.panel}>
    <h2>{view.hero.name} · Novel-Bogen</h2>
    <p className={css.small}>{s.note}</p>
    <dl className={css.vitals}><dt>Gesundheit</dt><dd>{s.health}{s.damage ? ` (${s.damage} Stufe)` : ''}</dd><dt>Blut</dt><dd>{s.blood} / {s.bloodMax}</dd><dt>Willenskraft</dt><dd>{s.willpower} / {s.willpowerMax}</dd></dl>
    <section className={css.focus} aria-labelledby="focus-h">
      <h3 id="focus-h">Schwerpunkt</h3>
      <p className={css.small}>Wie {view.hero.name} an die Sache herangeht. Vorschauregel, noch nicht mit den Hausregeln abgeglichen: wirkt wie eine V20-Spezialisierung, bei den genannten Proben zählen Zehnen doppelt.
        {s.focus.locked ? ' Schon in einem Wurf verwendet, darum jetzt fest.' : ' Wählbar, bis ein Wurf ihn nutzt.'}</p>
      <div className={css.focusOptions}>{s.focus.options.map(f => <button key={f.id} type="button" aria-pressed={s.focus.chosen === f.id} disabled={busy || (s.focus.locked && s.focus.chosen !== f.id)}
        onClick={() => onFocus(f.id)}><strong>{f.label}</strong><small>{f.text}</small></button>)}</div>
    </section>
    <h3>Attribute</h3><ul className={css.traits}>{Object.entries(s.attributes).map(([k, v]) => <li key={k}><span>{k}</span><i>{dots(v)}</i></li>)}</ul>
    <h3>Fähigkeiten</h3><ul className={css.traits}>{Object.entries(s.skills).map(([k, v]) => <li key={k}><span>{k}</span><i>{dots(v)}</i></li>)}</ul>
    <h3>Disziplinen</h3><ul className={css.traits}>{Object.entries(s.disciplines).map(([k, v]) => <li key={k}><span>{k}</span><i>{dots(v)}</i></li>)}</ul>
  </div>;
}
