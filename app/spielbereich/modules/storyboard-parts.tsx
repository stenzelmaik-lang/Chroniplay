"use client";
// Small presentational parts of the Storyboard (split out of storyboard.tsx on 29.11.2026, behaviour unchanged).
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Archive, CalendarDays, Clock, Film, Lightbulb, MapPin, Plus, Trash2 } from "lucide-react";
import type { SceneSummary } from "@/domain/story-scene";
import type { PreparedSession } from "@/domain/story-preparation";
import { orderedSessionScenes } from "@/domain/session-overview";
import { eveningStatusProgress, liteText, sceneStatus, type EveningStatusProgress } from "@/domain/storyboard";
import { boardBlockKinds, boardBlockTypes, boardDuration, boardKind, boardMinutesMax, formatMinutes, boardPlotNames, boardPriorities, boardPriorityNames, boardStatuses, boardStatusNames, boardTextMax, type BoardBlockKind, type BoardStatus, type SceneBoard } from "@/domain/storyboard-blocks";
import { preparationStatusNames } from "./session-overview";
import s from "./storyboard.module.css";

/** Date of an evening in German, with weekday and – when set – the time. */
export function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", ...(value.length > 10 ? { hour: "2-digit", minute: "2-digit" } : {}) });
}

/** Short SL texts with a little Markdown, shown as text with emphasis (01.12.2026). Never HTML. */
export function LiteText({ value, className, maxLines }: { value: string; className?: string; maxLines?: number }) {
  return <span className={className}>{liteText(value, maxLines).map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line.bullet && "• "}{line.segments.map((part, j) => part.bold ? <b key={j}>{part.text}</b> : part.italic ? <i key={j}>{part.text}</i> : <Fragment key={j}>{part.text}</Fragment>)}</Fragment>)}</span>;
}

/** Colour family of a status for the existing card, bar and tray styles; review and deferred get their own accents via data-status. */
export const statusTone: Record<BoardStatus, "idea" | "draft" | "ready"> = { idea: "idea", working: "draft", review: "draft", ready: "ready", deferred: "idea" };

/** Storyboard 2.0: type and status always in reach, every further property optional and folded away. */
export function BoardPanel({ board, derived, onChange, children }: { board: SceneBoard | undefined; derived: BoardStatus; onChange: (patch: Partial<SceneBoard>) => void; children?: ReactNode }) {
  const b = board || {}, kind = boardKind(board);
  const [startOpen] = useState(() => [b.premise, b.plot, b.optional, b.triggers, b.minutes, b.priority].some(value => value !== undefined && value !== "" && value !== false));
  const extras = [b.premise, b.plot, b.optional, b.triggers, b.minutes, b.priority].filter(value => value !== undefined && value !== "" && value !== false).length;
  return <section className={s.boardPanel} aria-label="Storyboard-Angaben dieser Szene">
    <div className={s.boardRow}>
      <label className={s.statusPick}><span>Typ</span>
        <select value={kind} onChange={event => onChange({ kind: event.target.value as BoardBlockKind })}>
          {boardBlockKinds.map(key => <option key={key} value={key}>{boardBlockTypes[key].label}</option>)}
        </select>
      </label>
      <label className={s.statusPick}><span>Vorbereitungsstatus</span>
        <select value={b.status || ""} data-status={b.status || derived} onChange={event => onChange({ status: (event.target.value || undefined) as BoardStatus | undefined })}>
          <option value="">Automatisch · {boardStatusNames[derived]}</option>
          {boardStatuses.map(key => <option key={key} value={key}>{boardStatusNames[key]}</option>)}
        </select>
      </label>
      <p className={s.boardHint}>{boardBlockTypes[kind].hint} Der Status beschreibt nur die Vorbereitung, nicht den Spielverlauf.</p>
    </div>
    <details className={s.boardMore} open={startOpen || undefined}>
      <summary>Weitere Angaben{extras ? ` · ${extras} ausgefüllt` : " · alle freiwillig"}</summary>
      <div className={s.boardGrid}>
        <label className={`${s.field} ${s.boardWide}`}><span>Grobe Idee</span><textarea rows={2} maxLength={boardTextMax} value={b.premise || ""} onChange={event => onChange({ premise: event.target.value })} placeholder="Worum geht es in einem Satz? …" /></label>
        <label className={s.field}><span>Handlung</span>
          <select value={b.plot || ""} onChange={event => onChange({ plot: (event.target.value || undefined) as SceneBoard["plot"] })}>
            <option value="">Nicht festgelegt</option>
            {(Object.keys(boardPlotNames) as (keyof typeof boardPlotNames)[]).map(key => <option key={key} value={key}>{boardPlotNames[key]}</option>)}
          </select>
        </label>
        <label className={s.field}><span>Priorität</span>
          <select value={b.priority || ""} onChange={event => onChange({ priority: (event.target.value || undefined) as SceneBoard["priority"] })}>
            <option value="">Nicht festgelegt</option>
            {boardPriorities.map(key => <option key={key} value={key}>{boardPriorityNames[key]}</option>)}
          </select>
        </label>
        <label className={s.field}><span>Geschätzte Spieldauer (Minuten)</span><input type="number" inputMode="numeric" min={1} max={boardMinutesMax} step={5} value={b.minutes ?? ""} onChange={event => { const n = Math.trunc(Number(event.target.value)); onChange({ minutes: event.target.value && n >= 1 ? Math.min(boardMinutesMax, n) : undefined }); }} placeholder="z. B. 30" /></label>
        <label className={s.check}><input type="checkbox" checked={b.optional === true || kind === "optional"} disabled={kind === "optional"} onChange={event => onChange({ optional: event.target.checked })} /><span>Optional – darf ausgelassen werden</span></label>
        <label className={`${s.field} ${s.boardWide}`}><span>Voraussetzungen und Auslöser</span><textarea rows={2} maxLength={boardTextMax} value={b.triggers || ""} onChange={event => onChange({ triggers: event.target.value })} placeholder="Wann oder wodurch kommt es zu dieser Szene? …" /></label>
      </div>
    </details>
    {children}
  </section>;
}

