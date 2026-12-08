"use client";
/* eslint-disable @next/next/no-img-element -- Small local decorative art, no remote images. */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useGameInput, useHotkeys, useSpatialNav } from './game-ui/use-game-controls';
import { KeyHints } from './game-ui/key-hints';
import { HeartHandshake, Scale, Stamp, X } from 'lucide-react';
import ui from './favors.module.css';
import { favorDirections, favorKinds, type FavorAction, type FavorKind, type FavorDirection } from '@/domain/favors-ledger';
import type { favorsOverview } from '@/server/favors-ledger';
import { api } from './api-client';

type Overview = Awaited<ReturnType<typeof favorsOverview>>;
type Obligation = Overview['obligations'][number];
type Side = 'all' | 'owes' | 'owed';

const kindLabel = { trade: 'Handschlag', favor: 'Gefallen', debt: '∆-Schuld' };
const kindHint = {
  trade: 'Ein direkter Tausch. Ware gegen Dienst, ohne Rang.',
  favor: 'Eine Prestation. Je höher die Stufe, desto schwerer wiegt sie.',
  debt: 'Zählbare Schuld in ∆-Markern. Wird Stück für Stück getilgt.',
};
const tierName = ['', 'Kleiner Gefallen', 'Großer Gefallen', 'Lebensschuld'];
const tierHint = ['', 'Eine Gefälligkeit unter Bekannten.', 'Ein Dienst, der Risiko oder Ansehen kostet.', 'Wer sie einfordert, darf fast alles verlangen.'];
const statusLabel = {
  proposed: 'Vorgeschlagen', confirmed: 'Besiegelt', called: 'Eingefordert', partial: 'Teilweise erfüllt',
  disputed: 'Bestritten', fulfilled: 'Erfüllt', forgiven: 'Erlassen', rejected: 'Abgelehnt',
};
const actionLabel = {
  amend: 'Vorschlag bearbeiten', confirm: 'Besiegeln', reject: 'Ablehnen', call: 'Einfordern',
  fulfill: 'Erfüllung eintragen', dispute: 'Bestreiten', resolve: 'Streit klären', forgive: 'Erlassen', transfer: 'Übertragen',
};
const historyLabel = { ...actionLabel, propose: 'Vorgeschlagen' };
const closed = (row: Obligation) => ['fulfilled', 'forgiven', 'rejected'].includes(row.status);
const empty = { characterId: '', npcId: '', kind: 'favor' as FavorKind, direction: 'owes' as FavorDirection, amount: 1,
  description: '', terms: '', dueOn: '', gmNote: '', legacyKey: '', visibility: 'parties' as 'parties' | 'sl' };

/** Gewicht einer offenen Verpflichtung auf der Waage. */
export function favorWeight(row: Pick<Obligation, 'kind' | 'remaining' | 'tier'>) {
  if (row.kind === 'debt') return Math.max(0, row.remaining);
  if (row.kind === 'favor') return (row.tier ?? 1) * 2;
  return 1;
}
const prestation = (row: Obligation) => row.kind === 'favor' ? tierName[row.tier ?? 1] ?? 'Gefallen'
  : row.kind === 'debt' ? row.remaining + ' ∆ Schuld' : 'Handschlag';
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';

