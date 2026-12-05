"use client";
/* eslint-disable @next/next/no-img-element -- The brand mark is a small static asset. */
import { useState, type FormEvent } from "react";
import styles from "./admin.module.css";

/** Step-up before the Betreiber-Dashboard opens: the password is checked again, the unlock lasts 30 minutes. */
export function UnlockScreen({ name }: { name: string }) {
  const [password, setPassword] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/unlock", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Entsperren fehlgeschlagen.");
      setPassword(""); window.location.reload();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <main className={styles.unlock}>
    <form className={styles.unlockCard} onSubmit={submit}>
      <img src="/images/chroniplay-profil-logo.webp" alt="ChroniPlay" width={200} height={67} />
      <p className={styles.kicker}>Betreiberbereich</p>
      <h1>Bitte bestätigen</h1>
      <p>Hallo {name}. Der Betreiberbereich zeigt Konten und Plattformdaten. Gib zur Sicherheit dein Passwort erneut ein. Die Freigabe gilt 30 Minuten und nur auf diesem Gerät.</p>
      <label>Passwort<input type="password" autoComplete="current-password" required maxLength={200} value={password} onChange={e => setPassword(e.target.value)} autoFocus /></label>
      <button type="submit" className={styles.primary} disabled={busy || !password}>{busy ? "Wird geprüft …" : "Entsperren"}</button>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <a href="/profil">Zurück zum Profil</a>
    </form>
  </main>;
}
