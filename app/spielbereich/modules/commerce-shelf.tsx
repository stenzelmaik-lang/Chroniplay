"use client";
/* eslint-disable @next/next/no-img-element -- Small local ware pictures, no remote images. */
import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, ImagePlus, PackagePlus, Pencil, Sparkles } from 'lucide-react';
import { api } from './api-client';
import { inventoryCategories } from '@/domain/inventory';
import type { ManagementPayload } from '@/domain/commerce-management-intent';
import ui from './commerce-shelf.module.css';

type Status = 'draft' | 'active' | 'archived';
export type ShelfStock = { id: string; catalog_item_id: string; name: string; category?: string; custom?: boolean; unit_price_minor: number | null; quantity: number; status: Status; version: number; asset?: { thumbnailPath: string } };
export type CustomWare = { id: string; name: string; category: string; description: string; unitWeightGrams: number; slotCost: number; stackLimit: number; suggestedPriceMinor: number | null; hasImage: boolean; status: string; version: number };
type Run = (payload: ManagementPayload, label: string) => Promise<boolean>;

const euro = (minor: number | null) => minor === null ? 'ohne Preis' : (minor / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const statusLabel: Record<Status, string> = { draft: 'Entwurf', active: 'Im Laden', archived: 'Archiviert' };
const emptyWare = { id: '', expectedRevision: 0, name: '', category: 'Sonstiges', description: '', suggestedPrice: '', unitWeightGrams: '', slotCost: '1', stackLimit: '10', quantity: '3', release: true };

/** Regal der Spielleitung: alles auf einen Blick, einzeln oder gesammelt freigeben, eigene Waren mit Bild anlegen. */
export function CommerceShelf({ merchantId, merchantName, stock, wares, locked, run, onEdit, onChanged }: {
  merchantId: string; merchantName: string; stock: ShelfStock[]; wares: CustomWare[]; locked: boolean; run: Run; onEdit: (row: ShelfStock) => void; onChanged: (message: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [ware, setWare] = useState(emptyWare), [image, setImage] = useState<File | null>(null), [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const visible = stock.filter(row => filter === 'all' ? row.status !== 'archived' : row.status === filter);
  const releasable = stock.filter(row => row.status === 'draft' && row.unit_price_minor && row.quantity > 0);
  const unpriced = stock.filter(row => row.status === 'draft' && !row.unit_price_minor).length;
  const offered = new Set(stock.map(row => row.catalog_item_id));
  const counts = { all: stock.filter(r => r.status !== 'archived').length, active: stock.filter(r => r.status === 'active').length, draft: stock.filter(r => r.status === 'draft').length, archived: stock.filter(r => r.status === 'archived').length };

  const payload = (row: ShelfStock, status: Status): ManagementPayload => ({ action: 'stock', id: row.id, merchantId, catalogItemId: row.catalog_item_id, expectedRevision: row.version, unitPriceMinor: row.unit_price_minor, quantity: row.quantity, status });
  async function releaseAll() {
    if (locked || !releasable.length) return;
    const list = [...releasable]; setProgress({ done: 0, total: list.length });
    for (const [index, row] of list.entries()) {
      if (!await run(payload(row, 'active'), 'Freigabe ' + row.name)) { setProgress(null); return; }
      setProgress({ done: index + 1, total: list.length });
    }
    setProgress(null); onChanged(`${list.length} Angebote sind jetzt im Laden von ${merchantName}.`);
  }
  async function toggle(row: ShelfStock) {
    if (row.status === 'draft' && !row.unit_price_minor) { onEdit(row); return; }
    if (await run(payload(row, row.status === 'active' ? 'draft' : 'active'), row.status === 'active' ? 'Zurückziehen ' + row.name : 'Freigabe ' + row.name))
      onChanged(row.status === 'active' ? `${row.name} liegt nicht mehr im Laden.` : `${row.name} ist jetzt im Laden.`);
  }
  async function addWare(w: CustomWare, quantity: number, release: boolean) {
    return run({ action: 'stock', merchantId, catalogItemId: w.id, expectedRevision: 0, unitPriceMinor: w.suggestedPriceMinor, quantity, status: release && w.suggestedPriceMinor ? 'active' : 'draft' }, 'Eigene Ware ' + w.name);
  }
  function pick(file: File | null) {
    setImage(file); if (preview) URL.revokeObjectURL(preview); setPreview(file ? URL.createObjectURL(file) : '');
  }
  function edit(w: CustomWare) {
    setWare({ ...emptyWare, id: w.id, expectedRevision: w.version, name: w.name, category: w.category, description: w.description, suggestedPrice: w.suggestedPriceMinor ? String(w.suggestedPriceMinor / 100).replace('.', ',') : '',
      unitWeightGrams: String(w.unitWeightGrams || ''), slotCost: String(w.slotCost), stackLimit: String(w.stackLimit), release: false });
    pick(null); setPreview(w.hasImage ? `/api/commerce/wares?image=${encodeURIComponent(w.id)}&v=${w.version}` : '');
    document.getElementById('custom-ware-form')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  async function submitWare(e: React.FormEvent) {
    e.preventDefault(); if (busy || locked) return;
    setBusy(true); setError('');
    try {
      const form = new FormData();
      for (const key of ['id', 'name', 'category', 'description', 'suggestedPrice', 'unitWeightGrams', 'slotCost', 'stackLimit'] as const) form.set(key, String(ware[key]));
      form.set('expectedRevision', String(ware.expectedRevision));
      if (image) form.set('image', image);
      const saved = await api<{ id: string; revision: number }>('/api/commerce/wares', 'POST', form);
      const price = ware.suggestedPrice.trim() ? Math.round(Number(ware.suggestedPrice.replace(',', '.')) * 100) : null;
      if (!ware.id && merchantId) await addWare({ id: saved.id, name: ware.name, category: ware.category, description: ware.description, unitWeightGrams: 0, slotCost: 1, stackLimit: 1, suggestedPriceMinor: price, hasImage: !!image, status: 'active', version: 1 }, Math.max(0, Number(ware.quantity) || 0), ware.release);
      onChanged(ware.id ? `${ware.name} ist aktualisiert.` : `${ware.name} ist angelegt${merchantId ? ' und liegt im Sortiment' + (ware.release && price ? ' (im Laden)' : ' (Entwurf)') : ''}.`);
      setWare(emptyWare); pick(null);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return <div className={ui.shelf}>
    <header className={ui.head}>
      <div role="tablist" aria-label="Angebote filtern" className={ui.filters}>
        {(['all', 'active', 'draft', 'archived'] as const).map(value => <button key={value} type="button" role="tab" aria-selected={filter === value} onClick={() => setFilter(value)}>
          {value === 'all' ? 'Alle' : statusLabel[value]}<span>{counts[value]}</span></button>)}
      </div>
      <button type="button" className={ui.releaseAll} disabled={locked || !releasable.length} onClick={() => void releaseAll()}>
        <Sparkles size={15} aria-hidden="true" />{progress ? `Gebe frei … ${progress.done} von ${progress.total}` : releasable.length ? `Alle ${releasable.length} Entwürfe freigeben` : 'Alles freigegeben'}
      </button>
    </header>
    {unpriced > 0 && <p className={ui.hint}>{unpriced} Entwürfe haben noch keinen Preis. Die bleiben beim Freigeben liegen, bis du einen Preis setzt.</p>}
    {!visible.length ? <p className={ui.empty}>Hier liegt noch nichts. Übernimm die Vorlage, such im Katalog oder leg unten eine eigene Ware an.</p> :
    <ul className={ui.grid}>{visible.map(row => <li key={row.id} className={ui.card} data-status={row.status}>
      <div className={ui.thumb}>{row.asset?.thumbnailPath ? <img src={row.asset.thumbnailPath} alt="" loading="lazy" /> : <span aria-hidden="true">{row.name.slice(0, 1)}</span>}
        {row.custom && <em className={ui.ownTag}>Eigene</em>}<b className={ui.badge}>{statusLabel[row.status]}</b></div>
      <strong title={row.name}>{row.name}</strong>
      <span className={ui.meta}>{euro(row.unit_price_minor)} · {row.quantity} Stück</span>
      <div className={ui.actions}>
        <button type="button" disabled={locked || row.status === 'archived'} onClick={() => void toggle(row)} data-on={row.status === 'active' || undefined}
          title={row.status === 'draft' && !row.unit_price_minor ? 'Erst einen Preis setzen' : undefined}>
          {row.status === 'active' ? <><EyeOff size={14} aria-hidden="true" /> Zurückziehen</> : <><Eye size={14} aria-hidden="true" /> {row.unit_price_minor ? 'Freigeben' : 'Preis setzen'}</>}
        </button>
        <button type="button" aria-label={'Angebot bearbeiten: ' + row.name} disabled={locked} onClick={() => onEdit(row)}><Pencil size={14} aria-hidden="true" /></button>
      </div>
    </li>)}</ul>}

    <section id="custom-ware-form" className={ui.custom} aria-labelledby="custom-ware-title">
      <h3 id="custom-ware-title"><PackagePlus size={18} aria-hidden="true" /> {ware.id ? 'Eigene Ware bearbeiten' : 'Eigene Ware anlegen'}</h3>
      <p className={ui.hint}>Für alles, was nicht im Katalog steht: ein Unikat, eine Spezialität, ein Fundstück. Spieler sehen Bild, Name und Text im Laden.</p>
      {error && <p role="alert" className={ui.error}>{error}</p>}
      <form className={ui.wareForm} onSubmit={e => void submitWare(e)}>
        <label className={ui.drop} data-has={preview ? '' : undefined}>
          {preview ? <img src={preview} alt="Vorschau" /> : <><ImagePlus size={26} aria-hidden="true" /><span>Bild wählen<br /><small>PNG, JPG oder WebP bis 5 MB</small></span></>}
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => pick(e.target.files?.[0] ?? null)} />
        </label>
        <div className={ui.fields}>
          <label className="field"><span>Name</span><input required maxLength={200} value={ware.name} onChange={e => setWare({ ...ware, name: e.target.value })} placeholder="z. B. Versiegelter Brief des Prinzen" /></label>
          <div className={ui.row}>
            <label className="field"><span>Kategorie</span><select value={ware.category} onChange={e => setWare({ ...ware, category: e.target.value })}>{inventoryCategories.map(c => <option key={c}>{c}</option>)}</select></label>
            <label className="field"><span>Preis (€)</span><input inputMode="decimal" value={ware.suggestedPrice} onChange={e => setWare({ ...ware, suggestedPrice: e.target.value })} placeholder="z. B. 120" /></label>
          </div>
          <label className="field"><span>Text für Spieler</span><textarea maxLength={4000} value={ware.description} onChange={e => setWare({ ...ware, description: e.target.value })} placeholder="Wie sieht es aus, woher stammt es, was kann es?" /></label>
          <div className={ui.row3}>
            <label className="field"><span>Gewicht (g)</span><input inputMode="numeric" value={ware.unitWeightGrams} onChange={e => setWare({ ...ware, unitWeightGrams: e.target.value })} placeholder="0" /></label>
            <label className="field"><span>Trageplätze</span><input type="number" min={1} max={20} value={ware.slotCost} onChange={e => setWare({ ...ware, slotCost: e.target.value })} /></label>
            <label className="field"><span>Max. pro Kauf</span><input type="number" min={1} max={100000} value={ware.stackLimit} onChange={e => setWare({ ...ware, stackLimit: e.target.value })} /></label>
          </div>
          {!ware.id && merchantId && <div className={ui.row}>
            <label className="field"><span>Bestand bei {merchantName}</span><input type="number" min={0} max={1000000} value={ware.quantity} onChange={e => setWare({ ...ware, quantity: e.target.value })} /></label>
            <label className={ui.check}><input type="checkbox" checked={ware.release} onChange={e => setWare({ ...ware, release: e.target.checked })} /> Sofort in den Laden legen</label>
          </div>}
          <div className={ui.formFoot}>
            {ware.id && <button type="button" className="button" onClick={() => { setWare(emptyWare); pick(null); }}>Abbrechen</button>}
            <button className="button primary" disabled={busy || locked || !ware.name.trim()}><CheckCircle2 size={15} aria-hidden="true" /> {busy ? 'Speichere …' : ware.id ? 'Änderungen speichern' : 'Ware anlegen'}</button>
          </div>
        </div>
      </form>
      {wares.length > 0 && <div className={ui.library}>
        <h4>Deine eigenen Waren</h4>
        <ul>{wares.map(w => <li key={w.id}>
          <span className={ui.libThumb}>{w.hasImage ? <img src={`/api/commerce/wares?image=${encodeURIComponent(w.id)}&v=${w.version}`} alt="" loading="lazy" /> : w.name.slice(0, 1)}</span>
          <span className={ui.libText}><strong>{w.name}</strong><small>{w.category} · {euro(w.suggestedPriceMinor)}</small></span>
          <button type="button" className="button" disabled={locked} onClick={() => edit(w)}>Bearbeiten</button>
          {merchantId && !offered.has(w.id) && <button type="button" className="button primary" disabled={locked} onClick={() => void addWare(w, 3, true).then(ok => ok && onChanged(`${w.name} liegt jetzt bei ${merchantName}.`))}>Ins Sortiment</button>}
        </li>)}</ul>
      </div>}
    </section>
  </div>;
}