function BalanceScale({ left, right, sl }: { left: number; right: number; sl: boolean }) {
  // Links liegt die eigene Schuld, rechts das, was man dir schuldet. Schwerer sinkt.
  const angle = Math.max(-16, Math.min(16, (left - right) * -3));
  const rad = angle * Math.PI / 180, arm = 78;
  const lx = 110 - Math.cos(rad) * arm, ly = 58 - Math.sin(rad) * arm;
  const rx = 110 + Math.cos(rad) * arm, ry = 58 + Math.sin(rad) * arm;
  const verdict = left === right ? 'Im Gleichgewicht' : left > right ? (sl ? 'Die Figuren stehen in der Schuld' : 'Du stehst in der Schuld')
    : (sl ? 'Die Nacht schuldet den Figuren' : 'Man steht in deiner Schuld');
  const pan = (x: number, y: number, weight: number, tone: string, label: string) => <g transform={`translate(${x} ${y})`}>
    <path d="M0 0 L-26 40 M0 0 L26 40" className={ui.chain} />
    <path d="M-32 40 Q0 62 32 40 Z" className={ui.pan} style={{ '--tone': tone } as CSSProperties} />
    <text y="72" className={ui.panWeight}>{weight}</text>
    <text y="86" className={ui.panLabel}>{label}</text>
  </g>;
  return <figure className={ui.scale} aria-label={`Waage: ${verdict}. Schuld ${left}, Guthaben ${right}.`}>
    <svg viewBox="0 0 220 168" role="img" aria-hidden="true">
      <path d="M110 58 L110 150 M80 152 L140 152 L132 144 L88 144 Z" className={ui.post} />
      <circle cx="110" cy="40" r="7" className={ui.finial} />
      <line x1={lx} y1={ly} x2={rx} y2={ry} className={ui.beam} />
      <circle cx="110" cy="58" r="5" className={ui.finial} />
      {pan(lx, ly, left, 'var(--blood)', sl ? 'Figuren schulden' : 'Du schuldest')}
      {pan(rx, ry, right, 'var(--brass)', sl ? 'NSCs schulden' : 'Dir geschuldet')}
    </svg>
    <figcaption data-tilt={left === right ? 'even' : left > right ? 'owes' : 'owed'}>{verdict}</figcaption>
  </figure>;
}

type Node = { id: string; name: string; owes: number; owed: number; count: number };
function DebtWeb({ nodes, center, focus, onFocus }: { nodes: Node[]; center: string; focus: string | null; onFocus: (id: string | null) => void }) {
  const n = nodes.length, place = (i: number) => {
    const a = -Math.PI / 2 + (i / Math.max(n, 1)) * Math.PI * 2;
    return { x: 50 + Math.cos(a) * 38, y: 50 + Math.sin(a) * 38 };
  };
  const width = (w: number) => (1 + Math.min(w, 12) * .45).toFixed(2);
  return <div className={ui.web} data-focus={focus ? '' : undefined}>
    <svg viewBox="0 0 100 100" aria-hidden="true" preserveAspectRatio="none">
      <circle cx="50" cy="50" r="38" className={ui.orbit} />
      <circle cx="50" cy="50" r="24" className={ui.orbit} />
      {nodes.map((node, i) => {
        const p = place(i), dim = focus && focus !== node.id;
        const bend = (s: number) => `M50 50 Q${50 + (p.x - 50) / 2 + (p.y - 50) * .18 * s} ${50 + (p.y - 50) / 2 - (p.x - 50) * .18 * s} ${p.x} ${p.y}`;
        return <g key={node.id} opacity={dim ? .18 : 1}>
          {node.owes > 0 && <path d={bend(1)} className={ui.threadOwes} style={{ strokeWidth: width(node.owes) + 'px' }} />}
          {node.owed > 0 && <path d={bend(-1)} className={ui.threadOwed} style={{ strokeWidth: width(node.owed) + 'px' }} />}
        </g>;
      })}
    </svg>
    <div className={ui.core}><Scale size={18} aria-hidden="true" /><strong>{center}</strong></div>
    {nodes.map((node, i) => {
      const p = place(i), active = focus === node.id;
      return <button key={node.id} type="button" data-nav className={ui.node} aria-pressed={active}
        data-lean={node.owes > node.owed ? 'owes' : node.owed > node.owes ? 'owed' : 'even'}
        style={{ left: p.x + '%', top: p.y + '%' }} onClick={() => onFocus(active ? null : node.id)}
        aria-label={`${node.name}: ${node.count} offen, du schuldest ${node.owes}, dir geschuldet ${node.owed}`}>
        <span className={ui.sigil}>{initials(node.name)}</span>
        <span className={ui.nodeName}>{node.name}</span>
        <span className={ui.nodeTally}>{node.owes > 0 && <b data-tone="owes">{node.owes}</b>}{node.owed > 0 && <b data-tone="owed">{node.owed}</b>}</span>
      </button>;
    })}
  </div>;
}

