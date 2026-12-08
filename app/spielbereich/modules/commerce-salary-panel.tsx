"use client";
import { useEffect, useState } from 'react';
import { Coins, RefreshCw } from 'lucide-react';
import { api } from './api-client';
import ui from './commerce-shelf.module.css';

type Row = { characterId: string; name: string | null; period: string; outcome: 'paid' | 'absent' | 'none'; resources: number; amountMinor: number };
type Overview = { period: string; label: string; rows: Row[]; waiting?: { characterId: string; name: string; reason: string }[]; table: { resources: number; startMinor: number; monthlyMinor: number }[]; result?: { start: number; paid: number; absent: number; none: number } };
const euro = (minor: number) => (minor / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const outcome = { paid: 'ausgezahlt', absent: 'verfallen (nicht online)', none: 'kein Gehalt' };

/** Spielleitung: Gehaltstabelle, Ergebnis des Monats, Lauf sofort anstoßen. */
export function SalaryPanel() {
  const [data, setData] = useState<Overview | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [note, setNote] = useState('');
  useEffect(() => { let live = true; void api<Overview>('/api/commerce/salaries').then(v => { if (live) setData(v); }).catch(e => { if (live) setError((e as Error).message); }); return () => { live = false; }; }, []);
  async function runNow() {
    setBusy(true); setError(''); setNote('');
    try { const v = await api<Overview>('/api/commerce/salaries', 'POST'); setData(v);
      setNote(v.result ? `Erledigt: ${v.result.start} × Startkapital, ${v.result.paid} × Gehalt, ${v.result.absent} × verfallen.` : 'Erledigt.'); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const byCharacter = new Map<string, { name: string; start?: Row; month?: Row }>();
  for (const r of data?.rows ?? []) { const e = byCharacter.get(r.characterId) ?? { name: r.name ?? 'Figur' }; if (r.period === 'start') e.start = r; else e.month = r; byCharacter.set(r.characterId, e); }
  return <div className={ui.shelf}>
    <p className={ui.hint}>Jede fertige Figur bekommt einmal ihr Startkapital. Am 1. jedes Monats folgt das Gehalt nach ihren Ressourcen, aber nur, wenn der Spieler im Monat davor mindestens einmal an einem Tag ohne Spielabend online war. Der Lauf passiert jede Nacht von selbst und zahlt nie doppelt.</p>
    {data && <table className={ui.salaryTable}><thead><tr><th>Ressourcen</th>{data.table.map(t => <th key={t.resources}>{t.resources}</th>)}</tr></thead>
      <tbody><tr><th>Startkapital</th>{data.table.map(t => <td key={t.resources}>{euro(t.startMinor)}</td>)}</tr>
        <tr><th>Gehalt / Monat</th>{data.table.map(t => <td key={t.resources}>{t.monthlyMinor ? euro(t.monthlyMinor) : '–'}</td>)}</tr></tbody></table>}
    <div className={ui.head}><strong>{data ? data.label : 'Gehalt'}</strong>
      <button type="button" className={ui.releaseAll} disabled={busy} onClick={() => void runNow()}><RefreshCw size={15} aria-hidden="true" /> {busy ? 'Prüfe …' : 'Jetzt prüfen und auszahlen'}</button></div>
    {error && <p role="alert" className={ui.error}>{error}</p>}{note && <p role="status" className={ui.hint}>{note}</p>}
    {data && (byCharacter.size ? <ul className={ui.salaryList}>{[...byCharacter.entries()].map(([id, e]) => <li key={id}>
      <Coins size={15} aria-hidden="true" /><strong>{e.name}</strong>
      <span>{e.start ? `Startkapital ${euro(e.start.amountMinor)} (Ressourcen ${e.start.resources})` : ''}</span>
      <span data-outcome={e.month?.outcome}>{e.month ? (e.month.outcome === 'paid' ? `${data.label}: ${euro(e.month.amountMinor)}` : `${data.label}: ${outcome[e.month.outcome]}`) : `${data.label}: noch offen`}</span>
    </li>)}</ul> : <p className={ui.empty}>In diesem Monat ist noch nichts gebucht.</p>)}
    {data?.waiting?.length ? <><p className={ui.hint}><strong>Noch ohne Startkapital</strong></p><ul className={ui.salaryList}>{data.waiting.map(w => <li key={w.characterId}>
      <Coins size={15} aria-hidden="true" /><strong>{w.name}</strong><span>{w.reason}</span></li>)}</ul></> : null}
  </div>;
}
