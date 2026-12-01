"use client";
/* eslint-disable @next/next/no-img-element -- Cover pictures come from the protected /api/files endpoint. */
// Buch-Akte: the story dossier of a book. Since 30.11.2026 it opens as a dialog from the pencil in the book header
// ("Buch bearbeiten") and right after a new book is created. Every part saves on its own, as before.
import { useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Archive, BookOpen, ImageOff, PencilLine, Plus, X } from "lucide-react";
import { authoringTextMax } from "@/domain/authoring-limits";
import { richTextToPlainText } from "@/domain/location-rich-text";
import type { CommandReference, StoryDocument, StoryView } from "@/domain/command-workspace";
import { RichTextEditor, RichTextView } from "./rich-text";
import { PreparationPicker } from "./preparation-picker";
import { ProtectedImageGallery } from "./protected-image-gallery";
import { PreparationUpload } from "./preparation-upload";
import { preparationStatusNames } from "./session-overview";
import { LiteText } from "./storyboard-parts";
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

/** How many of the seven texts (summary + six sections) hold something. */
function bookFilled(story: Pick<StoryView, "summary" | "sections">) {
  return bookSections.filter(item => richTextToPlainText(story.sections[item.key] || "").trim()).length + (story.summary.trim() ? 1 : 0);
}

/** Header of the book level: cover, title, summary and the pencil that opens the Buch-Akte. */
export function BookHead({ story, title, status, evenings, busy, onEdit, onCreateEvening }: {
  story: StoryView | null;
  title: string;
  status: string;
  evenings: number;
  busy: boolean;
  onEdit: () => void;
  onCreateEvening: () => void;
}) {
  const filled = story ? bookFilled(story) : 0;
  return <header className={s.bookHead}>
    <button type="button" className={s.bookHeadCover} onClick={onEdit} aria-label={"Buch-Akte öffnen: " + title}>
      {story?.coverFileId ? <img src={"/api/files?id=" + encodeURIComponent(story.coverFileId)} alt="" /> : <BookOpen size={28} aria-hidden="true" />}
    </button>
    <div className={s.bookHeadText}>
      <p className={s.eyebrow}>Buch · {status}</p>
      <h2 id="sb-book">{title}</h2>
      {story?.summary.trim() ? <p className={s.bookHeadSummary}><LiteText value={story.summary} /></p> : <p className={s.planBlank}>Noch keine Kurzbeschreibung. Über „Buch bearbeiten“ hältst du fest, worum es geht.</p>}
      <p className={s.bookHeadMeta}>{evenings} {evenings === 1 ? "Spielabend" : "Spielabende"} · Buch-Akte {filled ? `${filled} von 7 ausgefüllt` : "noch leer"}</p>
    </div>
    <div className={s.bookHeadActions}>
      <button type="button" className={s.ghost} disabled={busy || !story} onClick={onEdit}><PencilLine size={15} aria-hidden="true" />Buch bearbeiten</button>
      <button type="button" className={s.primary} disabled={busy} onClick={onCreateEvening}><Plus size={16} aria-hidden="true" />Neuer Spielabend</button>
    </div>
  </header>;
}