export function EditableTitle({ value, label, onCommit }: { value: string; label: string; onCommit: (title: string) => void }) {
  const [draft, setDraft] = useState(value);
  const commit = () => { const title = draft.trim().slice(0, 200); if (!title) setDraft(value); else if (title !== value) onCommit(title); };
  return <label><span className={s.srOnly}>{label}</span><TitleArea className={s.titleInput} value={draft} onChange={setDraft} onBlur={commit} onEscape={() => setDraft(value)} /></label>;
}

/** Single-line title that wraps instead of being cut off on narrow screens; Enter commits. */
export function TitleArea({ value, onChange, onBlur, onEscape, className, id }: { value: string; onChange: (value: string) => void; onBlur?: () => void; onEscape?: () => void; className: string; id?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; });
  useEffect(() => { const fit = () => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; } }; window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit); }, []);
  return <textarea ref={ref} id={id} rows={1} className={className} value={value} maxLength={200} onChange={event => onChange(event.target.value.replace(/\s*[\r\n]+\s*/g, " "))} onBlur={onBlur} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } if (event.key === "Escape") onEscape?.(); }} />;
}

const progressOrder: BoardStatus[] = ["ready", "review", "working", "idea", "deferred"];
export function ProgressBar({ progress }: { progress: EveningStatusProgress }) {
  if (!progress.total) return <p className={s.progressText}>Noch keine Szene geplant.</p>;
  const parts = progressOrder.filter(key => progress[key]).map(key => `${progress[key]} ${boardStatusNames[key]}`);
  return <div className={s.progress} aria-label={`${progress.ready} von ${progress.total} Szenen spielbereit. ${parts.join(", ")}`}>
    <span className={s.progressBar}>{progressOrder.map(key => progress[key] ? <span key={key} data-readiness={statusTone[key]} data-status={key} style={{ flexGrow: progress[key] }} /> : null)}</span>
    <small>{progress.ready} von {progress.total} {progress.total === 1 ? "Szene" : "Szenen"} spielbereit{progressOrder.filter(key => key !== "ready" && progress[key]).map(key => ` · ${progress[key]} ${boardStatusNames[key]}`).join("")}</small>
  </div>;
}

