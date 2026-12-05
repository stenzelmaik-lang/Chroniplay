"use client";
/* eslint-disable @next/next/no-img-element -- The brand mark is a small static asset. */
/* Betreiber-Dashboard (Plattform-Öffnung Phase 1): overview, SL requests, accounts with campaign assignment, campaigns. */
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { roleLabels } from "@/domain/account-access";
import { gmRequestStatusLabels } from "@/domain/gm-access";
import type { adminCampaigns, GmAdminEntitlement, GmAdminRequest } from "@/server/gm-access";
import type { platformUserOverview } from "@/server/platform-users";
import styles from "./admin.module.css";

type Accounts = Awaited<ReturnType<typeof platformUserOverview>>;
type Campaigns = Awaited<ReturnType<typeof adminCampaigns>>;
type Props = {
  operatorName: string; selfId: string; accounts: Accounts; campaigns: Campaigns;
  gm: { requests: GmAdminRequest[]; entitlements: GmAdminEntitlement[]; counts: { accounts: number; blocked: number; campaigns: number } };
};
const sections = [
  { id: "uebersicht", label: "Übersicht" },
  { id: "anfragen", label: "SL-Anfragen" },
  { id: "konten", label: "Konten" },
  { id: "kampagnen", label: "Kampagnen" },
] as const;
const date = (s: string | null) => s ? new Date(s).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : "";
const membership: Record<string, string> = { active: "aktiv", pending: "Freigabe ausstehend", blocked: "pausiert" };
function subscribe(callback: () => void) { window.addEventListener("hashchange", callback); return () => window.removeEventListener("hashchange", callback); }

async function post(path: string, body: unknown) {
  const response = await fetch(path, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Die Änderung konnte nicht gespeichert werden.");
}
/** One small form state per action: busy, error, reload on success. */
function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function run(path: string, body: unknown) {
    setBusy(true); setError("");
    try { await post(path, body); window.location.reload(); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return { busy, error, run };
}

function Hero({ kicker, title, children }: { kicker: string; title: string; children: ReactNode }) {
  return <header className={styles.hero}><div className={styles.heroText}><p>{kicker}</p><h1>{title}</h1><span>{children}</span></div></header>;
}

function RequestCard({ request }: { request: GmAdminRequest }) {
  const [reason, setReason] = useState(""), { busy, error, run } = useAction();
  const decide = (action: "approve" | "reject") => void run("/api/admin/gm-access", { action, id: request.id, version: request.version, reason });
  const open = request.status === "pending";
  return <article className={styles.request} data-status={request.status}>
    <header><strong>{request.displayName}</strong><span className={styles.tag}>{gmRequestStatusLabels[request.status]}</span></header>
    <small>Angefragt {date(request.createdAt)}{request.accountStatus === "blocked" ? " · Konto gesperrt" : ""}</small>
    {request.message ? <blockquote>{request.message}</blockquote> : <p className={styles.muted}>Keine Nachricht.</p>}
    {open ? <div className={styles.decision}>
      <label>Begründung <span>(bei Ablehnung Pflicht, die Person sieht sie in ihrem Profil)</span>
        <input maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
      </label>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => decide("approve")}>Freigeben</button>
        <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => decide("reject")}>Ablehnen</button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </div> : <small>Entschieden {date(request.decidedAt)}{request.decisionReason ? " · " + request.decisionReason : ""}</small>}
  </article>;
}

function EntitlementRow({ entry }: { entry: GmAdminEntitlement }) {
  const [reason, setReason] = useState(""), { busy, error, run } = useAction();
  return <li className={styles.row}>
    <div><strong>{entry.displayName}</strong><small>{entry.status === "active" ? "SL-Zugang seit " + date(entry.createdAt) : "Widerrufen " + date(entry.updatedAt)}</small></div>
    {entry.status === "active" && <details className={styles.inlineForm}><summary>Widerrufen</summary>
      <label>Begründung <input maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <small>Bestehende Kampagnen bleiben erhalten. Nur neue Kampagnen sind dann gesperrt.</small>
      <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void run("/api/admin/gm-access", { action: "revoke", memberId: entry.memberId, version: entry.version, reason })}>SL-Zugang widerrufen</button>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </details>}
  </li>;
}

