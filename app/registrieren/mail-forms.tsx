"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- Auth transitions use full navigation. */
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { accountApi } from "@/app/profil/account-ui";
import styles from "@/app/profil/account.module.css";
import { DISCORD_INVITE } from "@/domain/registration";

function Shell({ kicker, title, lead, children }: { kicker: string; title: string; lead: string; children: ReactNode }) {
  return <main className={styles.page}><header className={styles.topbar}><a href="/">ChroniPlay</a><strong>{kicker}</strong><a href="/anmelden">Anmelden</a></header>
    <div className={styles.container} style={{ maxWidth: 620 }}><header className={styles.hero}><p>CHRONIPLAY</p><h1>{title}</h1><span>{lead}</span></header><section className={styles.card}>{children}</section></div></main>;
}
// Read the one-time token from the URL fragment and remove it from the address bar at once.
function useFragmentToken() {
  const [token, setToken] = useState("");
  useEffect(() => { let active = true; void Promise.resolve(window.location.hash.slice(1)).then(raw => { if (!active) return; if (/^[A-Za-z0-9_-]{43}$/.test(raw)) setToken(raw); if (raw) window.history.replaceState(null, "", window.location.pathname); }); return () => { active = false; }; }, []);
  return [token, setToken] as const;
}
function useSubmit() {
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<void>) { setBusy(true); setError(""); try { await fn(); } catch (err) { setError(err instanceof Error ? err.message : "Bitte erneut versuchen."); } finally { setBusy(false); } }
  return { error, busy, run };
}

export function RegisterForm({ open }: { open: boolean }) {
  const { error, busy, run } = useSubmit(); const [sent, setSent] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const form = e.currentTarget, d = Object.fromEntries(new FormData(form)); await run(async () => { const r = await accountApi<{ message: string }>("/api/auth/register", "POST", { email: d.email, displayName: d.displayName, password: d.password, confirmation: d.confirmation, contribution: d.contribution, motivation: d.motivation, discordName: d.discordName, unpaid: d.unpaid === "on", joinDiscord: d.joinDiscord === "on", acceptPrivacy: d.acceptPrivacy === "on" }); form.reset(); setSent(r.message); }); }
  return <Shell kicker="MITWIRKEN" title="Bau ChroniPlay mit uns" lead="Im Moment suchen wir Menschen, die ChroniPlay gemeinsam mit uns entwickeln wollen: ehrenamtlich, ohne Bezahlung, mit eigenen Ideen. Erzähl uns, was du mitbringst. pan0ram meldet sich danach bei dir und lädt dich zu einem Gespräch im Discord ein.">
    {!open ? <><p>Die Registrierung ist im Moment noch geschlossen. ChroniPlay läuft als geschlossene Alpha; Zugänge gibt es über eine persönliche Einladung. Du willst mitwirken? Melde dich im Discord.</p><a className={styles.linkButton} href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer">Discord beitreten</a></>
      : sent ? <><p className={styles.success} role="status">{sent}</p><p>Der Bestätigungslink gilt 24 Stunden. Nach der Bestätigung liegt deine Bewerbung bei pan0ram, und du bekommst im Discord eine Einladung zum Gespräch.</p><p>Komm schon mal in die Weltenrast: Im Forum #website-entwicklung planen wir gemeinsam.</p><a className={styles.linkButton} href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer">Discord beitreten</a></>
      : <form onSubmit={submit}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <label>E-Mail<input name="email" type="email" required maxLength={320} autoComplete="email" /></label>
        <label>Anzeigename<input name="displayName" required minLength={2} maxLength={80} autoComplete="nickname" /></label>
        <label>Passwort<input name="password" type="password" minLength={12} maxLength={200} autoComplete="new-password" required /></label>
        <label>Passwort wiederholen<input name="confirmation" type="password" minLength={12} maxLength={200} autoComplete="new-password" required /></label>
        <small>Mindestens 12 Zeichen. Am besten ein langer Satz, den nur du kennst.</small>
        <label>Was bringst du mit?<textarea name="contribution" rows={4} required minLength={20} maxLength={1000} placeholder="Erfahrung und Fähigkeiten: z. B. Spielleitung, Weltenbau, Programmierung, Design, Texte, Testen …" /></label>
        <label>Was möchtest du ins Projekt einbringen?<textarea name="motivation" rows={4} required minLength={20} maxLength={1000} placeholder="Deine Ideen für ChroniPlay und woran du mitarbeiten möchtest" /></label>
        <label>Dein Discord-Name<input name="discordName" required maxLength={32} pattern="[A-Za-z0-9_.]{2,32}" autoComplete="off" placeholder="z. B. weltenbauer_42" /></label>
        <small>Darüber lädt dich pan0ram zum Gespräch ein. Noch nicht im Discord? <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer">Hier beitreten</a>.</small>
        <label className={styles.check}><input type="checkbox" name="unpaid" required /> <span>Mir ist klar: Die Mitarbeit ist ehrenamtlich und wird nicht bezahlt.</span></label>
        <label className={styles.check}><input type="checkbox" name="joinDiscord" required /> <span>Ich plane im Discord mit (Forum #website-entwicklung).</span></label>
        <label className={styles.check}><input type="checkbox" name="acceptPrivacy" required /> <span>Ich habe die <a href="/datenschutz#konto" target="_blank" rel="noopener">Datenschutzerklärung</a> gelesen.</span></label>
        <button className={styles.primary} disabled={busy}>{busy ? "Bitte warten…" : "Bewerbung absenden"}</button>
      </form>}
  </Shell>;
}

