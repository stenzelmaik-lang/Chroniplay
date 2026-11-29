"use client";
/* eslint-disable @next/next/no-img-element -- Cover pictures come from the protected /api/files endpoint. */
// Buch-Akte: the story dossier of a book (summary, the six sections, linked originals, status). Until 29.11.2026 it was
// only reachable in the classic preparation view; the Storyboard shows it folded on the book level.
import { useState } from "react";
import { Archive, ImageOff, PencilLine } from "lucide-react";
import { authoringTextMax } from "@/domain/authoring-limits";
import { richTextToPlainText } from "@/domain/location-rich-text";
import type { CommandReference, StoryDocument, StoryView } from "@/domain/command-workspace";
import { RichTextEditor, RichTextView } from "./rich-text";
import { PreparationPicker } from "./preparation-picker";
import { ProtectedImageGallery } from "./protected-image-gallery";
import { PreparationUpload } from "./preparation-upload";
import { preparationStatusNames } from "./session-overview";
import s from "./storyboard.module.css";

type SectionKey = keyof StoryDocument["sections"];
type MediaFile = { id: string; name: string; mime: string };
/** Same labels and order as the classic view, so nothing reads differently after the switch. */
export const bookSections: { key: SectionKey; label: string; placeholder: string }[] = [
  { key: "background", label: "Geschichte", placeholder: "Wie kam es dazu? Vorgeschichte und Lage …" },
  { key: "core", label: "Roter Faden / Konflikt", placeholder: "Worum dreht sich das Buch, was steht auf dem Spiel? …" },
  { key: "secrets", label: "Geheimnisse", placeholder: "Was wissen die Spieler noch nicht? …" },
  { key: "clues", label: "Hinweise", placeholder: "Welche Spuren führen zu den Geheimnissen? …" },
  { key: "consequences", label: "Mögliche Folgen", placeholder: "Was passiert, wenn die Runde eingreift oder nicht? …" },
  { key: "notes", label: "SL-Notizen", placeholder: "Alles Weitere, nur für dich …" },
];
const bookStatuses = ["draft", "ready", "active", "completed"] as const;

