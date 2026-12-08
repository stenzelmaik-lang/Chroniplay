"use client";
import { AlertTriangle, Coins, Home, Moon, Scale, Sparkles, Store } from 'lucide-react';
import type { ReactNode } from 'react';
import type { kontorView } from '@/server/kontor';
import { MerchantPortrait } from '../merchant-portrait';
import k from './kontor.module.css';

export type KontorData = Awaited<ReturnType<typeof kontorView>>;
export type KontorTab = 'lage' | 'haendler' | 'waren' | 'konten' | 'makler' | 'auftraege' | 'buchung';
type KMerchant = KontorData['merchants'][number];

export const euro = (minor: number) => (minor / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: minor % 100 ? 2 : 0 });
const signed = (minor: number) => (minor > 0 ? '+' : minor < 0 ? '−' : '') + euro(Math.abs(minor));
const STATUS_TEXT = { won: 'Sieg', partial: 'Teilerfolg', failed: 'Gescheitert', fled: 'Geflohen', knocked_out: 'Ausgeknockt', active: 'Läuft gerade' } as const;

/** Doppelte (nicht archivierte) Händlernamen: Name → Händler, die zweite und folgende sind überzählig. */
export function twinsOf(merchants: KMerchant[]) {
  const groups = new Map<string, KMerchant[]>();
  for (const m of merchants) if (m.status !== 'archived') { const key = m.name.trim().toLowerCase(); groups.set(key, [...(groups.get(key) ?? []), m]); }
  return [...groups.values()].filter(g => g.length > 1).map(g => [...g].sort((x, y) => y.wares - x.wares || (x.status === 'active' ? -1 : 1)));
}

type Hint = { key: string; tone: 'warn' | 'gold' | 'calm'; icon: ReactNode; title: string; detail: string; action?: { label: string; run: () => void } };
export type LageActions = {
  tab: (t: KontorTab) => void;
  openMerchant: (id: string, target: 'merchant-profile' | 'stock-editor' | 'custom-ware-form') => void;
  archive: (id: string) => void;
  payNow: () => void;
};

function hints(d: KontorData, act: LageActions): Hint[] {
  const out: Hint[] = [];
  for (const group of twinsOf(d.merchants)) {
    const extra = group[group.length - 1];
    out.push({ key: 'twin' + extra.id, tone: 'warn', icon: <AlertTriangle size={15} />, title: `„${group[0].name}“ steht ${group.length}× in der Liste`, detail: 'Spieler sehen den Laden doppelt. Der überzählige Eintrag mit dem kleineren Sortiment wird archiviert.', action: { label: 'Überzähligen archivieren', run: () => act.archive(extra.id) } });
  }
  if (!d.merchants.some(m => m.status === 'active')) out.push({ key: 'noshop', tone: 'gold', icon: <Store size={15} />, title: 'Kein Händler in der Front', detail: 'Spieler sehen im Laden gerade niemanden.', action: { label: 'Händler öffnen', run: () => act.tab('haendler') } });
  for (const m of d.merchants) if (m.status === 'active' && m.unpriced > 0) out.push({ key: 'price' + m.id, tone: 'gold', icon: <Coins size={15} />, title: `${m.unpriced} Angebote ohne Preis bei ${m.name}`, detail: 'Sie bleiben für Spieler unsichtbar, bis sie bewertet sind.', action: { label: 'Preise setzen', run: () => act.openMerchant(m.id, 'stock-editor') } });
  const ready = (d.salary.waiting ?? []).filter(w => w.reason.startsWith('fertig'));
  if (ready.length) out.push({ key: 'start', tone: 'gold', icon: <Coins size={15} />, title: ready.length === 1 ? `„${ready[0].name}“ hat noch kein Startkapital` : `${ready.length} Figuren ohne Startkapital`, detail: 'Fertige Figuren · kommt heute Nacht oder sofort per Knopf.', action: { label: 'Jetzt auszahlen', run: act.payNow } });
  if (d.estate.overdue) out.push({ key: 'rent', tone: 'warn', icon: <Home size={15} />, title: `${d.estate.overdue} Immobilie${d.estate.overdue > 1 ? 'n' : ''} mit offener Miete`, detail: 'Das Konto reichte beim letzten Mietlauf nicht.', action: { label: 'Makler öffnen', run: () => act.tab('makler') } });
  if (d.favors.due) out.push({ key: 'favor', tone: 'gold', icon: <Scale size={15} />, title: `${d.favors.due} Gefallen fällig`, detail: 'Schuldbriefe, deren Frist erreicht ist.', action: { label: 'Netz der Schuld', run: () => { window.location.href = '/sl/command-center?bereich=gefallen'; } } });
  for (const c of d.quests) for (const q of c.quests) if (q.status === 'knocked_out') out.push({ key: 'ko' + c.characterId + q.id, tone: 'calm', icon: <Moon size={15} />, title: `${c.name} wurde in „${q.title}“ ausgeknockt`, detail: 'Der Schaden bleibt bis zum nächsten Abend, wenn niemand heilt.', action: { label: 'Aufträge ansehen', run: () => act.tab('auftraege') } });
  return out;
}

