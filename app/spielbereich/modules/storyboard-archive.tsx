"use client";
/* eslint-disable @next/next/no-img-element -- Cover pictures come from the protected /api/files endpoint. */
// Archiv of the Storyboard (redesigned 29.11.2026; since 01.12.2026 a dialog behind the ⋯ menu of the Chronik): one tab per kind with its count, calm cards with cover or sign,
// and two tools per card – restore or delete for good (after the confirmation dialog of the Storyboard).
import { useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { BookOpen, Clapperboard, Film, GitBranch, RotateCcw, Trash2, X, type LucideIcon } from "lucide-react";
import s from "./storyboard.module.css";

export type ArchiveKind = "story" | "session" | "scene" | "thread";
export type ArchiveItem = { kind: ArchiveKind; id: string; title: string; coverFileId?: string; meta?: string };
const groups: { kind: ArchiveKind; label: string; icon: LucideIcon }[] = [
  { kind: "story", label: "Bücher", icon: BookOpen },
  { kind: "session", label: "Spielabende", icon: Film },
  { kind: "scene", label: "Szenen", icon: Clapperboard },
  { kind: "thread", label: "Handlungsstränge", icon: GitBranch },
];

export function ArchiveDialog({ open, onOpenChange, container, items, busy, onRestore, onDelete }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  container: HTMLElement | null;
  items: ArchiveItem[];
  busy: boolean;
  onRestore: (item: ArchiveItem) => void;
  onDelete: (item: ArchiveItem) => void;
}) {
  const filled = groups.filter(group => items.some(item => item.kind === group.kind));
  const [chosen, setChosen] = useState<ArchiveKind | "">("");
  const active = filled.find(group => group.kind === chosen) || filled[0];
  const list = active ? items.filter(item => item.kind === active.kind).sort((a, b) => a.title.localeCompare(b.title, "de")) : [];
  return <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}><DialogPrimitive.Portal container={container}>
    <DialogPrimitive.Overlay className={s.dialogShade} />
    <DialogPrimitive.Content className={`${s.bookDialog} ${s.archiveDialog}`} aria-describedby={undefined}>
    <header className={s.bookDialogHead}>
      <div><p className={s.eyebrow}>Chronik · {items.length ? `${items.length} ${items.length === 1 ? "Eintrag" : "Einträge"}` : "leer"}</p><DialogPrimitive.Title className={s.bookDialogTitle}>Archiv</DialogPrimitive.Title></div>
      <button type="button" className={s.iconButton} onClick={() => onOpenChange(false)} aria-label="Archiv schließen"><X size={18} aria-hidden="true" /></button>
    </header>
    <div className={s.archiveBody}>
    {!active ? <p className={s.planBlank}>Nichts archiviert. Archivierte Bücher, Spielabende, Szenen und Handlungsstränge erscheinen hier und lassen sich wiederherstellen.</p> : <>
      <div className={s.archiveTabs} role="tablist" aria-label="Archiv nach Art">
        {filled.map(group => { const count = items.filter(item => item.kind === group.kind).length; return <button key={group.kind} type="button" role="tab" aria-selected={group.kind === active.kind} onClick={() => setChosen(group.kind)}>
          <group.icon size={14} aria-hidden="true" />{group.label}<small>{count}</small>
        </button>; })}
      </div>
      <section role="tabpanel" aria-label={"Archivierte " + active.label}>
        <ul className={s.archiveGrid}>{list.map(item => <li key={item.kind + ":" + item.id} className={s.archiveCard}>
          <span className={s.archiveSign} aria-hidden="true">{item.kind === "story" && item.coverFileId ? <img src={"/api/files?id=" + encodeURIComponent(item.coverFileId)} alt="" loading="lazy" /> : <active.icon size={18} />}</span>
          <span className={s.archiveText}><strong>{item.title}</strong>{item.meta && <small>{item.meta}</small>}</span>
          <span className={s.archiveTools}>
            <button type="button" disabled={busy} aria-label={"Wiederherstellen: " + item.title} title="Wiederherstellen" onClick={() => onRestore(item)}><RotateCcw size={15} aria-hidden="true" /></button>
            <button type="button" className={s.danger} disabled={busy} aria-label={"Endgültig löschen: " + item.title} title="Endgültig löschen" onClick={() => onDelete(item)}><Trash2 size={15} aria-hidden="true" /></button>
          </span>
        </li>)}</ul>
      </section>
    </>}
    </div>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal></DialogPrimitive.Root>;
}
