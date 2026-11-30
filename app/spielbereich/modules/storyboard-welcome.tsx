"use client";
/* eslint-disable @next/next/no-img-element -- Prepared pictures come from the protected /api/files endpoint. */
// Szene 00 · Begrüßung (30.11.2026): the first card of every evening. It opens a small dialog for the headline, a short text
// and an image the table shows to everyone while no scene runs. Without preparation the table shows the evening title.
import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { DoorOpen, ImageOff, X } from "lucide-react";
import { emptyWelcome, welcomeLimits, type WelcomeDocument, type WelcomeView } from "@/domain/table-welcome";
import { ProtectedImageGallery } from "./protected-image-gallery";
import { PreparationUpload } from "./preparation-upload";
import s from "./storyboard.module.css";

type MediaFile = { id: string; name: string; mime: string };
const tableNote = "Wird am Tisch für alle gezeigt, solange keine Szene läuft.";

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, { method: body ? "POST" : "GET", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({})) as T & { error?: string; message?: string };
  if (!r.ok) throw new Error(d.error || d.message || "Anfrage fehlgeschlagen.");
  return d;
}

export function WelcomeCard({ sessionId, eveningTitle, files, container, onUploaded }: {
  sessionId: string;
  eveningTitle: string;
  files: MediaFile[];
  container: HTMLElement | null;
  onUploaded: (file: MediaFile) => void;
}) {
  const [welcome, setWelcome] = useState<WelcomeView | null>(null);
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<WelcomeDocument>(emptyWelcome());
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    call<{ welcome: WelcomeView }>("/api/command-center/welcome?sessionId=" + encodeURIComponent(sessionId))
      .then(data => { if (live) setWelcome(data.welcome); })
      .catch(() => { if (live) setWelcome({ sessionId, version: 0, document: emptyWelcome() }); });
    return () => { live = false; };
  }, [sessionId]);
  const doc = welcome?.document || emptyWelcome();
  const prepared = !!(doc.title.trim() || doc.text.trim() || doc.imageFileId);
  const imageMissing = !!draft.imageFileId && !files.some(file => file.id === draft.imageFileId);
  function start() { setDraft(doc); setError(""); setOpen(true); }
  async function save() {
    if (!welcome || busy) return;
    setBusy(true); setError("");
    try {
      const data = await call<{ welcome: WelcomeView }>("/api/command-center/welcome", { action: "save", sessionId, version: welcome.version, document: { ...draft, title: draft.title.trim() } });
      setWelcome(data.welcome); setOpen(false);
    } catch (issue) { setError((issue as Error).message); }
    finally { setBusy(false); }
  }
  return <li className={`${s.card} ${s.welcomeCard}`} data-readiness={prepared ? "ready" : "idea"}>
    <button type="button" className={s.cardOpen} disabled={!welcome} onClick={start} aria-label="Szene 00 öffnen: Begrüßung am Tisch">
      <span className={s.cardTop}><span className={s.cardNo}>00</span><span className={s.pill} data-readiness={prepared ? "ready" : "idea"}>{prepared ? "Vorbereitet" : "Standard"}</span></span>
      <span className={s.cardKind}><b><DoorOpen size={12} aria-hidden="true" /> Begrüßung am Tisch</b></span>
      <strong>{doc.title.trim() || eveningTitle}</strong>
      {doc.imageFileId && <span className={s.welcomeThumb}><img src={"/api/files?id=" + encodeURIComponent(doc.imageFileId)} alt="" loading="lazy" /></span>}
      <span className={s.cardText}>{doc.text.trim() || (prepared ? "" : "Läuft am Tisch, bis du die erste Szene startest. Ohne Vorbereitung zeigt der Tisch nur den Titel des Abends.")}</span>
    </button>
    <DialogPrimitive.Root open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogPrimitive.Portal container={container}>
        <div className={s.welcomePortal}>
        <DialogPrimitive.Overlay className={s.welcomeShade} />
        <DialogPrimitive.Content className={s.welcomeDialog} aria-describedby="welcome-note">
          <header className={s.welcomeHead}>
            <div><p className={s.eyebrow}>Szene 00 · kommt am Tisch an</p><DialogPrimitive.Title className={s.welcomeTitle}>Begrüßung am Tisch</DialogPrimitive.Title></div>
            <button type="button" className={s.welcomeClose} onClick={() => setOpen(false)} disabled={busy} aria-label="Begrüßung schließen"><X size={18} aria-hidden="true" /></button>
          </header>
          <div className={s.welcomeBody}>
            <p id="welcome-note" className={s.welcomeNote}>Erscheint am Tisch für alle Mitspielenden, solange keine Szene läuft. Sobald du in der Regie eine Szene startest, verschwindet sie.</p>
            <label className={s.field}><span>Überschrift</span><input value={draft.title} maxLength={welcomeLimits.title} onChange={event => setDraft({ ...draft, title: event.target.value })} placeholder={eveningTitle} /></label>
            <label className={s.field}><span>Text zur Begrüßung <small>{draft.text.length}/{welcomeLimits.text}</small></span><textarea rows={5} value={draft.text} maxLength={welcomeLimits.text} onChange={event => setDraft({ ...draft, text: event.target.value })} placeholder="Ein paar Sätze zum Ankommen: wo ihr steht, was zuletzt geschah, worauf ihr euch freuen dürft …" /></label>
            <div className={s.welcomeImageRow}>
              <span className={s.welcomePreview}>{draft.imageFileId && !imageMissing ? <img src={"/api/files?id=" + encodeURIComponent(draft.imageFileId)} alt="Begrüßungsbild" /> : <ImageOff size={24} aria-label={imageMissing ? "Bild nicht verfügbar" : "Noch kein Bild"} />}</span>
              <div className={s.coverActions}>
                <ProtectedImageGallery label={draft.imageFileId ? "Anderes Bild wählen" : "Vorhandenes Bild wählen"} files={files} selected={draft.imageFileId} disabled={busy} note={tableNote} onSelect={imageFileId => setDraft({ ...draft, imageFileId })} />
                <PreparationUpload kind="image" label="Neues Bild hochladen" note={tableNote} onUploaded={file => { onUploaded(file); setDraft(current => ({ ...current, imageFileId: file.id })); }} />
                {draft.imageFileId && <button type="button" className={s.ghost} disabled={busy} onClick={() => setDraft({ ...draft, imageFileId: "" })}>Bild entfernen</button>}
              </div>
            </div>
            {error && <p role="alert" className={s.alert}>{error}</p>}
          </div>
          <footer className={s.welcomeFoot}>
            <small>Leer lassen = der Tisch zeigt nur den Titel des Abends.</small>
            <button type="button" className={s.ghost} disabled={busy} onClick={() => setOpen(false)}>Abbrechen</button>
            <button type="button" className={s.primary} disabled={busy || !welcome} onClick={() => void save()}>{busy ? "Speichert …" : "Speichern"}</button>
          </footer>
        </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  </li>;
}