function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className={k.card}><div className={k.cardHead}><h3>{title}</h3>{aside}</div>{children}</section>;
}

export function MerchantTile({ m, twin, onOpen }: { m: KMerchant; twin: boolean; onOpen: () => void }) {
  return <li className={k.shop} data-status={m.status}><button type="button" onClick={onOpen} aria-label={`${m.name} bearbeiten`}>
    <div className={k.shopArt}><MerchantPortrait name={m.name} /><span className={k.shopName}>{m.name}</span></div>
    <div className={k.shopMeta}>{twin ? <span className={k.pill} data-tone="warn">Doppelt</span> : <span className={k.pill} data-tone={m.status === 'active' ? undefined : 'muted'}>{m.status === 'active' ? 'Front' : m.status === 'draft' ? 'Zurück' : 'Archiv'}</span>}<span>{m.live} / {m.wares} Waren</span></div>
  </button></li>;
}

export function QuestGrid({ d }: { d: KontorData }) {
  if (!d.quests.length) return <p className={k.calm}>Noch keine Figuren in dieser Kampagne.</p>;
  return <div className={k.questGrid}>{d.quests.map(c => <div key={c.characterId} className={k.questRow}><b>{c.name}</b>
    {c.quests.map(q => <div key={q.id} className={k.quest} data-status={q.status ?? undefined} title={q.kind}>
      <strong>{q.title}</strong>
      <span>{q.status ? STATUS_TEXT[q.status] : 'offen'}{q.euroMinor ? ` · ${euro(q.euroMinor)}` : ''}{q.items ? ` · ${q.items} Gegenst.` : ''}</span>
    </div>)}
  </div>)}</div>;
}

export function questStats(d: KontorData) {
  const all = d.quests.flatMap(c => c.quests), done = all.filter(q => q.status && q.status !== 'active');
  return { total: all.length, done: done.length, won: all.filter(q => q.status === 'won').length, ko: all.filter(q => q.status === 'knocked_out').length, active: all.filter(q => q.status === 'active').length, earned: all.reduce((s, q) => s + q.euroMinor, 0) };
}

export function FlowList({ d }: { d: KontorData }) {
  const rows: [string, number][] = [['Aufträge', d.flow.quest], ['Gehalt & Start', d.flow.salary], ['Verkäufe an Händler', d.flow.sale], ['Käufe bei Händlern', d.flow.purchase], ['Miete & Immobilien', d.flow.rent], ['SL-Buchungen', d.flow.gm]];
  const max = Math.max(1, ...rows.map(r => Math.abs(r[1])));
  return <dl className={k.flow}>{rows.map(([label, v]) => <div key={label}><dt>{label}</dt><dd className={k.bar}><i data-tone={v < 0 ? 'out' : undefined} style={{ width: `${Math.max(v ? 3 : 0, Math.round(Math.abs(v) / max * 100))}%` }} /></dd><dd>{v ? signed(v) : '–'}</dd></div>)}</dl>;
}

export function ReceiptFeed({ d, limit = 8 }: { d: KontorData; limit?: number }) {
  if (!d.receipts.length) return <p className={k.calm}>Noch keine Belege.</p>;
  const fmt = (iso: string) => { const t = new Date(iso), same = t.toDateString() === new Date().toDateString(); return same ? t.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : t.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }); };
  return <ul className={k.feed}>{d.receipts.slice(0, limit).map(r => <li key={r.id}><time dateTime={r.at}>{fmt(r.at)}</time><span><b>{r.name}</b> · {r.label}</span><span data-sign={r.deltaMinor > 0 ? 'plus' : r.deltaMinor < 0 ? 'minus' : undefined}>{signed(r.deltaMinor)}</span></li>)}</ul>;
}