/** Shelf of evening cards (30.11.2026: larger cards with date, scene count, play time, summary and places). The status shows only where it differs from the shelf title. */
export function EveningShelf({ title, sessions, scenes, onOpen, onCreate, busy, onArchive, onDelete, nextId = "", placeName }: { title: string; sessions: PreparedSession[]; scenes: SceneSummary[]; onOpen: (id: string) => void; onCreate?: () => void; busy: boolean; onArchive?: (session: PreparedSession) => void; onDelete?: (session: PreparedSession) => void; nextId?: string; placeName?: (id: string) => string | undefined }) {
  if (!sessions.length && !onCreate) return title ? null : <p className={s.empty}>Dieses Buch hat noch keinen Spielabend. Lege oben den ersten an.</p>;
  return <section className={s.shelfBlock}>
    {title && <h3><Film size={16} aria-hidden="true" /> {title} <small>{sessions.length}</small></h3>}
    <ul className={s.eveningGrid}>{sessions.map(session => {
      const list = orderedSessionScenes(session.id, session.document, scenes), progress = eveningStatusProgress(session.id, session.document, scenes);
      const doc = session.document, status = preparationStatusNames[doc.status], duration = boardDuration(list.map(scene => scene.board));
      const places = doc.placeIds.map(id => placeName?.(id)).filter((name): name is string => !!name);
      return <li key={session.id} className={s.cardWithTools}><button type="button" className={s.eveningCard} data-next={session.id === nextId || undefined} onClick={() => onOpen(session.id)}>
        <span className={s.eveningTop}>
          <span className={s.eveningDate}><CalendarDays size={13} aria-hidden="true" />{doc.date ? formatDate(doc.date) : "Noch kein Termin"}</span>
          {session.id === nextId && <span className={s.nextBadge}>Als Nächstes</span>}
          {status !== title && <span className={s.eveningStatus}>{status}</span>}
        </span>
        <strong>{doc.title}</strong>
        {doc.summary.trim() ? <LiteText className={s.eveningSummary} value={doc.summary} maxLines={8} /> : <span className={s.eveningBlank}>Noch kein Kurzüberblick – im Spielabend unter „Für diesen Abend geplant“ ergänzen.</span>}
        <span className={s.eveningFacts}>
          <span><Film size={13} aria-hidden="true" />{list.length} {list.length === 1 ? "Szene" : "Szenen"}</span>
          {duration.estimated > 0 && <span><Clock size={13} aria-hidden="true" />ca. {formatMinutes(duration.minutes)}</span>}
          {doc.placeIds.length > 0 && <span><MapPin size={13} aria-hidden="true" />{places.length ? places.slice(0, 2).join(", ") + (doc.placeIds.length > 2 ? ` +${doc.placeIds.length - 2}` : "") : doc.placeIds.length + (doc.placeIds.length === 1 ? " Ort" : " Orte")}</span>}
        </span>
        {list.length > 0 && <span className={s.scenePeek} aria-label="Szenen dieses Abends">{list.slice(0, 4).map((scene, index) => <span key={scene.id} data-readiness={statusTone[sceneStatus(scene)]}><em>{String(index + 1).padStart(2, "0")}</em>{scene.title}</span>)}{list.length > 4 && <span className={s.scenePeekMore}>und {list.length - 4} weitere</span>}</span>}
        <ProgressBar progress={progress} />
      </button>{(onArchive || onDelete) && <span className={s.cardTools}>
        {onArchive && <button type="button" disabled={busy} aria-label={"Archivieren: " + session.document.title} title="Archivieren" onClick={() => onArchive(session)}><Archive size={15} aria-hidden="true" /></button>}
        {onDelete && <button type="button" className={s.danger} disabled={busy} aria-label={"Löschen: " + session.document.title} title="Endgültig löschen" onClick={() => onDelete(session)}><Trash2 size={15} aria-hidden="true" /></button>}
      </span>}</li>;
    })}</ul>
    {onCreate && <button type="button" className={s.primary} disabled={busy} onClick={onCreate}><Plus size={16} aria-hidden="true" />Spielabend ohne Buch anlegen</button>}
  </section>;
}

export function IdeaTray({ scenes, onOpen, onPlace, busy }: { scenes: SceneSummary[]; onOpen: (id: string) => void; onPlace?: (id: string) => void; busy?: boolean }) {
  if (!scenes.length) return null;
  return <section className={s.tray} aria-label="Ideenablage">
    <h3><Lightbulb size={16} aria-hidden="true" />Ideenablage <small>Szenen dieses Buchs ohne Spielabend</small></h3>
    <ul>{scenes.map(scene => <li key={scene.id} data-readiness={statusTone[sceneStatus(scene)]}>
      <button type="button" className={s.trayOpen} onClick={() => onOpen(scene.id)}><strong>{scene.title}</strong><small>{boardKind(scene.board) !== "scene" ? boardBlockTypes[boardKind(scene.board)].label + " · " : ""}{boardStatusNames[sceneStatus(scene)]}</small></button>
      {onPlace && <button type="button" className={s.trayPlace} disabled={busy} onClick={() => onPlace(scene.id)} aria-label={`In den Abend holen: ${scene.title}`}><Plus size={14} aria-hidden="true" />In den Abend</button>}
    </li>)}</ul>
  </section>;
}
