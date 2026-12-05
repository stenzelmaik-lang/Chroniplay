"use client";
/* Plattform-Öffnung Phase 2: connect Google sign-in to the signed-in account (needs the current password). */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { accountApi } from "./account-ui";
import styles from "./profile.module.css";

type State = { available: boolean; linked: boolean; googleEmail: string | null; hasPassword: boolean };
const results: Record<string, string> = { linked: "Google ist jetzt mit deinem Konto verbunden.", taken: "Dieses Google-Konto gehört schon zu einem anderen ChroniPlay-Konto." };

export function GoogleLinkSection() {
  const [data, setData] = useState<State | null>(null), [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const load = useCallback(async () => setData(await accountApi<State>("/api/auth/google/link")), []);
  useEffect(() => { queueMicrotask(() => {
    const result = new URLSearchParams(window.location.search).get("google");
    if (result && results[result]) { (result === "taken" ? setError : setNotice)(results[result]); window.history.replaceState(null, "", window.location.pathname + window.location.hash); }
    void load().catch(e => setError((e as Error).message));
  }); }, [load]);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try { const r = await accountApi<{ url: string }>("/api/auth/google/link", "POST", { password }); setPassword(""); window.location.assign(r.url); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  }
  async function disconnect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try { await accountApi("/api/auth/google/link", "DELETE", { password }); setPassword(""); setNotice("Google wurde von deinem Konto getrennt."); await load(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  if (data && !data.available && !data.linked) return null;
  return <section className={`${styles.card} ${styles.gmAccess}`} aria-labelledby="google-link-title">
    <div className={styles.heading}>
      <h2 id="google-link-title">Anmelden mit Google</h2>
      <p>Verbinde dein Konto mit Google, dann kannst du dich auch mit einem Klick anmelden. Google bekommt dadurch keinen Zugriff auf deine Spieldaten.</p>
    </div>
    {!data && !error && <p role="status">Wird geladen.</p>}
    {data?.linked ? <>
      <p role="status">Verbunden{data.googleEmail ? ` mit ${data.googleEmail}` : ""}.</p>
      {data.hasPassword ? <form onSubmit={disconnect}>
        <label>Aktuelles Passwort zum Trennen<input type="password" autoComplete="current-password" required maxLength={200} value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button type="submit" disabled={busy}>{busy ? "Bitte warten." : "Google trennen"}</button>
      </form> : <p>Du meldest dich nur mit Google an. Zum Trennen setze zuerst über „Passwort vergessen“ ein Passwort.</p>}
    </> : data && <form onSubmit={connect}>
      {data.hasPassword ? <label>Aktuelles Passwort zur Bestätigung<input type="password" autoComplete="current-password" required maxLength={200} value={password} onChange={e => setPassword(e.target.value)} /></label> : null}
      <button className={styles.primary} type="submit" disabled={busy || !data.hasPassword}>{busy ? "Weiter zu Google …" : "Mit Google verbinden"}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
