"use client";
/* eslint-disable @next/next/no-img-element -- Small local ware pictures, no remote images. */
import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, ImagePlus, PackagePlus, Pencil, Search, Sparkles } from 'lucide-react';
import { api } from './api-client';
import { inventoryCategories } from '@/domain/inventory';
import type { ItemFacts } from '@/server/item-facts';
import type { ManagementPayload } from '@/domain/commerce-management-intent';
import ui from './commerce-shelf.module.css';

type Status = 'draft' | 'active' | 'archived';
export type ShelfStock = { id: string; catalog_item_id: string; name: string; category?: string; custom?: boolean; unit_price_minor: number | null; quantity: number; status: Status; version: number; asset?: { thumbnailPath: string }; rules?: ItemFacts };
export type CustomWare = { id: string; name: string; category: string; description: string; unitWeightGrams: number; slotCost: number; stackLimit: number; suggestedPriceMinor: number | null; hasImage: boolean; status: string; version: number };
type Run = (payload: ManagementPayload, label: string) => Promise<boolean>;

const euro = (minor: number | null) => minor === null ? 'ohne Preis' : (minor / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const priceText = (minor: number | null) => minor ? (minor / 100).toLocaleString('de-DE', { minimumFractionDigits: minor % 100 ? 2 : 0, useGrouping: false }) : '';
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
  const [query, setQuery] = useState(''), [category, setCategory] = useState(''), [chosen, setChosen] = useState<string[]>([]);
  const [percent, setPercent] = useState('10'), [refill, setRefill] = useState('5');
  const categories = [...new Set(stock.map(row => row.category || '').filter(Boolean))].sort((x, y) => x.localeCompare(y, 'de-DE'));
  const visible = stock.filter(row => (filter === 'all' ? row.status !== 'archived' : row.status === filter) && (!category || row.category === category)
    && row.name.toLocaleLowerCase('de-DE').includes(query.trim().toLocaleLowerCase('de-DE')));
  const picked = visible.filter(row => chosen.includes(row.id) && row.status !== 'archived');
  const releasable = stock.filter(row => row.status === 'draft' && row.unit_price_minor && row.quantity > 0);
  const unpriced = stock.filter(row => row.status === 'draft' && !row.unit_price_minor).length;
  const offered = new Set(stock.map(row => row.catalog_item_id));
  const counts = { all: stock.filter(r => r.status !== 'archived').length, active: stock.filter(r => r.status === 'active').length, draft: stock.filter(r => r.status === 'draft').length, archived: stock.filter(r => r.status === 'archived').length };

  const payload = (row: ShelfStock, status: Status): ManagementPayload => ({ action: 'stock', id: row.id, merchantId, catalogItemId: row.catalog_item_id, expectedRevision: row.version, unitPriceMinor: row.unit_price_minor, quantity: row.quantity, status });
  /** Mehrere Angebote nacheinander speichern. Jeder Schritt ist ein eigener Auftrag mit Beleg; beim ersten Fehler ist Schluss. */
  async function sweep(list: ShelfStock[], change: (row: ShelfStock) => Partial<Pick<ShelfStock, 'unit_price_minor' | 'quantity' | 'status'>>, label: string, done: string) {
    if (locked || !list.length) return;
    setProgress({ done: 0, total: list.length });
    for (const [index, row] of list.entries()) {
      const next = { ...row, ...change(row) };
      if (!await run(payload(next, next.status), label + ' ' + row.name)) { setProgress(null); return; }
      setProgress({ done: index + 1, total: list.length });
    }
    setProgress(null); setChosen([]); onChanged(done);
  }
  const releaseAll = () => sweep([...releasable], () => ({ status: 'active' }), 'Freigabe', `${releasable.length} Angebote sind jetzt im Laden von ${merchantName}.`);
  const factor = Number(percent.replace(',', '.')), amount = Number(refill);
  const priceable = picked.filter(row => row.unit_price_minor);
  const reprice = (sign: 1 | -1) => sweep(priceable, row => ({ unit_price_minor: Math.max(1, Math.round(row.unit_price_minor! * (1 + sign * factor / 100))) }), 'Preis', `${priceable.length} Preise um ${percent} % ${sign > 0 ? 'erhöht' : 'gesenkt'}.`);
  /** Preis oder Bestand direkt auf der Karte ändern: Enter oder Verlassen des Feldes speichert, Escape verwirft. */
  async function quick(row: ShelfStock, field: 'price' | 'quantity', input: HTMLInputElement) {
    const before = field === 'price' ? priceText(row.unit_price_minor) : String(row.quantity), text = input.value.trim();
    if (text === before) return;
    const value = field === 'price' ? (/^\d+(?:[.,]\d{1,2})?$/.test(text) ? Math.round(Number(text.replace(',', '.')) * 100) : NaN) : /^\d+$/.test(text) ? Number(text) : NaN;
    if (!Number.isSafeInteger(value) || value > (field === 'price' ? 100_000_000 : 1_000_000) || field === 'price' && value < 1) { input.value = before; setError(field === 'price' ? 'Bitte einen Preis über 0 angeben, zum Beispiel 120 oder 12,50.' : 'Bitte einen ganzen Bestand ab 0 angeben.'); return; }
    setError('');
    const next = field === 'price' ? { ...row, unit_price_minor: value } : { ...row, quantity: value };
    if (await run(payload(next, row.status), (field === 'price' ? 'Preis ' : 'Bestand ') + row.name)) onChanged(field === 'price' ? `${row.name} kostet jetzt ${euro(value)}.` : `${row.name}: Bestand ist jetzt ${value}.`);
    else input.value = before;
  }
  const keys = (row: ShelfStock, field: 'price' | 'quantity') => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
    if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = field === 'price' ? priceText(row.unit_price_minor) : String(row.quantity); e.currentTarget.blur(); }
  };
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
    {stock.length > 0 && <div className={ui.tools}>
      <label className={ui.search}><Search size={15} aria-hidden="true" /><input value={query} aria-label="Regal durchsuchen" placeholder="Regal durchsuchen …" onChange={e => setQuery(e.target.value)} /></label>
      <label className={ui.pick}><span>Kategorie</span><select value={category} onChange={e => setCategory(e.target.value)}><option value="">Alle</option>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
      <button type="button" className={ui.plain} disabled={!visible.length} onClick={() => setChosen(picked.length === visible.length ? [] : visible.map(row => row.id))}>{picked.length && picked.length === visible.length ? 'Auswahl aufheben' : `Alle ${visible.length} auswählen`}</button>
    </div>}
    {picked.length > 0 && <div className={ui.bulk} role="group" aria-label="Ausgewählte Angebote ändern">
      <strong>{progress ? `${progress.done} von ${progress.total} gespeichert …` : `${picked.length} ausgewählt`}</strong>
      <span className={ui.bulkGroup}><label>Preis <input inputMode="decimal" value={percent} onChange={e => setPercent(e.target.value)} aria-label="Preisänderung in Prozent" /> %</label>
        <button type="button" disabled={locked || !(factor > 0 && factor <= 500) || !priceable.length} onClick={() => void reprice(1)}>Teurer</button>
        <button type="button" disabled={locked || !(factor > 0 && factor < 100) || !priceable.length} onClick={() => void reprice(-1)}>Günstiger</button></span>
      <span className={ui.bulkGroup}><label>Bestand auf <input inputMode="numeric" value={refill} onChange={e => setRefill(e.target.value)} aria-label="Neuer Bestand" /></label>
        <button type="button" disabled={locked || !/^\d+$/.test(refill) || amount > 1_000_000} onClick={() => void sweep(picked, () => ({ quantity: amount }), 'Bestand', `Bestand von ${picked.length} Angeboten auf ${amount} gesetzt.`)}>Setzen</button></span>
      <span className={ui.bulkGroup}><button type="button" disabled={locked || !picked.some(row => row.status === 'draft' && row.unit_price_minor)} onClick={() => { const list = picked.filter(row => row.status === 'draft' && row.unit_price_minor); void sweep(list, () => ({ status: 'active' }), 'Freigabe', `${list.length} Angebote sind jetzt im Laden.`); }}>Freigeben</button>
        <button type="button" disabled={locked || !picked.some(row => row.status === 'active')} onClick={() => { const list = picked.filter(row => row.status === 'active'); void sweep(list, () => ({ status: 'draft' }), 'Zurückziehen', `${list.length} Angebote sind zurückgezogen.`); }}>Zurückziehen</button></span>
    </div>}
    {error && <p role="alert" className={ui.error}>{error}</p>}
    {!visible.length ? <p className={ui.empty}>{stock.length ? 'Hier passt nichts zu Suche und Filter.' : 'Hier liegt noch nichts. Übernimm die Vorlage, such im Katalog oder leg unten eine eigene Ware an.'}</p> :
    <ul className={ui.grid}>{visible.map(row => <li key={row.id} className={ui.card} data-status={row.status}>
      <div className={ui.thumb}>{row.asset?.thumbnailPath ? <img src={row.asset.thumbnailPath} alt="" loading="lazy" /> : <span aria-hidden="true">{row.name.slice(0, 1)}</span>}
        {row.status !== 'archived' && <input type="checkbox" className={ui.tick} aria-label={row.name + ' auswählen'} checked={chosen.includes(row.id)} onChange={e => setChosen(old => e.target.checked ? [...old, row.id] : old.filter(id => id !== row.id))} />}
        {row.custom && <em className={ui.ownTag}>Eigene</em>}<b className={ui.badge}>{statusLabel[row.status]}</b></div>
      <strong title={row.name}>{row.name}</strong>
      {!!row.rules?.facts.length && <span className={ui.rules}>{row.rules.facts.slice(0, 2).map(f => f.label + ' ' + f.value).join(' · ')}</span>}
      <span className={ui.quick} key={row.version}>
        <label><span>Preis €</span><input inputMode="decimal" disabled={locked || row.status === 'archived'} defaultValue={priceText(row.unit_price_minor)} placeholder="–" aria-label={'Preis von ' + row.name} onKeyDown={keys(row, 'price')} onBlur={e => void quick(row, 'price', e.currentTarget)} /></label>
        <label><span>Bestand</span><input inputMode="numeric" disabled={locked || row.status === 'archived'} defaultValue={String(row.quantity)} aria-label={'Bestand von ' + row.name} onKeyDown={keys(row, 'quantity')} onBlur={e => void quick(row, 'quantity', e.currentTarget)} /></label>
      </span>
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
