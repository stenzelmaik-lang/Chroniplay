"use client";
/* eslint-disable @next/next/no-img-element -- Lokale Immobilienbilder. */
import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { api } from './api-client';
import ui from './estate.module.css';
import { ESTATE_KIND_LABEL, ESTATE_TIER_LABEL, type EstateKind } from '@/domain/estate';

type Property = { id: string; title: string; kind: EstateKind; place: string; tier: number; image?: string; status: 'draft' | 'active' | 'archived'; rentMinor: number | null; priceMinor: number | null; revision: number;
  holder: { characterName: string; kind: 'rent' | 'own'; overdue: boolean } | null };
const toEuro = (minor: number | null) => minor === null ? '' : String(minor / 100);
const toMinor = (text: string) => { const t = text.trim().replace(/\./g, '').replace(',', '.'); if (!t) return null; const n = Math.round(Number(t) * 100); return Number.isSafeInteger(n) && n > 0 ? n : NaN; };

/** Spielleitung: Objekte des Maklers freigeben, Preise anpassen, sehen wer wo wohnt. */
export function EstateManager() {
  const [items, setItems] = useState<Property[] | null>(null), [draft, setDraft] = useState<Record<string, { rent: string; price: string }>>({});
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [note, setNote] = useState('');
  useEffect(() => { let live = true; void api<{ properties: Property[] }>('/api/estate?verwalten=1').then(v => { if (live) setItems(v.properties); }).catch(e => { if (live) setError((e as Error).message); }); return () => { live = false; }; }, []);
  const values = (p: Property) => draft[p.id] ?? { rent: toEuro(p.rentMinor), price: toEuro(p.priceMinor) };
  async function save(p: Property, status: Property['status']) {
    const v = values(p), rentMinor = toMinor(v.rent), priceMinor = toMinor(v.price);
    if (Number.isNaN(rentMinor) || Number.isNaN(priceMinor)) { setError(`${p.title}: Bitte gültige Beträge eingeben.`); return false; }
    setBusy(p.id); setError('');
    try { const r = await api<{ properties: Property[] }>('/api/estate', 'POST', { action: 'offer', propertyId: p.id, status, rentMinor, priceMinor, expectedRevision: p.revision });
      setItems(r.properties); setDraft(d => { const n = { ...d }; delete n[p.id]; return n; }); return true; }
    catch (e) { setError(`${p.title}: ${(e as Error).message}`); return false; } finally { setBusy(''); }
  }
  async function releaseAll() {
    let count = 0;
    for (const p of items ?? []) if (p.status !== 'active' && (p.rentMinor || p.priceMinor)) { if (await save(p, 'active')) count++; else break; }
    setNote(`${count} Objekte freigegeben.`);
  }
  if (!items) return <p className={ui.muted}>{error || 'Wird geladen …'}</p>;
  const active = items.filter(p => p.status === 'active').length;
  return <div className={ui.manage}>
    <p className={ui.muted}>Der Makler bietet Wohnungen, Häuser, Lager und Luxusobjekte an. Leere Miete heißt: nur zu kaufen, leerer Kaufpreis: nur zu mieten. Die Miete wird am 1. jedes Monats nach dem Gehalt abgebucht. Reicht das Geld nicht, siehst du hier einen Rückstand.</p>
    <div className={ui.manageHead}><strong>{active} von {items.length} Objekten im Fenster</strong>
      <button type="button" className="button primary" disabled={!!busy || active === items.length} onClick={() => void releaseAll()}>Alle {items.length - active} übrigen freigeben</button></div>
    {error && <p role="alert" className={ui.error}>{error}</p>}{note && <p role="status" className={ui.ok}>{note}</p>}
    {items.map(p => { const v = values(p); return <div key={p.id} className={ui.manageRow} data-status={p.status}>
      {p.image ? <img className={ui.holdingPic} src={p.image} alt="" loading="lazy" /> : <span className={`${ui.holdingPic} ${ui.noPicture}`}><Building2 size={18} aria-hidden="true" /></span>}
      <div><strong>{p.title}</strong><small>{ESTATE_KIND_LABEL[p.kind]} · {p.place} · {ESTATE_TIER_LABEL[p.tier]}{p.holder ? ` · ${p.holder.kind === 'rent' ? 'vermietet an' : 'gehört'} ${p.holder.characterName}${p.holder.overdue ? ' (Rückstand!)' : ''}` : ''}</small></div>
      <label><small>Miete €/Monat</small><input inputMode="decimal" value={v.rent} onChange={e => setDraft(d => ({ ...d, [p.id]: { ...v, rent: e.target.value } }))} placeholder="nur Kauf" /></label>
      <label><small>Kaufpreis €</small><input inputMode="decimal" value={v.price} onChange={e => setDraft(d => ({ ...d, [p.id]: { ...v, price: e.target.value } }))} placeholder="nur Miete" /></label>
      <span className={ui.confirm}>
        {draft[p.id] && <button type="button" className="button" disabled={!!busy} onClick={() => void save(p, p.status)}>Speichern</button>}
        <button type="button" className={p.status === 'active' ? 'button' : 'button primary'} disabled={!!busy} onClick={() => void save(p, p.status === 'active' ? 'draft' : 'active')}>{p.status === 'active' ? 'Zurückziehen' : 'Freigeben'}</button>
      </span>
    </div>; })}
  </div>;
}