type Membership = Accounts[number]["campaigns"][number];
function MembershipLine({ accountId, item, self }: { accountId: string; item: Membership; self: boolean }) {
  const [reason, setReason] = useState(""), { busy, error, run } = useAction();
  const editable = !self && (item.role === "player" || item.role === "campaign_gm") && item.status !== "pending";
  const nextRole = item.role === "player" ? "campaign_gm" : "player";
  return <li>
    <div className={styles.membership}><span>{item.name}</span><span className={styles.tag}>{roleLabels[item.role] ?? item.role}</span><span className={item.status === "active" ? styles.ok : styles.warn}>{membership[item.status] ?? item.status}</span></div>
    {editable && <details className={styles.inlineForm}><summary>Ändern</summary>
      <label>Begründung <input maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <div className={styles.actions}>
        {item.status === "active" && <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void run("/api/alpha/campaign-roles", { accountId, campaignId: item.id, role: nextRole, expectedVersion: item.version, reason })}>{nextRole === "campaign_gm" ? "Zur SL machen" : "Zum Spieler machen"}</button>}
        <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void run("/api/admin/memberships", { action: "set_status", accountId, campaignId: item.id, status: item.status === "active" ? "blocked" : "active", version: item.version, reason })}>{item.status === "active" ? "Zugang pausieren" : "Zugang wiederherstellen"}</button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </details>}
  </li>;
}

function AssignForm({ accountId, campaigns }: { accountId: string; campaigns: Campaigns }) {
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? ""), [role, setRole] = useState("player"), [reason, setReason] = useState("");
  const { busy, error, run } = useAction();
  if (!campaigns.length) return null;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run("/api/admin/memberships", { action: "assign", accountId, campaignId, role, reason });
  }
  return <details className={styles.inlineForm}><summary>Kampagne zuordnen</summary>
    <form onSubmit={submit} className={styles.assign}>
      <label>Kampagne<select value={campaignId} onChange={e => setCampaignId(e.target.value)}>{campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Rolle<select value={role} onChange={e => setRole(e.target.value)}><option value="player">Spieler</option><option value="campaign_gm">Spielleitung</option></select></label>
      <label className={styles.wide}>Begründung<input maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="z. B. neu in der Runde ab Januar" /></label>
      <button type="submit" className={styles.primary} disabled={busy || reason.trim().length < 3}>Zuordnen</button>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>
  </details>;
}

function AccountRow({ account, campaigns, self, entitled }: { account: Accounts[number]; campaigns: Campaigns; self: boolean; entitled: boolean }) {
  const free = campaigns.filter(c => !account.campaigns.some(m => m.id === c.id));
  return <li className={styles.account}>
    <div className={styles.accountHead}>
      <span className={styles.initial} aria-hidden="true">{account.displayName.trim().charAt(0).toUpperCase() || "?"}</span>
      <div><strong>{account.displayName}{self ? " (du)" : ""}</strong>
        <small>{[...account.platformRoles.map(r => roleLabels[r] ?? r), entitled ? "SL-Zugang" : ""].filter(Boolean).join(" · ") || "Spielerkonto"}</small></div>
      <span className={account.status === "blocked" ? styles.warn : styles.ok}>{account.status === "blocked" ? "Gesperrt" : account.verified ? "Aktiv" : "E-Mail ausstehend"}</span>
    </div>
    {account.campaigns.length ? <ul className={styles.memberships}>{account.campaigns.map(c => <MembershipLine key={c.id} accountId={account.id} item={c} self={self} />)}</ul>
      : <p className={styles.muted}>Keiner Kampagne zugeordnet.</p>}
    {!self && account.status === "active" && <AssignForm accountId={account.id} campaigns={free} />}
  </li>;
}