export function BookDialog({ open, onOpenChange, container, story, refs, files, busy, onSave, onRename, onArchive, onUploaded }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  container: HTMLElement | null;
  story: StoryView;
  refs: CommandReference[];
  files: MediaFile[];
  busy: boolean;
  onSave: (patch: Partial<StoryDocument>, success: string) => Promise<boolean>;
  onRename: (title: string) => void;
  onArchive: () => void;
  onUploaded: (file: MediaFile) => void;
}) {
  const [editing, setEditing] = useState<SectionKey | "summary" | null>(null);
  const [draft, setDraft] = useState("");
  const [title, setTitle] = useState(story.title), [titleBase, setTitleBase] = useState(story.title);
  const [guard, setGuard] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  if (titleBase !== story.title) { setTitleBase(story.title); setTitle(story.title); }
  const original = editing === "summary" ? story.summary : editing ? story.sections[editing] || "" : "";
  const dirty = editing !== null && draft !== original;
  const labelOf = (key: SectionKey | "summary") => key === "summary" ? "Kurzbeschreibung" : bookSections.find(item => item.key === key)?.label || "Abschnitt";
  const edit = (key: SectionKey | "summary") => { setDraft(key === "summary" ? story.summary : story.sections[key] || ""); setEditing(key); setGuard(false); };
  const commitTitle = () => { const next = title.trim().slice(0, 200); if (!next) setTitle(story.title); else if (next !== story.title) onRename(next); };
  function close() { commitTitle(); setEditing(null); setGuard(false); onOpenChange(false); }
  /** Closing with an unsaved text asks inside the dialog first (browser dialogs are suppressed in the app). */
  function requestClose() { if (dirty) setGuard(true); else close(); }
  async function finish() {
    if (!editing) return;
    const ok = editing === "summary"
      ? await onSave({ summary: draft.trim() }, "Kurzbeschreibung des Buchs gespeichert.")
      : await onSave({ sections: { ...story.sections, [editing]: draft } }, labelOf(editing) + " gespeichert.");
    if (ok) { setEditing(null); setGuard(false); }
  }
  return <DialogPrimitive.Root open={open} onOpenChange={next => { if (next) onOpenChange(true); else requestClose(); }}>
    <DialogPrimitive.Portal container={container}>
      <DialogPrimitive.Overlay className={s.dialogShade} />
      <DialogPrimitive.Content ref={content} tabIndex={-1} className={s.bookDialog} aria-describedby={undefined} onOpenAutoFocus={event => { if (story.title !== "Neues Buch") { event.preventDefault(); content.current?.focus(); } }}>
        <header className={s.bookDialogHead}>
          <div><p className={s.eyebrow}>Buch-Akte · nur für die Spielleitung</p><DialogPrimitive.Title className={s.bookDialogTitle}>Buch bearbeiten</DialogPrimitive.Title></div>
          <button type="button" className={s.iconButton} onClick={requestClose} aria-label="Buch-Akte schließen"><X size={18} aria-hidden="true" /></button>
        </header>

        <div className={s.bookDialogBody}>
          <aside className={s.bookDialogSide} aria-label="Steckbrief des Buchs">
            <label className={s.field}><span>Titel des Buchs</span>
              <input value={title} maxLength={200} disabled={busy} autoFocus={story.title === "Neues Buch"} onFocus={event => { if (story.title === "Neues Buch") event.currentTarget.select(); }} onChange={event => setTitle(event.target.value)} onBlur={commitTitle} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
            </label>
            <label className={s.field}><span>Stand des Buchs</span>
              <select value={story.status === "archived" ? "draft" : story.status} disabled={busy} onChange={event => void onSave({ status: event.target.value as StoryDocument["status"] }, "Stand des Buchs gespeichert.")}>
                {bookStatuses.map(key => <option key={key} value={key}>{preparationStatusNames[key]}</option>)}
              </select>
            </label>
            <span className={s.bookDialogCover}>{story.coverFileId ? <img src={"/api/files?id=" + encodeURIComponent(story.coverFileId)} alt={"Titelbild: " + story.title} /> : <ImageOff size={26} aria-label="Noch kein Titelbild" />}</span>
            <div className={s.coverActions}>
              <ProtectedImageGallery label={story.coverFileId ? "Anderes Bild wählen" : "Vorhandenes Bild wählen"} files={files} selected={story.coverFileId} disabled={busy} onSelect={coverFileId => void onSave({ coverFileId }, "Titelbild gespeichert.")} />
              <PreparationUpload kind="image" label="Neues Titelbild hochladen" onUploaded={file => { onUploaded(file); void onSave({ coverFileId: file.id }, "Titelbild gespeichert."); }} />
              {story.coverFileId && <button type="button" className={s.ghost} disabled={busy} onClick={() => void onSave({ coverFileId: "" }, "Titelbild entfernt.")}>Titelbild entfernen</button>}
            </div>
            <button type="button" className={`${s.ghost} ${s.danger}`} disabled={busy} onClick={() => { close(); onArchive(); }}><Archive size={15} aria-hidden="true" />Buch archivieren</button>
          </aside>

          <div className={s.bookDialogMain}>
            {(["summary", ...bookSections.map(item => item.key)] as (SectionKey | "summary")[]).map(key => {
              const value = key === "summary" ? story.summary : story.sections[key] || "";
              const has = key === "summary" ? !!value.trim() : !!richTextToPlainText(value).trim();
              const placeholder = key === "summary" ? "Worum geht es in diesem Buch? Zwei, drei Sätze für die Buchkarte." : bookSections.find(item => item.key === key)?.placeholder || "";
              return <section key={key} className={s.bookDialogSection} data-open={editing === key || undefined} data-filled={has || undefined} aria-labelledby={"bd-" + key}>
                <div className={s.bookDialogSectionHead}>
                  <h3 id={"bd-" + key}>{labelOf(key)}</h3>
                  {editing !== key && <button type="button" className={s.ghost} disabled={busy || editing !== null} onClick={() => edit(key)}><PencilLine size={14} aria-hidden="true" />{has ? "Bearbeiten" : key === "summary" ? "Ergänzen" : "Schreiben"}</button>}
                </div>
                {editing === key ? key === "summary"
                  ? <form className={s.planForm} onSubmit={event => { event.preventDefault(); void finish(); }}>
                    <label><span className={s.srOnly}>Kurzbeschreibung</span><textarea autoFocus value={draft} maxLength={2000} rows={4} onChange={event => setDraft(event.target.value)} placeholder={placeholder} /></label>
                    <div className={s.planActions}><small>{draft.length}/2000</small><button type="button" className={s.ghost} onClick={() => setEditing(null)}>Abbrechen</button><button type="submit" className={s.primary} disabled={busy}>Speichern</button></div>
                  </form>
                  : <div className={s.writer}>
                    <RichTextEditor label={labelOf(key)} value={draft} onChange={setDraft} maximumPlainLength={authoringTextMax} placeholder={placeholder} advanced htmlSource compactTools preparationTools files={files} proseClassName={s.prose} />
                    <div className={s.pageActions}><button type="button" className={s.ghost} onClick={() => setEditing(null)}>Abbrechen</button><button type="button" className={s.primary} disabled={busy} onClick={() => void finish()}>Speichern</button></div>
                  </div>
                  : has ? key === "summary" ? <p className={s.planText}><LiteText value={value} /></p> : <RichTextView value={value} readable flowing className={s.prose} /> : <p className={s.planBlank}>{placeholder}</p>}
              </section>;
            })}
            <section className={s.bookDialogSection} aria-label="Originalakten des Buchs">
              <PreparationPicker label="Originalakten verknüpfen" values={story.references} options={refs} onChange={references => void onSave({ references }, "Verknüpfte Originalakten gespeichert.")} />
            </section>
          </div>
        </div>

        <footer className={s.bookDialogFoot}>
          {guard ? <p role="alert">Ungespeicherte Änderung in „{editing ? labelOf(editing) : ""}“.</p> : <small>Änderungen werden einzeln gespeichert.</small>}
          {guard && <button type="button" className={s.ghost} onClick={() => setGuard(false)}>Weiter bearbeiten</button>}
          <button type="button" className={guard ? `${s.ghost} ${s.danger}` : s.primary} onClick={guard ? close : requestClose}>{guard ? "Verwerfen und schließen" : "Fertig"}</button>
        </footer>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