export function BookFile({ story, refs, files, busy, onSave, onArchive, onUploaded }: {
  story: StoryView;
  refs: CommandReference[];
  files: MediaFile[];
  busy: boolean;
  onSave: (patch: Partial<StoryDocument>, success: string) => Promise<boolean>;
  onArchive: () => void;
  onUploaded: (file: MediaFile) => void;
}) {
  const [editing, setEditing] = useState<SectionKey | "summary" | null>(null);
  const [draft, setDraft] = useState("");
  const filled = bookSections.filter(item => richTextToPlainText(story.sections[item.key] || "").trim()).length + (story.summary.trim() ? 1 : 0);
  const edit = (key: SectionKey | "summary") => { setDraft(key === "summary" ? story.summary : story.sections[key] || ""); setEditing(key); };
  async function finish() {
    if (!editing) return;
    const ok = editing === "summary"
      ? await onSave({ summary: draft.trim() }, "Kurzbeschreibung des Buchs gespeichert.")
      : await onSave({ sections: { ...story.sections, [editing]: draft } }, (bookSections.find(item => item.key === editing)?.label || "Abschnitt") + " gespeichert.");
    if (ok) setEditing(null);
  }
  return <details className={s.bookFile}>
    <summary>Buch-Akte <small>Hintergrund, Geheimnisse, Hinweise · {filled ? `${filled} ausgefüllt` : "noch leer"}</small></summary>
    <div className={s.bookFileBody}>
      <div className={s.bookFileRow}>
        <label className={s.statusPick}><span>Stand des Buchs</span>
          <select value={story.status === "archived" ? "draft" : story.status} disabled={busy} onChange={event => void onSave({ status: event.target.value as StoryDocument["status"] }, "Stand des Buchs gespeichert.")}>
            {bookStatuses.map(key => <option key={key} value={key}>{preparationStatusNames[key]}</option>)}
          </select>
        </label>
        <button type="button" className={`${s.ghost} ${s.danger}`} disabled={busy} onClick={onArchive}><Archive size={15} aria-hidden="true" />Buch archivieren</button>
      </div>

      <section className={s.bookFileSection} aria-labelledby="bf-cover">
        <h4 id="bf-cover">Titelbild</h4>
        <div className={s.coverPick}>
          <span className={s.bookCover}>{story.coverFileId ? <img src={"/api/files?id=" + encodeURIComponent(story.coverFileId)} alt={"Titelbild: " + story.title} /> : <ImageOff size={22} aria-label="Noch kein Titelbild" />}</span>
          <div className={s.coverActions}>
            <p>Erscheint auf der Buchkarte der Chronik. Nur für die Spielleitung.</p>
            <ProtectedImageGallery label={story.coverFileId ? "Anderes Bild wählen" : "Vorhandenes Bild wählen"} files={files} selected={story.coverFileId} disabled={busy} onSelect={coverFileId => void onSave({ coverFileId }, "Titelbild gespeichert.")} />
            <PreparationUpload kind="image" label="Neues Titelbild hochladen" onUploaded={file => { onUploaded(file); void onSave({ coverFileId: file.id }, "Titelbild gespeichert."); }} />
            {story.coverFileId && <button type="button" className={s.ghost} disabled={busy} onClick={() => void onSave({ coverFileId: "" }, "Titelbild entfernt.")}>Titelbild entfernen</button>}
          </div>
        </div>
      </section>

      <section className={s.bookFileSection} aria-labelledby="bf-summary">
        <h4 id="bf-summary">Kurzbeschreibung</h4>
        {editing === "summary" ? <form className={s.planForm} onSubmit={event => { event.preventDefault(); void finish(); }}>
          <label><span className={s.srOnly}>Kurzbeschreibung</span><textarea autoFocus value={draft} maxLength={2000} rows={4} onChange={event => setDraft(event.target.value)} placeholder="Worum geht es in diesem Buch? …" /></label>
          <div className={s.planActions}><small>{draft.length}/2000</small><button type="button" className={s.ghost} onClick={() => setEditing(null)}>Abbrechen</button><button type="submit" className={s.primary} disabled={busy}>Speichern</button></div>
        </form> : <>
          {story.summary.trim() ? <p className={s.planText}>{story.summary}</p> : <p className={s.planBlank}>Noch keine Kurzbeschreibung.</p>}
          <div className={s.pageActions}><button type="button" className={s.ghost} disabled={busy || editing !== null} onClick={() => edit("summary")}><PencilLine size={15} aria-hidden="true" />{story.summary.trim() ? "Bearbeiten" : "Ergänzen"}</button></div>
        </>}
      </section>

      {bookSections.map(item => {
        const value = story.sections[item.key] || "", has = !!richTextToPlainText(value).trim();
        return <section key={item.key} className={s.bookFileSection} aria-labelledby={"bf-" + item.key}>
          <h4 id={"bf-" + item.key}>{item.label}</h4>
          {editing === item.key ? <div className={s.writer}>
            <RichTextEditor label={item.label} value={draft} onChange={setDraft} maximumPlainLength={authoringTextMax} placeholder={item.placeholder} advanced htmlSource compactTools preparationTools files={files} proseClassName={s.prose} />
            <div className={s.pageActions}><button type="button" className={s.ghost} onClick={() => setEditing(null)}>Abbrechen</button><button type="button" className={s.primary} disabled={busy} onClick={() => void finish()}>Speichern</button></div>
          </div> : <>
            {has ? <RichTextView value={value} readable flowing className={s.prose} /> : <p className={s.planBlank}>{item.placeholder}</p>}
            <div className={s.pageActions}><button type="button" className={s.ghost} disabled={busy || editing !== null} onClick={() => edit(item.key)}><PencilLine size={15} aria-hidden="true" />{has ? "Bearbeiten" : "Schreiben"}</button></div>
          </>}
        </section>;
      })}

      <section className={s.bookFileSection} aria-label="Originalakten des Buchs">
        <PreparationPicker label="Originalakten verknüpfen" values={story.references} options={refs} onChange={references => void onSave({ references }, "Verknüpfte Originalakten gespeichert.")} />
      </section>
    </div>
  </details>;
}
