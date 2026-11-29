"use client";
// Archiv of the Storyboard: archived books, evenings and scenes can be restored or deleted for good.
// Until 29.11.2026 this was only possible in the classic preparation view.
import { Archive, RotateCcw, Trash2 } from "lucide-react";
import s from "./storyboard.module.css";

export type ArchiveKind = "story" | "session" | "scene" | "thread";
export type ArchiveItem = { kind: ArchiveKind; id: string; title: string };
const groups: { kind: ArchiveKind; label: string }[] = [
  { kind: "story", label: "Bücher" },
  { kind: "session", label: "Spielabende" },
  { kind: "scene", label: "Szenen" },
  { kind: "thread", label: "Handlungsstränge" },
];

export function ArchiveShelf({ items, busy, onRestore, onDelete }: {
  items: ArchiveItem[];
  busy: boolean;
  onRestore: (item: ArchiveItem) => void;
  onDelete: (item: ArchiveItem) => void;
}) {
  return <details className={s.archiveShelf}>
    <summary><Archive size={15} aria-hidden="true" />Archiv <small>{items.length ? `${items.length} ${items.length === 1 ? "Eintrag" : "Einträge"}` : "leer"}</small></summary>
    {!items.length ? <p className={s.planBlank}>Nichts archiviert. Archivierte Bücher, Spielabende und Szenen erscheinen hier und lassen sich wiederherstellen.</p> : groups.map(group => {
      const list = items.filter(item => item.kind === group.kind).sort((a, b) => a.title.localeCompare(b.title, "de"));
      if (!list.length) return null;
      return <section key={group.kind} aria-label={"Archivierte " + group.label}>
        <h4>{group.label} <small>{list.length}</small></h4>
        <ul className={s.archiveList}>{list.map(item => <li key={item.kind + ":" + item.id}>
          <strong>{item.title}</strong>
          <span>
            <button type="button" className={s.ghost} disabled={busy} onClick={() => onRestore(item)}><RotateCcw size={14} aria-hidden="true" />Wiederherstellen</button>
            <button type="button" className={`${s.ghost} ${s.danger}`} disabled={busy} onClick={() => onDelete(item)}><Trash2 size={14} aria-hidden="true" />Endgültig löschen</button>
          </span>
        </li>)}</ul>
      </section>;
    })}
  </details>;
}
