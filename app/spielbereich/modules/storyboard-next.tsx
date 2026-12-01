"use client";
// "Als Nächstes" on the Chronik (29.11.2026): the next planned evening and the last edited scene, so the SL sees at once
// where to continue. Read only; opening goes through the Storyboard's own navigation.
import type { ReactNode } from "react";
import { CalendarDays, Film, RotateCcw } from "lucide-react";
import type { SceneSummary } from "@/domain/story-scene";
import type { PreparedSession } from "@/domain/story-preparation";
import { eveningStatusProgress, nextEvening } from "@/domain/storyboard";
import { ProgressBar, formatDate } from "./storyboard-parts";
import s from "./storyboard.module.css";

type Book = { id: string; title: string };
type Resume = { book: string; evening: string; scene: string; title: string };

export function NextUp({ sessions, scenes, books, resume, onOpenEvening, onResume, middle }: {
  sessions: PreparedSession[];
  scenes: SceneSummary[];
  books: Book[];
  resume: Resume | null;
  onOpenEvening: (session: PreparedSession, bookId: string) => void;
  onResume: () => void;
  /** Work row of the Chronik (01.12.2026): the plot threads sit between the next evening and the last scene. */
  middle?: ReactNode;
}) {
  const next = nextEvening(sessions);
  if (!next && !resume?.scene && !middle) return null;
  const book = next ? books.find(item => next.session.document.storyIds.includes(item.id)) : undefined;
  return <section className={s.nextUp} data-columns={[!!next, !!middle, !!resume?.scene].filter(Boolean).length} aria-label="Arbeitsebene">
    {next && <div className={s.nextMain}>
      <p className={s.eyebrow}>{next.upcoming ? "Als Nächstes" : "Zuletzt in Arbeit"}</p>
      <h3>{next.session.document.title}</h3>
      <p className={s.nextMeta}>
        <span><CalendarDays size={14} aria-hidden="true" />{next.session.document.date ? formatDate(next.session.document.date) : "Noch kein Termin"}</span>
        <span>{book ? book.title : "Ohne Buch"}</span>
      </p>
      <ProgressBar progress={eveningStatusProgress(next.session.id, next.session.document, scenes)} />
      <div><button type="button" className={s.primary} onClick={() => onOpenEvening(next.session, book?.id || "")}><Film size={16} aria-hidden="true" />Abend öffnen</button></div>
    </div>}
    {middle}
    {resume?.scene && <div className={s.nextResume}>
      <p className={s.eyebrow}>Zuletzt bearbeitet</p>
      <strong>{resume.title}</strong>
      <div><button type="button" className={s.ghost} onClick={onResume}><RotateCcw size={15} aria-hidden="true" />Weiterarbeiten</button></div>
    </div>}
  </section>;
}