export function AdminDashboard({ operatorName, selfId, gm, accounts, campaigns }: Props) {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const [query, setQuery] = useState("");
  const active = sections.find(s => "#" + s.id === hash)?.id ?? "uebersicht";
  const pending = gm.requests.filter(r => r.status === "pending");
  const decided = gm.requests.filter(r => r.status !== "pending");
  const activeGms = gm.entitlements.filter(e => e.status === "active");
  const shown = accounts.filter(a => a.displayName.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className={styles.shell}>
    <aside className={styles.sidebar} aria-label="Betreiber-Navigation">
      <a className={styles.brand} href="/admin"><img src="/images/chroniplay-profil-logo.webp" alt="ChroniPlay" width={180} height={60} /><span>Betreiber</span></a>
      <nav>{sections.map(s => <a key={s.id} href={"#" + s.id} aria-current={active === s.id ? "page" : undefined}>
        <span>{s.label}</span>{s.id === "anfragen" && pending.length > 0 && <span className={styles.badge} aria-label={pending.length + " offen"}>{pending.length}</span>}
      </a>)}</nav>
      <div className={styles.sidebarFoot}><small>Angemeldet als {operatorName}</small><a href="/profil">Mein Profil</a><a href="/spielbereich">Zum Spielbereich</a></div>
    </aside>
    <main className={styles.main}>
      {active === "uebersicht" && <section aria-labelledby="admin-overview">
        <Hero kicker="Betreiber-Dashboard" title="Übersicht">Konten, SL-Freigaben und Kampagnen der Plattform. Jede Entscheidung wird protokolliert.</Hero>
        <h2 id="admin-overview" className={styles.visuallyHidden}>Kennzahlen</h2>
        <div className={styles.stats}>
          <a href="#anfragen" className={styles.stat} data-alert={pending.length > 0 || undefined}><strong>{pending.length}</strong><span>offene SL-Anfragen</span></a>
          <a href="#konten" className={styles.stat}><strong>{gm.counts.accounts}</strong><span>Konten{gm.counts.blocked ? ` · ${gm.counts.blocked} gesperrt` : ""}</span></a>
          <a href="#anfragen" className={styles.stat}><strong>{activeGms.length}</strong><span>freigegebene SL</span></a>
          <a href="#kampagnen" className={styles.stat}><strong>{gm.counts.campaigns}</strong><span>Kampagnen</span></a>
        </div>
        <div className={styles.panel}><h2>Wartet auf dich</h2>
          {pending.length ? <>{pending.slice(0, 3).map(r => <RequestCard key={r.id} request={r} />)}{pending.length > 3 && <a href="#anfragen">Alle {pending.length} Anfragen ansehen</a>}</>
            : <p className={styles.muted}>Nichts offen. Neue SL-Anfragen erscheinen hier und in der Seitenleiste.</p>}
        </div>
      </section>}
      {active === "anfragen" && <section aria-labelledby="admin-requests">
        <Hero kicker="Freigaben" title="SL-Anfragen">Eine Freigabe erlaubt, eigene Kampagnen anzulegen. Sie gibt keine Rechte in bestehenden Kampagnen wie der Chronik von Kleve.</Hero>
        <div className={styles.panel}><h2 id="admin-requests">Offen ({pending.length})</h2>{pending.length ? pending.map(r => <RequestCard key={r.id} request={r} />) : <p className={styles.muted}>Keine offenen Anfragen.</p>}</div>
        <div className={styles.panel}><h2>Freigegebene SL ({activeGms.length})</h2>{gm.entitlements.length ? <ul className={styles.list}>{gm.entitlements.map(e => <EntitlementRow key={e.memberId} entry={e} />)}</ul> : <p className={styles.muted}>Noch niemand freigegeben.</p>}</div>
        {decided.length > 0 && <details className={styles.panel}><summary>Verlauf ({decided.length})</summary>{decided.map(r => <RequestCard key={r.id} request={r} />)}</details>}
      </section>}
      {active === "konten" && <section aria-labelledby="admin-accounts">
        <Hero kicker="Konten" title={`Konten (${accounts.length})`}>Konten Kampagnen zuordnen, Rollen wechseln, Zugänge pausieren. E-Mail-Adressen werden hier bewusst nicht gezeigt.</Hero>
        <div className={styles.panel}>
          <div className={styles.panelHead}><h2 id="admin-accounts">Alle Konten</h2><label className={styles.search}><span className={styles.visuallyHidden}>Konten durchsuchen</span><input type="search" placeholder="Name suchen" value={query} onChange={e => setQuery(e.target.value)} /></label></div>
          {shown.length ? <ul className={styles.list}>{shown.map(a => <AccountRow key={a.id} account={a} campaigns={campaigns} self={a.id === selfId} entitled={activeGms.some(e => e.accountId === a.id)} />)}</ul> : <p className={styles.muted}>Kein Konto gefunden.</p>}
          <small className={styles.footnote}>Sperren eines ganzen Kontos und Passwort-Wiederherstellung bleiben vorerst in der <a href="/zugang/verwaltung">Zugangsverwaltung</a>.</small>
        </div>
      </section>}
      {active === "kampagnen" && <section aria-labelledby="admin-campaigns">
        <Hero kicker="Kampagnen" title="Kampagnen">Alle Kampagnen der Plattform mit ihren Mitgliedern. Inhalte der Kampagnen sieht der Betreiber hier nicht.</Hero>
        <div className={styles.cards}>{campaigns.map(c => <article key={c.id} className={styles.campaign}>
          <h2 id={c.id === campaigns[0]?.id ? "admin-campaigns" : undefined}>{c.name}</h2>
          <dl><div><dt>Spielleitung</dt><dd>{c.leaders}</dd></div><div><dt>Spieler</dt><dd>{c.players}</dd></div><div><dt>Pausiert/offen</dt><dd>{c.inactive}</dd></div></dl>
          <small>Seit {date(c.createdAt)}</small>
          <a href="/zugang/verwaltung">Einladungslinks verwalten</a>
        </article>)}</div>
        <p className={styles.muted}>Eigene Kampagnen freigegebener SL erscheinen hier, sobald das Anlegen freigeschaltet ist (Phase 4).</p>
      </section>}
    </main>
  </div>;
}
