"use client";
/* Plattform-Öffnung Phase 1: a player asks the operator for SL access. The decision happens in the admin dashboard. */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { gmRequestStatusLabels, type GmRequestStatus } from "@/domain/gm-access";
import { accountApi } from "./account-ui";
import styles from "./profile.module.css";

type State = { state: "entitled" | "pending" | "can_request"; request: { id: string; status: GmRequestStatus; message: string; decisionReason: string | null; decidedAt: string | null; version: number; createdAt: string } | null };
const date = (s: string) => new Date(s).toLocaleDateString("de-DE", { dateStyle: "medium" });

export function GmAccessSection() {
  const [data, setData] = useState<State | null>(null), [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const load = useCallback(async () => setData(await accountApi<State>("/api/gm-access")), []);
  useEffect(() => { queueMicrotask(() => { void load().catch(e => setError((e as Error).message)); }); }, [load]);

  async function send(body: unknown, done: string) {
    setBusy(true); setError(""); setNotice("");
    try { await accountApi("/api/gm-access", "POST", body); setMessage(""); setNotice(done); await load(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send({ action: "request", message }, "Deine Anfrage ist beim Betreiber angekommen.");
  }

  const last = data?.request;
  return <section className={`${styles.card} ${styles.gmAccess}`} aria-labelledby="gm-access-title">
    <div className={styles.heading}>
      <h2 id="gm-access-title">Spielleitung werden</h2>
      <p>Mit SL-Zugang kannst du eigene Kampagnen anlegen und leiten. Der Betreiber schaltet ihn frei.</p>
    </div>
    {!data && !error && <p role="status">Wird geladen.</p>}
    {data?.state === "entitled" && <p role="status">Dein SL-Zugang ist freigeschaltet. Eigene Kampagnen anlegen kommt im nächsten Schritt.</p>}
    {data?.state === "pending" && last && <>
      <p role="status">Deine Anfrage vom {date(last.createdAt)} wartet auf die Entscheidung des Betreibers.</p>
      {last.message && <blockquote>{last.message}</blockquote>}
      <button type="button" disabled={busy} onClick={() => void send({ action: "withdraw", id: last.id, version: last.version }, "Anfrage zurückgezogen.")}>Anfrage zurückziehen</button>
    </>}
    {data?.state === "can_request" && <>
      {last && last.status !== "pending" && <p>Letzte Anfrage: {gmRequestStatusLabels[last.status]}{last.decidedAt ? " am " + date(last.decidedAt) : ""}.{last.status === "rejected" && last.decisionReason ? " Begründung: " + last.decisionReason : ""}</p>}
      <form onSubmit={submit}>
        <label>Was möchtest du leiten? (optional)
          <textarea rows={4} maxLength={1000} value={message} onChange={e => setMessage(e.target.value)} placeholder="Setting, Runde, Erfahrung als SL …" />
        </label>
        <small>{message.length}/1.000 Zeichen</small>
        <button className={styles.primary} type="submit" disabled={busy}>{busy ? "Bitte warten." : "SL-Zugang anfragen"}</button>
      </form>
    </>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