export function FavorPanel({ sl }: { sl: boolean }) {
  const path = '/api/favors?view=' + (sl ? 'sl' : 'player');
  const [data, setData] = useState<Overview | null>(null);
  const [draft, setDraft] = useState(empty);
  const [editing, setEditing] = useState<{ row: Obligation; action: FavorAction } | null>(null);
  const [event, setEvent] = useState({ reason: '', amount: 1, npcId: '', description: '', terms: '', dueOn: '', gmNote: '' });
  const [history, setHistory] = useState<{ id: string; rows: Overview['history'] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [crisisEdit, setCrisisEdit] = useState<{ id: string; decision: string } | null>(null);
  const [side, setSide] = useState<Side>('all');
  const [focus, setFocus] = useState<string | null>(null);
  const retry = useRef<{ signature: string; id: string } | null>(null);
  const sending = useRef(false);
  const load = useCallback(async () => { setData(await api<Overview>(path)); }, [path]);
  useEffect(() => { queueMicrotask(() => { void load().catch(error => setError((error as Error).message)); }); }, [load]);

  async function send(body: object, after: () => void) {
    if (sending.current) return;
    sending.current = true;
    const signature = JSON.stringify(body);
    if (retry.current?.signature !== signature) retry.current = { signature, id: crypto.randomUUID() };
    setBusy(true); setError(''); setNotice('');
    try {
      await api(path, 'POST', { ...body, operationId: retry.current.id });
      retry.current = null;
      after(); setNotice('Gespeichert.');
      await load();
    } catch (error) { setError((error as Error).message); }
    finally { sending.current = false; setBusy(false); }
  }
  function begin(row: Obligation, action: FavorAction) {
    setEditing({ row, action });
    setEvent({ reason: '', amount: action === 'amend' ? row.tier ?? row.markers : 1, npcId: '',
      description: row.description, terms: row.terms, dueOn: row.dueOn ?? '', gmNote: row.gmNote ?? '' });
  }

  function letter(row: Obligation) {
    const debtor = row.direction === 'owes' ? row.character : row.npc, creditor = row.direction === 'owes' ? row.npc : row.character;
    return <article key={row.id} tabIndex={0} data-nav aria-label={debtor + ' schuldet ' + creditor + ', ' + prestation(row) + ', ' + statusLabel[row.status]}
      className={ui.letter} data-status={row.status} data-direction={row.direction} data-kind={row.kind}>
      <span className={ui.seal} aria-hidden="true">{row.kind === 'favor' ? ['', 'I', 'II', 'III'][row.tier ?? 1] : row.kind === 'debt' ? '∆' : '✋'}</span>
      <header className={ui.letterHead}>
        <p className={ui.prestation}>{prestation(row)}<span className={ui.ribbon}>{statusLabel[row.status]}</span></p>
        <h3><span className={ui.party}>{debtor}</span> <em>schuldet</em> <span className={ui.party}>{creditor}</span></h3>
      </header>
      {row.kind === 'debt' && row.markers > 0 && <p className={ui.coins} aria-label={row.remaining + ' von ' + row.markers + ' ∆ offen'}>
        {Array.from({ length: Math.min(row.markers, 20) }, (_, i) => <i key={i} data-open={i < row.remaining || undefined} />)}
        <small>{row.remaining} von {row.markers} offen</small></p>}
      <p className={ui.text}>{row.description}</p>
      {(row.terms || row.dueOn) && <dl className={ui.meta}>{row.terms && <div><dt>Bedingungen</dt><dd>{row.terms}</dd></div>}
        {row.dueOn && <div><dt>Fällig</dt><dd><time dateTime={row.dueOn}>{new Date(row.dueOn + 'T12:00:00Z').toLocaleDateString('de-DE')}</time></dd></div>}</dl>}
      {sl && row.gmNote && <p className={ui.gmNote}>SL-Notiz · {row.gmNote}</p>}
      <div className={ui.actions}>
        {row.actions.map(action => <button key={action} type="button" className={ui.act} data-action={action} disabled={busy} onClick={() => begin(row, action)}>{actionLabel[action]}</button>)}
        <button type="button" className={ui.act} data-action="history" onClick={() => {
          if (history?.id === row.id) { setHistory(null); return; }
          void api<Overview>(path + '&id=' + encodeURIComponent(row.id)).then(value => setHistory({ id: row.id, rows: value.history }))
            .catch(error => setError((error as Error).message));
        }} aria-expanded={history?.id === row.id}>Verlauf</button>
      </div>
      {history?.id === row.id && <ol className={ui.history}>{history.rows.map(item => <li key={item.version}>
        <time dateTime={item.at}>{new Date(item.at).toLocaleDateString('de-DE')}</time>
        <span>{historyLabel[item.action as keyof typeof historyLabel]}{item.actor && ' · ' + item.actor}{item.reason && ' · ' + item.reason}</span>
      </li>)}</ol>}
      {editing?.row.id === row.id && <form className={ui.editForm} onSubmit={e => {
        e.preventDefault();
        const { action } = editing;
        void send({ id: row.id, version: row.version, action, reason: event.reason,
          ...(action === 'fulfill' && row.kind === 'debt' ? { amount: event.amount } : {}),
          ...(action === 'transfer' ? { npcId: event.npcId } : {}),
          ...(action === 'amend' ? { description: event.description, terms: event.terms, dueOn: event.dueOn || null, gmNote: event.gmNote,
            ...(row.kind === 'favor' ? { tier: event.amount } : row.kind === 'debt' ? { markers: event.amount } : {}) } : {}),
        }, () => { setEditing(null); setHistory(null); });
      }}>
        <h4>{actionLabel[editing.action]}</h4>
        {editing.action === 'fulfill' && row.kind === 'debt' && <label className="field"><span>Erfüllte ∆</span>
          <input required type="number" min={1} max={row.remaining} value={event.amount} onChange={e => setEvent({ ...event, amount: Number(e.target.value) })} />
        </label>}
        {editing.action === 'transfer' && <label className="field"><span>Neuer NSC</span>
          <select required value={event.npcId} onChange={e => setEvent({ ...event, npcId: e.target.value })}><option value="">Bitte wählen</option>
            {data?.npcs.filter(npc => npc.id !== row.npcId).map(npc => <option key={npc.id} value={npc.id}>{npc.title}</option>)}
          </select>
        </label>}
        {editing.action === 'amend' && <>
          <label className="field"><span>Verpflichtung</span><textarea required minLength={3} maxLength={2000} value={event.description} onChange={e => setEvent({ ...event, description: e.target.value })} /></label>
          <label className="field"><span>Bedingungen</span><input maxLength={2000} value={event.terms} onChange={e => setEvent({ ...event, terms: e.target.value })} /></label>
          <label className="field"><span>Fällig am</span><input type="date" value={event.dueOn} onChange={e => setEvent({ ...event, dueOn: e.target.value })} /></label>
          <label className="field"><span>SL-Notiz</span><textarea maxLength={2000} value={event.gmNote} onChange={e => setEvent({ ...event, gmNote: e.target.value })} /></label>
          {row.kind !== 'trade' && <label className="field"><span>{row.kind === 'favor' ? 'Stufe' : '∆-Marker'}</span>
            <input required type="number" min={1} max={row.kind === 'favor' ? 3 : 20} value={event.amount} onChange={e => setEvent({ ...event, amount: Number(e.target.value) })} />
          </label>}
        </>}
        <label className="field"><span>Grund für den Verlauf</span><input required minLength={3} maxLength={2000} value={event.reason} onChange={e => setEvent({ ...event, reason: e.target.value })} /></label>
        <div className={ui.formRow}>
          <button className={ui.primary} disabled={busy}><Stamp size={15} aria-hidden="true" /> Speichern</button>
          <button type="button" className={ui.act} onClick={() => setEditing(null)}>Abbrechen</button>
        </div>
      </form>}
    </article>;
  }

  const open = useMemo(() => data?.obligations.filter(row => !closed(row)) ?? [], [data]);
  const nodes = useMemo(() => {
    const map = new Map<string, Node>();
    for (const row of open) {
      const node = map.get(row.npcId) ?? { id: row.npcId, name: row.npc, owes: 0, owed: 0, count: 0 };
      node[row.direction === 'owes' ? 'owes' : 'owed'] += favorWeight(row); node.count++;
      map.set(row.npcId, node);
    }
    return [...map.values()].sort((a, b) => (b.owes + b.owed) - (a.owes + a.owed)).slice(0, 12);
  }, [open]);
  const owesWeight = open.filter(row => row.direction === 'owes').reduce((s, row) => s + favorWeight(row), 0);
  const owedWeight = open.filter(row => row.direction !== 'owes').reduce((s, row) => s + favorWeight(row), 0);
  const shown = open.filter(row => (side === 'all' || (side === 'owes' ? row.direction === 'owes' : row.direction !== 'owes')) && (!focus || row.npcId === focus));
  const focusName = nodes.find(node => node.id === focus)?.name;
  const center = sl ? 'Coterie' : (data?.characters.length === 1 ? data.characters[0].title : open[0]?.character ?? data?.characters[0]?.title ?? 'Du');

  const gameRef = useRef<HTMLDivElement>(null), inputMode = useGameInput();
  const sides: Side[] = ['all', 'owes', 'owed'];
  const cycle = (step: number) => setSide(current => sides[(sides.indexOf(current) + step + sides.length) % sides.length]);
  useSpatialNav(gameRef, !!data && !editing);
  useHotkeys({
    n: () => { const d = gameRef.current?.querySelector<HTMLDetailsElement>('details[data-propose]'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); d.querySelector<HTMLElement>('input,select,textarea')?.focus(); } },
    q: () => cycle(-1),
    e: () => cycle(1),
    Escape: () => { if (editing) setEditing(null); else if (focus) setFocus(null); },
  }, !!data);
  const sideLabel = { all: 'Alle', owes: sl ? 'Figuren schulden' : 'Du schuldest', owed: sl ? 'NSCs schulden' : 'Dir geschuldet' };
  const draftChar = data?.characters.find(c => c.id === draft.characterId)?.title, draftNpc = data?.npcs.find(n => n.id === draft.npcId)?.title;
  const draftWhat = draft.kind === 'favor' ? `einen ${tierName[draft.amount] ?? 'Gefallen'}`.replace('einen Lebensschuld', 'eine Lebensschuld')
    : draft.kind === 'debt' ? `${draft.amount} ∆` : 'einen Handschlag';

  return <div ref={gameRef} className={`feature-stack ${ui.page}`} data-game-ui>
    <header className={ui.hud} data-room-panel data-room-scene data-ornate style={{ '--scene': 'url(/graphics/game-ui/szene-gefallen.webp)' } as CSSProperties}>
      <div className={ui.title}>
        <p className={ui.eyebrow}>{sl ? 'Spielleitung · Prestation' : 'Prestation · Netz der Schuld'}</p>
        <h1 data-room-hide>Gefallen &amp; Schulden</h1>
        <p className={ui.hint}>Jede Schuld ist ein Faden. Wer zu viele hält, wird gelenkt.</p>
      </div>
      {data && <BalanceScale left={owesWeight} right={owedWeight} sl={sl} />}
      {data && <dl className={ui.tally}>
        <div data-tone="owes"><dt>{sideLabel.owes}</dt><dd>{open.filter(r => r.direction === 'owes').length}</dd></div>
        <div data-tone="owed"><dt>{sideLabel.owed}</dt><dd>{open.filter(r => r.direction !== 'owes').length}</dd></div>
        <div><dt>Eingefordert</dt><dd>{open.filter(r => r.status === 'called').length}</dd></div>
        <div><dt>Wartet auf Siegel</dt><dd>{open.filter(r => r.status === 'proposed').length}</dd></div>
      </dl>}
    </header>
    {error && <p role="alert" className="error-box">{error} <button className="button" type="button" onClick={() => {
      setError(''); void load().catch(error => setError((error as Error).message));
    }}>Erneut laden</button></p>}
    {notice && <p role="status" className={ui.notice}>{notice}</p>}
    {!data && !error && <p role="status">Gefallen werden geladen …</p>}
    {data && <>
      {sl && data.crises.some(crisis => !crisis.closedAt) && <section className={ui.crises} aria-labelledby="favor-crises">
        <h2 id="favor-crises">Schuldenkrisen</h2>
        <ul>{data.crises.filter(crisis => !crisis.closedAt).map(crisis =>
          <li key={crisis.id}>
            <strong>{crisis.character} schuldet {crisis.npc} {crisis.markers} ∆</strong>
            {crisis.decision && <p>{crisis.decision}</p>}
            {crisisEdit?.id === crisis.id ? <form className={ui.editForm} onSubmit={event => {
              event.preventDefault();
              void send({ action: 'decide-crisis', id: crisis.id, version: crisis.version, decision: crisisEdit.decision }, () => setCrisisEdit(null));
            }}>
              <label className="field"><span>Entscheidung der Spielleitung</span><textarea required minLength={3} maxLength={2000} value={crisisEdit.decision}
                onChange={event => setCrisisEdit({ id: crisis.id, decision: event.target.value })} /></label>
              <div className={ui.formRow}><button className={ui.primary} disabled={busy}>Entscheidung speichern</button>
                <button type="button" className={ui.act} onClick={() => setCrisisEdit(null)}>Abbrechen</button></div>
            </form> : <button type="button" className={ui.act} onClick={() => setCrisisEdit({ id: crisis.id, decision: crisis.decision ?? '' })}>Entscheidung festhalten</button>}
          </li>)}</ul>
      </section>}
      {sl && data.crises.some(crisis => crisis.closedAt) && <details className={ui.archive}><summary>Abgeschlossene Krisen</summary>
        <ul className={ui.plainList}>{data.crises.filter(crisis => crisis.closedAt).map(crisis => <li key={crisis.id}>{crisis.character} · {crisis.npc}{crisis.decision && ' · ' + crisis.decision}</li>)}</ul>
      </details>}

      <div className={ui.layout}>
        <section className={ui.webPanel} data-room-panel data-ornate aria-labelledby="favor-web">
          <header className={ui.panelHead}><h2 id="favor-web">Netz der Schuld</h2>
            <span className={ui.legend}><i data-tone="owes" />{sl ? 'Figuren schulden' : 'du schuldest'} <i data-tone="owed" />{sl ? 'NSCs schulden' : 'dir geschuldet'}</span></header>
          {nodes.length ? <DebtWeb nodes={nodes} center={center} focus={focus} onFocus={setFocus} />
            : <div className={ui.webEmpty}><img src="/graphics/game-ui/leer-schulden.webp" alt="" width={512} height={512} loading="lazy" /><p>Noch keine Fäden. Niemand schuldet hier gerade jemandem etwas. Das kann sich in einer Nacht ändern.</p></div>}
          <p className={ui.hint}>Ein Knoten filtert die Schuldbriefe. Die Dicke des Fadens zeigt, wie schwer die Schuld wiegt.</p>
        </section>

        <section className={ui.ledger} aria-labelledby="favor-letters">
          <header className={ui.panelHead}>
            <h2 id="favor-letters">Schuldbriefe</h2>
            <div role="tablist" aria-label="Richtung" className={ui.sideTabs}>
              {sides.map(value => <button key={value} type="button" role="tab" data-nav aria-selected={side === value} data-tone={value} onClick={() => setSide(value)}>
                {sideLabel[value]}<span>{value === 'all' ? open.length : open.filter(r => value === 'owes' ? r.direction === 'owes' : r.direction !== 'owes').length}</span>
              </button>)}
            </div>
          </header>
          {focusName && <p className={ui.filterChip}>Nur {focusName} <button type="button" aria-label="Filter aufheben" onClick={() => setFocus(null)}><X size={13} /></button></p>}
          <div className={ui.letters}>
            {shown.length ? shown.map(letter) : <p className={ui.lettersEmpty}>{open.length ? 'In dieser Ansicht liegt kein Schuldbrief.' : 'Noch kein Schuldbrief. Schließe unten deinen ersten Pakt.'}</p>}
          </div>
        </section>
      </div>

      <details data-propose className={ui.pact} open={!open.length || !!draft.legacyKey || undefined}>
        <summary><HeartHandshake size={18} aria-hidden="true" /> Pakt schließen<small>{sl ? 'Direkt anlegen, auf Wunsch nur für die SL sichtbar.' : 'Dein Vorschlag gilt erst, wenn die Spielleitung ihn besiegelt.'}</small></summary>
        {(!data.characters.length || !data.npcs.length) && <p className={ui.hint}>Für einen Pakt brauchst du eine verfügbare Figur und einen bekannten NSC.</p>}
        <form className={ui.pactForm} onSubmit={e => {
          e.preventDefault();
          void send({ action: 'propose', characterId: draft.characterId, npcId: draft.npcId, kind: draft.kind, direction: draft.direction,
            description: draft.description, terms: draft.terms, dueOn: draft.dueOn || undefined, legacyKey: draft.legacyKey || undefined,
            visibility: draft.visibility, ...(sl && draft.gmNote ? { gmNote: draft.gmNote } : {}),
            ...(draft.kind === 'debt' ? { markers: draft.amount } : draft.kind === 'favor' ? { tier: draft.amount } : {}),
          }, () => setDraft(empty));
        }}>
          <fieldset className={ui.step}><legend><b>1</b> Wer</legend>
            <div className={ui.stepGroup}><span className={ui.groupLabel}>Figur</span><div className={ui.choices}>
              {data.characters.map(item => <label key={item.id} className={ui.chip}><input type="radio" name="favor-character" required value={item.id}
                checked={draft.characterId === item.id} onChange={() => setDraft({ ...draft, characterId: item.id })} /><span className={ui.sigil}>{initials(item.title)}</span>{item.title}</label>)}
            </div></div>
            <div className={ui.stepGroup}><span className={ui.groupLabel}>NSC</span><div className={ui.choices}>
              {data.npcs.map(item => <label key={item.id} className={ui.chip}><input type="radio" name="favor-npc" required value={item.id}
                checked={draft.npcId === item.id} onChange={() => setDraft({ ...draft, npcId: item.id })} /><span className={ui.sigil}>{initials(item.title)}</span>{item.title}</label>)}
            </div></div>
          </fieldset>
          <fieldset className={ui.step}><legend><b>2</b> Was</legend>
            <div className={ui.cards2}>{favorDirections.map(direction => <label key={direction} className={ui.choiceCard} data-tone={direction}>
              <input type="radio" name="favor-direction" value={direction} checked={draft.direction === direction} onChange={() => setDraft({ ...draft, direction })} />
              <strong>{direction === 'owes' ? 'Die Figur schuldet' : 'Der NSC schuldet'}</strong>
              <small>{direction === 'owes' ? 'Ein Faden, an dem man dich ziehen kann.' : 'Ein Faden in deiner Hand.'}</small>
            </label>)}</div>
            <div className={ui.cards3}>{favorKinds.map(kind => <label key={kind} className={ui.choiceCard}>
              <input type="radio" name="favor-kind" value={kind} checked={draft.kind === kind} onChange={() => setDraft({ ...draft, kind, amount: 1 })} />
              <span className={ui.seal} aria-hidden="true">{kind === 'favor' ? 'II' : kind === 'debt' ? '∆' : '✋'}</span>
              <strong>{kindLabel[kind]}</strong><small>{kindHint[kind]}</small>
            </label>)}</div>
            {draft.kind === 'favor' && <div className={ui.cards3} role="radiogroup" aria-label="Gewicht des Gefallens">{[1, 2, 3].map(tier => <label key={tier} className={ui.choiceCard} data-tier={tier}>
              <input type="radio" name="favor-tier" value={tier} checked={draft.amount === tier} onChange={() => setDraft({ ...draft, amount: tier })} />
              <span className={ui.seal} aria-hidden="true">{['', 'I', 'II', 'III'][tier]}</span><strong>{tierName[tier]}</strong><small>{tierHint[tier]}</small>
            </label>)}</div>}
            {draft.kind === 'debt' && <div className={ui.coinPicker}>
              <button type="button" className={ui.act} aria-label="Einen ∆ weniger" disabled={draft.amount <= 1} onClick={() => setDraft({ ...draft, amount: draft.amount - 1 })}>−</button>
              <p className={ui.coins} aria-live="polite">{Array.from({ length: draft.amount }, (_, i) => <i key={i} data-open />)}<small>{draft.amount} ∆</small></p>
              <button type="button" className={ui.act} aria-label="Einen ∆ mehr" disabled={draft.amount >= 20} onClick={() => setDraft({ ...draft, amount: draft.amount + 1 })}>+</button>
            </div>}
          </fieldset>
          <fieldset className={ui.step}><legend><b>3</b> Bedingungen</legend>
            <label className="field"><span>Was genau ist geschuldet?</span><textarea required minLength={3} maxLength={2000} value={draft.description} placeholder="Ein Dienst, ein Name, eine Tür, die offen bleibt …" onChange={e => setDraft({ ...draft, description: e.target.value })} /></label>
            <div className={ui.fieldRow}>
              <label className="field"><span>Bedingungen</span><input maxLength={2000} value={draft.terms} onChange={e => setDraft({ ...draft, terms: e.target.value })} /></label>
              <label className="field"><span>Fällig am</span><input type="date" value={draft.dueOn} onChange={e => setDraft({ ...draft, dueOn: e.target.value })} /></label>
            </div>
            {sl && <div className={ui.fieldRow}>
              <label className="field"><span>Sichtbarkeit</span><select value={draft.visibility} onChange={e => setDraft({ ...draft, visibility: e.target.value as 'parties' | 'sl' })}>
                <option value="parties">Beteiligte und SL</option><option value="sl">Nur SL</option></select></label>
              <label className="field"><span>SL-Notiz</span><textarea maxLength={2000} value={draft.gmNote} onChange={e => setDraft({ ...draft, gmNote: e.target.value })} /></label>
            </div>}
          </fieldset>
          <footer className={ui.pactFoot}>
            <p className={ui.oath}>{draftChar && draftNpc ? <>{draft.direction === 'owes' ? draftChar : draftNpc} schuldet {draft.direction === 'owes' ? draftNpc : draftChar} {draftWhat}.</> : 'Wähle Figur und NSC, um den Pakt zu formulieren.'}</p>
            {draft.legacyKey && <button type="button" className={ui.act} onClick={() => setDraft(empty)}>Übernahme abbrechen</button>}
            <button className={ui.primary} disabled={busy || !data.characters.length || !data.npcs.length}><Stamp size={16} aria-hidden="true" /> {sl ? 'Pakt besiegeln' : 'Pakt vorschlagen'}</button>
          </footer>
        </form>
      </details>
      {data.obligations.some(closed) && <details className={ui.archive}><summary>Archiv · erfüllt, erlassen oder abgelehnt</summary><div className={ui.archiveList}>{data.obligations.filter(closed).map(letter)}</div></details>}
      {data.legacy.length > 0 && <details className={ui.archive}><summary>Alte private Einträge</summary>
        <ul className={ui.plainList}>{data.legacy.map(old => <li key={old.key}>
          <strong>{old.npc || 'Kontakt'} · {old.value > 0 ? '+' : ''}{old.value}</strong>
          <p>{[old.date, old.status, old.note].filter(Boolean).join(' · ')}</p>
          {old.imported ? <span>Als Vorschlag übernommen</span> : <button type="button" className={ui.act} onClick={() => setDraft({
            ...empty, legacyKey: old.key, kind: 'favor', direction: old.value < 0 ? 'owes' : 'owed', description: (old.note || old.npc).slice(0, 2000),
          })}>Als Vorschlag übernehmen</button>}
        </li>)}</ul>
      </details>}
    </>}
    {data && <KeyHints mode={inputMode} hints={[{ keys: ['↑', '↓', '←', '→'], pad: 'DPAD', label: 'Bewegen' }, { keys: ['Enter'], pad: 'A', label: 'Auswählen' }, { keys: ['Q', 'E'], pad: 'LB/RB', label: 'Richtung' }, { keys: ['N'], label: 'Pakt schließen' }, { keys: ['Esc'], pad: 'B', label: 'Zurück' }]}/>}
  </div>;
}