export function VerifyForm() {
  const [token, setToken] = useFragmentToken(); const { error, busy, run } = useSubmit(); const [done, setDone] = useState(false);
  async function confirm() { await run(async () => { await accountApi("/api/auth/register/verify", "POST", { token }); setToken(""); setDone(true); }); }
  return <Shell kicker="E-MAIL BESTÄTIGEN" title="Fast geschafft" lead="Ein Klick, dann ist dein Konto angelegt und deine Bewerbung abgeschickt.">
    {error && <p className={styles.error} role="alert">{error}</p>}
    {done ? <><p className={styles.success} role="status">Dein Konto ist angelegt und deine Bewerbung liegt bei pan0ram. Die Einladung zum Gespräch kommt über Discord. Anmelden kannst du dich schon jetzt.</p><a className={styles.linkButton} href="/anmelden">Jetzt anmelden</a></>
      : token ? <button className={styles.primary} disabled={busy} onClick={() => void confirm()}>{busy ? "Bitte warten…" : "E-Mail bestätigen und Konto anlegen"}</button>
      : <p>Bitte öffne den Link aus der Bestätigungsmail. Er ist 24 Stunden gültig und nur einmal nutzbar.</p>}
  </Shell>;
}

export function ForgotForm({ available }: { available: boolean }) {
  const [token, setToken] = useFragmentToken(); const { error, busy, run } = useSubmit(); const [msg, setMsg] = useState(""), [done, setDone] = useState(false);
  async function request(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const form = e.currentTarget, d = Object.fromEntries(new FormData(form)); await run(async () => { const r = await accountApi<{ message: string }>("/api/auth/password/forgot", "POST", { email: d.email }); form.reset(); setMsg(r.message); }); }
  async function reset(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const form = e.currentTarget, d = Object.fromEntries(new FormData(form)); await run(async () => { await accountApi("/api/auth/password/forgot/confirm", "POST", { token, password: d.password, confirmation: d.confirmation }); form.reset(); setToken(""); setDone(true); }); }
  return <Shell kicker="PASSWORT" title={token ? "Neues Passwort setzen" : "Passwort vergessen?"} lead={token ? "Danach sind alle bisherigen Anmeldungen beendet." : "Wir schicken dir einen Link, mit dem du ein neues Passwort setzt."}>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {done ? <><p className={styles.success} role="status">Passwort geändert. Alle alten Sitzungen sind beendet.</p><a className={styles.linkButton} href="/anmelden">Jetzt anmelden</a></>
      : token ? <form onSubmit={reset}><label>Neues Passwort<input name="password" type="password" minLength={12} maxLength={200} autoComplete="new-password" required /></label><label>Passwort wiederholen<input name="confirmation" type="password" minLength={12} maxLength={200} autoComplete="new-password" required /></label><small>12–200 Zeichen</small><button className={styles.primary} disabled={busy}>{busy ? "Bitte warten…" : "Passwort ändern"}</button></form>
      : !available ? <><p>Das Zurücksetzen per E-Mail ist hier noch nicht eingerichtet. Bitte wende dich über den bekannten vertraulichen Kontaktweg an die Projektleitung.</p><a className={styles.linkButton} href="/passwort-zuruecksetzen">Persönlichen Link einlösen</a></>
      : msg ? <p className={styles.success} role="status">{msg}</p>
      : <form onSubmit={request}><label>E-Mail deines Kontos<input name="email" type="email" required maxLength={320} autoComplete="email" /></label><button className={styles.primary} disabled={busy}>{busy ? "Bitte warten…" : "Link schicken"}</button></form>}
  </Shell>;
}