export function KontorLage({ d, act }: { d: KontorData; act: LageActions }) {
  const list = hints(d, act), twins = new Set(twinsOf(d.merchants).flatMap(g => g.slice(1).map(m => m.id)));
  const q = questStats(d), front = d.merchants.filter(m => m.status === 'active'), back = d.merchants.filter(m => m.status === 'draft');
  const weekIn = d.flow.quest + d.flow.salary + d.flow.sale + d.flow.purchase + d.flow.rent + d.flow.gm;
  const paid = d.salary.rows.filter(r => r.period !== 'start'), paidOk = paid.filter(r => r.outcome === 'paid').length, lapsed = paid.filter(r => r.outcome === 'absent').length;
  return <>
    <div className={k.kpis}>
      <button type="button" className={k.kpi} onClick={() => act.tab('haendler')}><small>In der Front</small><b>{front.length}</b><span>{back.length} zurückgezogen</span></button>
      <button type="button" className={k.kpi} onClick={() => act.tab('konten')}><small>Geld im Umlauf</small><b>{euro(d.moneyMinor)}</b><span data-tone={weekIn > 0 ? 'good' : weekIn < 0 ? 'warn' : undefined}>{weekIn ? `${signed(weekIn)} in 7 Tagen` : 'diese Woche ruhig'}</span></button>
      <button type="button" className={k.kpi} onClick={() => act.tab('konten')}><small>Gehalt {d.salary.label.split(' ')[0]}</small><b>{paidOk} / {Math.max(paidOk, d.characters.length - (d.salary.waiting ?? []).filter(w => !w.reason.startsWith('fertig')).length)}</b><span data-tone={lapsed ? 'warn' : undefined}>{lapsed ? `${lapsed} verfallen` : 'am 1. des Monats'}</span></button>
      <button type="button" className={k.kpi} onClick={() => act.tab('makler')}><small>Immobilien</small><b>{d.estate.rented + d.estate.owned}</b><span>{d.estate.rented} gemietet · {d.estate.owned} gekauft</span></button>
      <button type="button" className={k.kpi} onClick={() => act.tab('auftraege')}><small>Aufträge {d.week.slice(5)}</small><b>{q.done} / {q.total}</b><span data-tone={q.won ? 'good' : undefined}>{q.won} Siege · {q.ko} KO</span></button>
      <a className={k.kpi} href="/sl/command-center?bereich=gefallen"><small>Offene Gefallen</small><b>{d.favors.open}</b><span data-tone={d.favors.due ? 'warn' : undefined}>{d.favors.due ? `${d.favors.due} fällig` : 'nichts fällig'}</span></a>
    </div>
    <div className={k.grid}>
      <div className={k.col}>
        <Card title="Braucht dich" aside={<small>{list.length ? `${list.length} Hinweis${list.length > 1 ? 'e' : ''}` : 'alles ruhig'}</small>}>
          {list.length ? <ul className={k.todo}>{list.map(h => <li key={h.key}><span className={k.todoIcon} data-tone={h.tone === 'gold' ? undefined : h.tone}>{h.icon}</span><span><b>{h.title}</b><small>{h.detail}</small></span>{h.action && <button type="button" className={`button ${k.small}`} onClick={h.action.run}>{h.action.label}</button>}</li>)}</ul>
            : <p className={k.calm}><Sparkles size={16} /> Nichts offen. Kleve schläft, zumindest im Kontor.</p>}
        </Card>
        <Card title="Händler" aside={<button type="button" className={k.linkish} onClick={() => act.tab('haendler')}>alle verwalten →</button>}>
          {d.merchants.length ? <ul className={k.shops}>{[...front, ...back].map(m => <MerchantTile key={m.id} m={m} twin={twins.has(m.id)} onOpen={() => act.openMerchant(m.id, 'merchant-profile')} />)}</ul> : <p className={k.calm}>Noch keine Händler angelegt.</p>}
        </Card>
        <Card title="Aufträge dieser Woche" aside={<button type="button" className={k.linkish} onClick={() => act.tab('auftraege')}>3 je Figur · Details →</button>}><QuestGrid d={d} /></Card>
      </div>
      <div className={k.col}>
        <Card title="Geldfluss" aside={<small>letzte 7 Tage</small>}><FlowList d={d} /></Card>
        <Card title="Letzte Belege" aside={<button type="button" className={k.linkish} onClick={() => act.tab('konten')}>Konten →</button>}><ReceiptFeed d={d} /></Card>
        <Card title="Makler" aside={<button type="button" className={k.linkish} onClick={() => act.tab('makler')}>verwalten →</button>}>
          <dl className={k.flow}>{([['Im Angebot', d.estate.offered], ['Vermietet', d.estate.rented], ['Verkauft', d.estate.owned], ['Zurückgehalten', d.estate.held]] as [string, number][]).map(([l, v], _i, all) => {
            const max = Math.max(1, ...all.map(a => a[1]));
            return <div key={l}><dt>{l}</dt><dd className={k.bar}><i style={{ width: `${Math.round(v / max * 100)}%` }} /></dd><dd>{v}</dd></div>;
          })}</dl>
        </Card>
      </div>
    </div>
  </>;
}

export function KontorAccounts({ d }: { d: KontorData }) {
  return <section className={k.card}><div className={k.cardHead}><h3>Konten der Figuren</h3><small>Summe {euro(d.moneyMinor)}</small></div>
    <table className={k.table}><thead><tr><th>Figur</th><th>Startkapital</th><th style={{ textAlign: 'right' }}>Kontostand</th></tr></thead>
      <tbody>{d.characters.map(c => { const start = d.salary.rows.find(r => r.characterId === c.id && r.period === 'start'), waiting = d.salary.waiting?.find(w => w.characterId === c.id);
        return <tr key={c.id}><td>{c.name}</td><td>{start ? <span className={k.pill} data-tone="good">{euro(start.amountMinor)} erhalten</span> : <span className={k.pill} data-tone="muted" title={waiting?.reason}>{waiting?.reason.split(',')[0] ?? 'offen'}</span>}</td><td className={k.num}>{c.balanceMinor === null ? '–' : euro(c.balanceMinor)}</td></tr>; })}</tbody></table>
  </section>;
}
