"use client";
/* eslint-disable @next/next/no-img-element -- Lokale Immobilienbilder. */
import { useEffect, useState } from 'react';
import { ArrowLeft, BedDouble, Building2, Home, KeyRound, MapPin, Ruler } from 'lucide-react';
import { api } from './api-client';
import ui from './estate.module.css';
import { ESTATE_KIND_LABEL, ESTATE_TIER_LABEL, type EstateKind } from '@/domain/estate';

type Listing = { id: string; title: string; kind: EstateKind; place: string; description: string; rooms: number; areaSqm: number; tier: number; rentMinor: number | null; priceMinor: number | null; image?: string; revision: number; available: boolean };
type Holding = { id: string; propertyId: string; title: string; place: string; image?: string; kind: 'rent' | 'own'; monthlyMinor: number; priceMinor: number; overdue: boolean; startedAt: string; revision: number; buybackMinor: number };
type Market = { listings: Listing[]; holdings: Holding[] };
const euros = (minor: number) => (minor / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const newId = () => crypto.randomUUID();

function Picture({ src, title, className }: { src?: string; title: string; className?: string }) {
  return src ? <img className={className} src={src} alt="" loading="lazy" decoding="async" /> : <span className={`${className ?? ''} ${ui.noPicture}`} aria-hidden="true"><Building2 size={36} /><small>{title}</small></span>;
}

/** Wohnsitze und Eigentum einer Figur (Konto-Seite) oder das Büro des Maklers (Händlerbereich). */
export function EstateOffice({ mode, characterId, balanceMinor, onBack, onChanged }: { mode: 'office' | 'holdings'; characterId: string | null; balanceMinor: number | null; onBack?: () => void; onChanged?: () => void }) {
  const [data, setData] = useState<Market | null>(null), [revision, setRevision] = useState(0), [selected, setSelected] = useState(''), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [kind, setKind] = useState(''), [confirm, setConfirm] = useState<{ action: 'rent' | 'buy' | 'end'; id: string; requestId: string } | null>(null);
  useEffect(() => {
    let live = true;
    void api<Market>('/api/estate' + (characterId ? '?characterId=' + encodeURIComponent(characterId) : '')).then(v => { if (live) setData(v); }).catch(e => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [characterId, revision]);
  async function act(body: Record<string, unknown>, done: string) {
    setBusy(true); setError(''); setMessage('');
    try { await api('/api/estate', 'POST', body); setMessage(done); setConfirm(null); setSelected(''); setRevision(n => n + 1); onChanged?.(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const holdings = data?.holdings ?? [];
  const holdingList = holdings.length ? <ul className={ui.holdings}>{holdings.map(h => <li key={h.id} data-overdue={h.overdue || undefined}>
    <Picture src={h.image} title={h.title} className={ui.holdingPic} />
    <div><strong>{h.title}</strong><small><MapPin size={12} aria-hidden="true" /> {h.place} · {h.kind === 'rent' ? `Miete ${euros(h.monthlyMinor)} im Monat` : `Eigentum, gekauft für ${euros(h.priceMinor)}`}</small>
      {h.overdue && <small className={ui.warn}>Mietrückstand: Die letzte Miete konnte nicht abgebucht werden.</small>}</div>
    {confirm?.id === h.id ? <span className={ui.confirm}><button type="button" className="button" disabled={busy} onClick={() => setConfirm(null)}>Abbrechen</button>
      <button type="button" className="button primary" disabled={busy} onClick={() => void act({ action: 'end', holdingId: h.id, expectedRevision: h.revision, clientRequestId: confirm.requestId }, h.kind === 'rent' ? 'Mietvertrag gekündigt.' : `Verkauft. ${euros(h.buybackMinor)} sind auf deinem Konto.`)}>{h.kind === 'rent' ? 'Ja, kündigen' : `Für ${euros(h.buybackMinor)} verkaufen`}</button></span>
      : <button type="button" className="button" disabled={busy} onClick={() => setConfirm({ action: 'end', id: h.id, requestId: newId() })}>{h.kind === 'rent' ? 'Kündigen' : 'Verkaufen'}</button>}
  </li>)}</ul> : null;

  if (mode === 'holdings') return <section className={ui.panel} data-room-panel><h2><Home size={18} aria-hidden="true" /> Wohnsitz und Eigentum</h2>
    {error && <p role="alert" className={ui.error}>{error}</p>}{message && <p role="status" className={ui.ok}>{message}</p>}
    {!data ? <p className={ui.muted}>Wird geladen …</p> : holdingList ?? <p className={ui.muted}>Noch kein Wohnsitz. Beim Makler im Händlerbereich kannst du mieten oder kaufen.</p>}
    {holdings.length > 0 && <p className={ui.muted}>Die Miete wird am 1. jedes Monats abgebucht, nach dem Gehalt. Eine Kündigung gilt sofort, bezahlte Miete wird nicht erstattet. Beim Verkauf zahlt der Makler 70 % des Kaufpreises.</p>}
  </section>;

  const kinds = [...new Set(data?.listings.map(l => l.kind) ?? [])];
  const listings = (data?.listings ?? []).filter(l => !kind || l.kind === kind);
  const pick = data?.listings.find(l => l.id === selected);
  return <section className={ui.office} aria-labelledby="estate-title">
    <header className={ui.officeHead} data-room-panel data-ornate>
      {onBack && <button type="button" className={ui.back} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Kontakte</button>}
      <div><p className={ui.eyebrow}>Makler · Wohnen und Eigentum</p><h2 id="estate-title">Van Laak Immobilien</h2><blockquote>„Jeder braucht einen Ort, an dem er den Tag verschläft. Wie viel darf er kosten?“</blockquote></div>
      <div className={ui.purse}><span>Dein Geld</span><strong>{balanceMinor === null ? 'kein Konto' : euros(balanceMinor)}</strong></div>
    </header>
    {error && <p role="alert" className={ui.error}>{error}</p>}{message && <p role="status" className={ui.ok}>{message}</p>}
    {holdingList && <div className={ui.panel} data-room-panel><h3>Deine Verträge</h3>{holdingList}</div>}
    {kinds.length > 1 && <nav className={ui.filters} role="group" aria-label="Art"><button type="button" aria-pressed={!kind} onClick={() => setKind('')}>Alle</button>{kinds.map(k => <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{ESTATE_KIND_LABEL[k]}</button>)}</nav>}
    {!data ? <p className={ui.muted}>Exposés werden geladen …</p> : !data.listings.length ? <p className={ui.muted}>Der Makler hat gerade keine Objekte im Fenster.</p> :
      <div className={ui.grid}>{listings.map(l => <button type="button" data-nav key={l.id} className={ui.card} aria-pressed={selected === l.id} data-taken={!l.available || undefined} onClick={() => { setSelected(l.id); setConfirm(null); }}>
        <Picture src={l.image} title={ESTATE_KIND_LABEL[l.kind]} className={ui.cardPic} />
        <span className={ui.tier} data-tier={l.tier}>{ESTATE_TIER_LABEL[l.tier]}</span>
        {!l.available && <span className={ui.taken}>Vergeben</span>}
        <span className={ui.cardText}><strong>{l.title}</strong><small>{l.place} · {l.rooms} {l.rooms === 1 ? 'Raum' : 'Räume'} · {l.areaSqm} m²</small>
          <b>{l.rentMinor ? `${euros(l.rentMinor)} / Monat` : ''}{l.rentMinor && l.priceMinor ? ' · ' : ''}{l.priceMinor ? `Kauf ${euros(l.priceMinor)}` : ''}</b></span>
      </button>)}</div>}
    {pick && <aside className={ui.expose} data-room-panel aria-live="polite">
      <Picture src={pick.image} title={pick.title} className={ui.exposePic} />
      <div className={ui.exposeText}>
        <p className={ui.eyebrow}>{ESTATE_KIND_LABEL[pick.kind]} · {ESTATE_TIER_LABEL[pick.tier]}</p><h3>{pick.title}</h3>
        <p className={ui.facts}><span><MapPin size={14} aria-hidden="true" />{pick.place}</span><span><BedDouble size={14} aria-hidden="true" />{pick.rooms} {pick.rooms === 1 ? 'Raum' : 'Räume'}</span><span><Ruler size={14} aria-hidden="true" />{pick.areaSqm} m²</span></p>
        <p>{pick.description}</p>
        {!pick.available ? <p className={ui.warn}>Dieses Objekt ist gerade vergeben.</p> : !characterId ? <p className={ui.muted}>Wähle oben deinen Charakter.</p> : <div className={ui.deals}>
          {(['rent', 'buy'] as const).map(action => { const amount = action === 'rent' ? pick.rentMinor : pick.priceMinor; if (!amount) return null;
            const short = balanceMinor === null ? null : amount - balanceMinor;
            return <div key={action} className={ui.deal}><span>{action === 'rent' ? 'Mieten' : 'Kaufen'}</span><strong>{euros(amount)}{action === 'rent' ? ' / Monat' : ''}</strong>
              {confirm?.id === pick.id && confirm.action === action ? <span className={ui.confirm}><button type="button" className="button" disabled={busy} onClick={() => setConfirm(null)}>Abbrechen</button>
                <button type="button" className="button primary" disabled={busy} onClick={() => void act({ action, characterId, propertyId: pick.id, expectedRevision: pick.revision, clientRequestId: confirm.requestId }, action === 'rent' ? `Mietvertrag unterschrieben. Die erste Miete von ${euros(amount)} ist bezahlt.` : `Gekauft. ${pick.title} gehört jetzt dir.`)}><KeyRound size={15} aria-hidden="true" />{busy ? 'Wird gebucht …' : 'Unterschreiben'}</button></span>
                : <button type="button" className="button primary" disabled={busy || balanceMinor === null || (short ?? 0) > 0} onClick={() => setConfirm({ action, id: pick.id, requestId: newId() })}>{action === 'rent' ? 'Mietvertrag aufsetzen' : 'Kaufvertrag aufsetzen'}</button>}
              <small>{balanceMinor === null ? 'Ohne Konto kein Vertrag.' : (short ?? 0) > 0 ? `Dir fehlen ${euros(short!)}.` : action === 'rent' ? 'Die erste Miete wird sofort fällig, danach am 1. jedes Monats.' : 'Einmalig. Keine Miete, der Makler kauft später für 70 % zurück.'}</small></div>; })}
        </div>}
      </div>
    </aside>}
  </section>;
}
