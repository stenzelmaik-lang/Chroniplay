"use client";
/* eslint-disable @next/next/no-img-element -- The brand mark is a small static asset. */
/* Betreiber-Dashboard (Plattform-Öffnung Phase 1): overview, SL requests, accounts with campaign assignment, campaigns. */
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import type { ContributorApplication } from "@/server/registration";
import { contributorStatusLabels } from "@/domain/registration";
import { roleLabels } from "@/domain/account-access";
import { gmRequestStatusLabels } from "@/domain/gm-access";
import type { adminCampaigns, GmAdminEntitlement, GmAdminRequest } from "@/server/gm-access";
import type { platformUserOverview } from "@/server/platform-users";
import type { CloudMetrics, platformMetrics } from "@/server/operator-metrics";
import { Chart, Meter } from "./charts";
import styles from "./admin.module.css";

type Accounts = Awaited<ReturnType<typeof platformUserOverview>>;
type Campaigns = Awaited<ReturnType<typeof adminCampaigns>>;
type Platform = Awaited<ReturnType<typeof platformMetrics>>;
type Props = {
  operatorName: string; selfId: string; elevatedUntil: string; applications: ContributorApplication[]; accounts: Accounts; campaigns: Campaigns; platform: Platform; cloud: CloudMetrics;
  gm: { requests: GmAdminRequest[]; entitlements: GmAdminEntitlement[]; counts: { accounts: number; blocked: number; campaigns: number } };
};
const sections = [
  { id: "uebersicht", label: "Übersicht" },
  { id: "nutzer", label: "Nutzer & Wachstum" },
  { id: "anfragen", label: "Warteliste & Anfragen" },
  { id: "konten", label: "Konten" },
  { id: "kampagnen", label: "Kampagnen" },
  { id: "server", label: "Server & Traffic" },
  { id: "sicherheit", label: "Sicherheit" },
] as const;
const num = (n: number) => n.toLocaleString("de-DE");
const bytes = (n: number | null) => n === null ? "–" : n < 1024 ** 2 ? (n / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " KB" : n < 1024 ** 3 ? (n / 1024 ** 2).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " MB" : (n / 1024 ** 3).toLocaleString("de-DE", { maximumFractionDigits: 2 }) + " GB";
const shortDay = (day: string) => day.slice(8, 10) + "." + day.slice(5, 7) + ".";
const longDay = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
const securityLabels: Record<string, string> = {
  "operator.unlocked": "Betreiberbereich entsperrt", "gm_access.requested": "SL-Zugang angefragt", "gm_access.approved": "SL-Zugang freigegeben",
  "gm_access.rejected": "SL-Anfrage abgelehnt", "gm_access.withdrawn": "SL-Anfrage zurückgezogen", "gm_access.revoked": "SL-Zugang widerrufen",
  "campaign_membership.assigned": "Kampagne zugeordnet", "campaign_membership.status_changed": "Kampagnenzugang geändert",
  "campaign_membership.role_changed": "Kampagnenrolle geändert", "account.status_changed": "Konto gesperrt/entsperrt",
  "invitation.issued": "Einladung erstellt", "invitation.accepted": "Einladung angenommen", "recovery.issued": "Wiederherstellung erstellt", "password.recovered": "Passwort wiederhergestellt",
};
const Kpi = ({ value, label, hint, href, alert }: { value: string; label: string; hint?: string; href?: string; alert?: boolean }) =>
  href ? <a href={href} className={styles.stat} data-alert={alert || undefined}><strong>{value}</strong><span>{label}</span>{hint && <small>{hint}</small>}</a>
    : <div className={styles.stat} data-alert={alert || undefined}><strong>{value}</strong><span>{label}</span>{hint && <small>{hint}</small>}</div>;

function ServerSection({ cloud, platform }: { cloud: CloudMetrics; platform: Platform }) {
  const storage = <div className={styles.stats}>
    <Kpi value={bytes(platform.database.sizeBytes)} label="Datenbank (D1)" hint="Größe laut Datenbank" />
    <Kpi value={num(platform.platform.files)} label="Dateien" hint={bytes(platform.platform.fileBytes) + " hochgeladen"} />
    {cloud.configured && cloud.ok && <Kpi value={bytes(cloud.r2Bytes)} label="Medienspeicher (R2)" hint={cloud.r2Objects === null ? "" : num(cloud.r2Objects) + " Objekte"} />}
  </div>;
  if (!cloud.configured) return <>{storage}<div className={styles.panel}><h2>Live-Daten von Cloudflare</h2>
    <p className={styles.muted}>Für Requests, Fehler, CPU-Zeit und Datenbankabfragen braucht der Worker einen Lese-Schlüssel für Cloudflare-Analytics. Er wird als geheimer Wert hinterlegt, nie im Code:</p>
    <ol className={styles.steps}><li>Cloudflare → Mein Profil → API-Token → „Token erstellen“ → Vorlage „Benutzerdefiniert“.</li><li>Berechtigung nur: Konto · Account Analytics · Lesen. Keine weiteren Rechte.</li><li>Als Secret <code>CF_ANALYTICS_TOKEN</code> und die Konto-ID als <code>CF_ACCOUNT_ID</code> am Worker hinterlegen.</li></ol>
  </div></>;
  if (!cloud.ok) return <>{storage}<div className={styles.panel}><h2>Live-Daten von Cloudflare</h2><p role="alert" className={styles.error}>Gerade nicht abrufbar: {cloud.error}</p></div></>;
  const errorRate = cloud.requests24 ? (cloud.errors24 / cloud.requests24) * 100 : 0;
  return <>
    <div className={styles.stats}>
      <Kpi value={num(cloud.requests24)} label="Requests (24 h)" />
      <Kpi value={errorRate.toLocaleString("de-DE", { maximumFractionDigits: 2 }) + " %"} label="Fehlerquote (24 h)" hint={num(cloud.errors24) + " Fehler"} alert={errorRate >= 1} />
      <Kpi value={cloud.cpuP50 === null ? "–" : cloud.cpuP50.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " ms"} label="CPU-Zeit Median" hint={cloud.cpuP99 === null ? "" : "99 % unter " + cloud.cpuP99.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " ms"} />
      <Kpi value={num(cloud.days.reduce((t, d) => t + d.d1Reads + d.d1Writes, 0))} label="Datenbankabfragen (7 Tage)" />
    </div>
    <div className={styles.chartGrid}>
      <Chart kind="line" title="Traffic" description="Requests pro Stunde, letzte 24 Stunden" points={cloud.hours.map(h => ({ label: h.hour.slice(11, 13) + " Uhr", value: h.requests, detail: new Date(h.hour + ":00:00Z").toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" }) }))} />
      <Chart kind="line" tone="alert" title="Fehler" description="Fehlerhafte Requests pro Stunde" points={cloud.hours.map(h => ({ label: h.hour.slice(11, 13) + " Uhr", value: h.errors, detail: new Date(h.hour + ":00:00Z").toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" }) }))} />
      <Chart title="Requests pro Tag" description="Letzte 7 Tage" points={cloud.days.map(d => ({ label: shortDay(d.day), value: d.requests, detail: longDay(d.day) }))} />
      <Chart title="Datenbank-Lesezugriffe" description="D1-Leseabfragen pro Tag, 7 Tage" points={cloud.days.map(d => ({ label: shortDay(d.day), value: d.d1Reads, detail: longDay(d.day) }))} />
    </div>
    {storage}
    <small className={styles.footnote}>Quelle: Cloudflare-Analytics, abgerufen {date(cloud.fetchedAt)}, wird 5 Minuten zwischengespeichert. Werte sind zusammengefasst, ohne IP-Adressen.</small>
  </>;
}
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

function ApplicationCard({ app }: { app: ContributorApplication }) {
  const { busy, error, run } = useAction();
  const set = (status: "invited" | "declined" | "new") => void run("/api/admin/contributors", { userId: app.id, status, version: app.version });
  return <article className={styles.request} data-status={app.status === "new" ? "pending" : app.status}>
    <header><strong>{app.displayName}</strong><span className={styles.tag}>{contributorStatusLabels[app.status]}</span></header>
    <small>Beworben {date(app.createdAt)} · Discord: <b>{app.discordName}</b>{app.decidedAt ? " · geändert " + date(app.decidedAt) : ""}</small>
    <p className={styles.muted}>Bringt mit</p><blockquote>{app.contribution}</blockquote>
    <p className={styles.muted}>Möchte einbringen</p><blockquote>{app.motivation}</blockquote>
    <div className={styles.actions}>
      {app.status !== "invited" && <button type="button" className={styles.primary} disabled={busy} onClick={() => set("invited")}>Zum Gespräch eingeladen</button>}
      {app.status !== "declined" && <button type="button" disabled={busy} onClick={() => set("declined")}>Absagen</button>}
      {app.status !== "new" && <button type="button" disabled={busy} onClick={() => set("new")}>Zurück auf neu</button>}
    </div>
    {error && <p role="alert" className={styles.error}>{error}</p>}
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

export function AdminDashboard({ operatorName, selfId, elevatedUntil, applications, gm, accounts, campaigns, platform, cloud }: Props) {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const [query, setQuery] = useState("");
  const active = sections.find(s => "#" + s.id === hash)?.id ?? "uebersicht";
  const pending = gm.requests.filter(r => r.status === "pending");
  const newApps = applications.filter(a => a.status === "new");
  const decided = gm.requests.filter(r => r.status !== "pending");
  const activeGms = gm.entitlements.filter(e => e.status === "active");
  const shown = accounts.filter(a => a.displayName.toLowerCase().includes(query.trim().toLowerCase()));
  const waiting = pending.length + platform.waiting.pendingMemberships + platform.waiting.openInvitations;
  const signups = platform.signupsPerDay.map(d => ({ label: shortDay(d.day), value: d.value, detail: longDay(d.day) }));
  const logins = platform.loginsPerDay.map(d => ({ label: shortDay(d.day), value: d.value, detail: longDay(d.day) }));
  async function lock() { await fetch("/api/admin/unlock", { method: "DELETE" }).catch(() => null); window.location.reload(); }
  return <div className={styles.shell}>
    <aside className={styles.sidebar} aria-label="Betreiber-Navigation">
      <a className={styles.brand} href="/admin"><img src="/images/chroniplay-profil-logo.webp" alt="ChroniPlay" width={180} height={60} /><span>Betreiber</span></a>
      <nav>{sections.map(s => <a key={s.id} href={"#" + s.id} aria-current={active === s.id ? "page" : undefined}>
        <span>{s.label}</span>{s.id === "anfragen" && pending.length + newApps.length > 0 && <span className={styles.badge} aria-label={(pending.length + newApps.length) + " offen"}>{pending.length + newApps.length}</span>}
      </a>)}</nav>
      <div className={styles.sidebarFoot}>
        <small>Angemeldet als {operatorName}</small>
        <small>Entsperrt bis {new Date(elevatedUntil).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr</small>
        <button type="button" onClick={() => void lock()}>Jetzt sperren</button>
        <a href="/profil">Mein Profil</a><a href="/spielbereich">Zum Spielbereich</a>
      </div>
    </aside>
    <main className={styles.main}>
      {active === "uebersicht" && <section aria-labelledby="admin-overview">
        <Hero kicker="Betreiber-Dashboard" title="Übersicht">Der Zustand der Plattform auf einen Blick. Alle Zahlen sind zusammengefasst, ohne persönliche Daten.</Hero>
        <h2 id="admin-overview" className={styles.visuallyHidden}>Kennzahlen</h2>
        <div className={styles.stats}>
          <Kpi value={num(platform.activity.online)} label="gerade online" hint="aktiv in den letzten 5 Minuten" />
          <Kpi value={num(platform.accounts.total)} label="registrierte Konten" hint={`+${num(platform.accounts.new7)} in 7 Tagen`} href="#nutzer" />
          <Kpi value={num(waiting)} label="auf der Warteliste" hint="SL-Anfragen, offene Freigaben, Einladungen" href="#anfragen" alert={pending.length > 0} />
          <Kpi value={num(platform.platform.campaigns)} label="Kampagnen" hint={`${num(activeGms.length)} freigegebene SL`} href="#kampagnen" />
        </div>
        <div className={styles.chartGrid}>
          <Chart title="Neue Konten" description="Registrierungen pro Tag, 30 Tage" points={signups} />
          <Chart kind="line" title="Anmeldungen" description="Logins pro Tag, 30 Tage" points={logins} />
        </div>
        <div className={styles.panel}><h2>Wartet auf dich</h2>
          {pending.length ? <>{pending.slice(0, 3).map(r => <RequestCard key={r.id} request={r} />)}{pending.length > 3 && <a href="#anfragen">Alle {pending.length} Anfragen ansehen</a>}</>
            : <p className={styles.muted}>Keine offenen SL-Anfragen.{platform.waiting.feedbackOpen ? ` ${platform.waiting.feedbackOpen} Feedback-Meldungen sind offen.` : ""}</p>}
        </div>
        <div className={styles.panel}><h2>Server</h2>
          {cloud.configured && cloud.ok ? <p>{num(cloud.requests24)} Requests in 24 Stunden, Fehlerquote {(cloud.requests24 ? cloud.errors24 / cloud.requests24 * 100 : 0).toLocaleString("de-DE", { maximumFractionDigits: 2 })} %, CPU-Median {cloud.cpuP50?.toLocaleString("de-DE", { maximumFractionDigits: 1 }) ?? "–"} ms. <a href="#server">Details</a></p>
            : <p className={styles.muted}>Datenbank {bytes(platform.database.sizeBytes)}. Live-Traffic ist noch nicht verbunden. <a href="#server">Einrichten</a></p>}
        </div>
      </section>}
      {active === "nutzer" && <section aria-labelledby="admin-users">
        <Hero kicker="Nutzer & Wachstum" title="Wer ist dabei?">Registrierungen, aktive Nutzer und Beteiligung. Aktiv heißt: mit einer Sitzung auf der Plattform unterwegs.</Hero>
        <h2 id="admin-users" className={styles.visuallyHidden}>Nutzerkennzahlen</h2>
        <div className={styles.stats}>
          <Kpi value={num(platform.activity.active24)} label="aktiv heute" hint="letzte 24 Stunden" />
          <Kpi value={num(platform.activity.active7)} label="aktiv diese Woche" hint="letzte 7 Tage" />
          <Kpi value={num(platform.activity.active30)} label="aktiv im Monat" hint="letzte 30 Tage" />
          <Kpi value={num(platform.accounts.new30)} label="neu in 30 Tagen" />
        </div>
        <div className={styles.chartGrid}>
          <Chart title="Neue Konten" description="Registrierungen pro Tag, 30 Tage" points={signups} />
          <Chart kind="line" title="Anmeldungen" description="Logins pro Tag, 30 Tage" points={logins} />
        </div>
        <div className={styles.panel}><h2>Beteiligung</h2>
          <div className={styles.meters}>
            <Meter label="Aktiv im Monat" value={platform.activity.active30} max={platform.accounts.total} hint="Anteil aller Konten" />
            <Meter label="E-Mail bestätigt" value={platform.accounts.verified} max={platform.accounts.total} />
            <Meter label="In mindestens einer Kampagne" value={accounts.filter(a => a.campaigns.some(c => c.status === "active")).length} max={platform.accounts.total} />
            <Meter label="Gesperrt" value={platform.accounts.blocked} max={platform.accounts.total} />
          </div>
          <small className={styles.footnote}>{num(platform.platform.evenings30)} Spielabende in den letzten 30 Tagen.</small>
        </div>
      </section>}
      {active === "anfragen" && <section aria-labelledby="admin-requests">
        <Hero kicker="Warteliste" title="Warteliste & Anfragen">Wer mitmachen möchte: SL-Anfragen, Kampagnenzugänge, die noch freigegeben werden müssen, und offene Einladungen.</Hero>
        <div className={styles.stats}>
          <Kpi value={num(newApps.length)} label="Bewerbungen neu" hint="Mitwirkende, ehrenamtlich" alert={newApps.length > 0} />
          <Kpi value={num(pending.length)} label="SL-Anfragen offen" alert={pending.length > 0} />
          <Kpi value={num(platform.waiting.pendingMemberships)} label="Kampagnenzugänge offen" hint="warten auf die Spielleitung" />
          <Kpi value={num(platform.waiting.openInvitations)} label="Einladungen offen" hint="noch nicht angenommen" />
          <Kpi value={num(platform.waiting.unconfirmedRegistrations)} label="Registrierungen unbestätigt" hint="warten auf die E-Mail-Bestätigung" />
          <Kpi value={num(platform.waiting.feedbackOpen)} label="Feedback offen" />
        </div>
        <div className={styles.panel}><h2>Bewerbungen zum Mitwirken ({applications.length})</h2><p className={styles.muted}>Ehrenamtlich, ohne Bezahlung. Lade passende Leute im Discord zum Gespräch ein und halte den Stand hier fest.</p>{applications.length ? applications.map(a => <ApplicationCard key={a.id} app={a} />) : <p className={styles.muted}>Noch keine Bewerbungen.</p>}</div>
        <div className={styles.panel}><h2 id="admin-requests">SL-Anfragen ({pending.length})</h2>{pending.length ? pending.map(r => <RequestCard key={r.id} request={r} />) : <p className={styles.muted}>Keine offenen Anfragen.</p>}</div>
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
        <h2 id="admin-campaigns" className={styles.visuallyHidden}>Kampagnenliste</h2>
        <div className={styles.cards}>{campaigns.map(c => <article key={c.id} className={styles.campaign}>
          <h3>{c.name}</h3>
          <dl><div><dt>Spielleitung</dt><dd>{c.leaders}</dd></div><div><dt>Spieler</dt><dd>{c.players}</dd></div><div><dt>Pausiert/offen</dt><dd>{c.inactive}</dd></div></dl>
          <small>Seit {date(c.createdAt)}</small>
          <a href="/zugang/verwaltung">Einladungslinks verwalten</a>
        </article>)}</div>
        <p className={styles.muted}>Eigene Kampagnen freigegebener SL erscheinen hier, sobald das Anlegen freigeschaltet ist.</p>
      </section>}
      {active === "server" && <section aria-labelledby="admin-server">
        <Hero kicker="Server & Traffic" title="Leistung und Auslastung">Requests, Fehler, Rechenzeit und Speicher des Workers. Zusammengefasste Werte, keine Besucherdaten.</Hero>
        <h2 id="admin-server" className={styles.visuallyHidden}>Serverkennzahlen</h2>
        <ServerSection cloud={cloud} platform={platform} />
      </section>}
      {active === "sicherheit" && <section aria-labelledby="admin-security">
        <Hero kicker="Sicherheit" title="Sicherheit & Datenschutz">Was in den letzten 24 Stunden passiert ist und wie der Betreiberbereich geschützt ist.</Hero>
        <div className={styles.stats}>
          <Kpi value={num(platform.security.rateLimited)} label="gebremste Anmeldeversuche" hint="nach 5 Fehlversuchen 15 Min. gesperrt" alert={platform.security.rateLimited > 0} />
          <Kpi value={num(platform.security.events24.reduce((t, e) => t + e.value, 0))} label="Sicherheitsereignisse (24 h)" />
          <Kpi value={num(platform.accounts.blocked)} label="gesperrte Konten" />
        </div>
        <div className={styles.panel}><h2 id="admin-security">Ereignisse der letzten 24 Stunden</h2>
          {platform.security.events24.length ? <table className={styles.table}><thead><tr><th scope="col">Ereignis</th><th scope="col">Anzahl</th></tr></thead>
            <tbody>{platform.security.events24.map(e => <tr key={e.action}><td>{securityLabels[e.action] ?? e.action}</td><td>{num(e.value)}</td></tr>)}</tbody></table>
            : <p className={styles.muted}>Keine Ereignisse.</p>}
        </div>
        <div className={styles.panel}><h2>So ist der Betreiberbereich geschützt</h2>
          <ul className={styles.checks}>
            <li>Nur dein Konto: Plattformadmin-Rolle und feste Betreiber-Kennung am Server. Alle anderen sehen eine leere 404-Seite.</li>
            <li>Passwort-Bestätigung pro Sitzung, 30 Minuten gültig, jederzeit sperrbar. Jede Entsperrung wird protokolliert.</li>
            <li>Passwörter mit PBKDF2-SHA-256 und 600.000 Runden gehasht, Sitzungen nur als SHA-256-Hash gespeichert, Cookies HttpOnly, Secure und SameSite.</li>
            <li>Übertragung nur per HTTPS mit HSTS. Schreibaktionen prüfen Herkunft, Rechte und Version serverseitig.</li>
            <li>Keine E-Mail-Adressen, IP-Adressen oder Spielinhalte im Dashboard; Zahlen nur zusammengefasst.</li>
          </ul>
        </div>
      </section>}
    </main>
  </div>;
}
