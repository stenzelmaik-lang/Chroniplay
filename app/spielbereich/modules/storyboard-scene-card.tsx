"use client";
/* eslint-disable @next/next/no-img-element -- Scene pictures come from the protected /api/files endpoint. */
// Scene card of the evening strip (01.12.2026, owner's layout): number and status, picture, plot and play time, title, place,
// overview, plot threads, the eight content areas, people and materials, the possible next scene, Kurzinfo and Bearbeiten.
// The footer keeps the order tools (arrows, drag grip) and a ⋯ menu.
import { useEffect, useState, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ArrowLeft, ArrowRight, BookOpenText, CheckCircle2, Clock, Eye, FileText, GitBranch, GripVertical, Hand, Info, Lock, MapPin, MoreHorizontal, Music, NotebookPen, PencilLine, Undo2, Users, X, type LucideIcon } from "lucide-react";
import type { SceneSummary, SceneDocument } from "@/domain/story-scene";
import { boardBlockTypes, boardKind, boardStatusNames, formatMinutes, type BoardStatus } from "@/domain/storyboard-blocks";
import { richTextToPlainText } from "@/domain/location-rich-text";
import s from "./storyboard.module.css";

type Area = { key: string; label: string; icon: LucideIcon; on: (scene: SceneSummary) => boolean };
const has = (key: string) => (scene: SceneSummary) => !!scene.preparation?.sections.includes(key);
/** The eight areas of the owner's card. "Ausgänge" counts possible consequences or a connection to a next scene. */
const areas: Area[] = [
  { key: "narration", label: "Erzählung", icon: BookOpenText, on: has("narration") },
  { key: "atmosphere", label: "Atmosphäre", icon: Music, on: has("atmosphere") },
  { key: "dialogueNotes", label: "NPCs", icon: Users, on: scene => has("dialogueNotes")(scene) || !!scene.preparation?.npcIds.length },
  { key: "interactions", label: "Interaktionen", icon: Hand, on: has("interactions") },
  { key: "secrets", label: "Geheimnisse", icon: Lock, on: has("secrets") },
  { key: "visions", label: "Visionen", icon: Eye, on: has("visions") },
  { key: "exits", label: "Ausgänge", icon: GitBranch, on: scene => has("possibleConsequences")(scene) || !!scene.board?.links?.length },
  { key: "gmNotes", label: "SL-Notizen", icon: NotebookPen, on: has("gmNotes") },
];

export function SceneCard({ scene, number, status, tone, placeName, people, materials, threadNames, next, playBadge, busy, first, last, onOpen, onOpenScene, onMove, onTakeOut }: {
  scene: SceneSummary;
  number: number;
  status: BoardStatus;
  tone: string;
  placeName: string;
  people: string[];
  materials: string[];
  threadNames: string[];
  next: { id: string; title: string; more: number } | null;
  playBadge?: ReactNode;
  busy: boolean;
  first: boolean;
  last: boolean;
  onOpen: () => void;
  onOpenScene: (id: string) => void;
  onMove: (direction: -1 | 1) => void;
  onTakeOut: () => void;
}) {
  const [info, setInfo] = useState(false);
  const kind = boardKind(scene.board), b = scene.board || {};
  const plot = kind !== "scene" ? boardBlockTypes[kind].label : b.plot === "side" ? "Nebenhandlung" : b.plot === "main" ? "Haupthandlung" : "Szene";
  const overview = scene.preparation?.overview || b.premise || scene.preparation?.narrationExcerpt || "";
  const no = String(number).padStart(2, "0");
  return <>
    <div className={s.sceneCard}>
      <div className={s.sceneCardTop}><span className={s.cardNo}>{no}</span>{playBadge}<span className={s.sceneStatus} data-readiness={tone} data-status={status}>{status === "ready" && <CheckCircle2 size={13} aria-hidden="true" />}{boardStatusNames[status]}</span></div>
      <button type="button" className={s.sceneCardHead} onClick={onOpen} aria-label={`Szene ${number} öffnen: ${scene.title}`}>
        {scene.preparation?.imageFileId ? <span className={s.sceneImage}><img src={"/api/files?id=" + encodeURIComponent(scene.preparation.imageFileId)} alt="" loading="lazy" /></span> : null}
        <span className={s.scenePlotRow}><b>{plot}{b.optional || kind === "optional" ? " · optional" : ""}</b>{b.minutes ? <span><Clock size={13} aria-hidden="true" />{formatMinutes(b.minutes)}</span> : null}</span>
        <strong className={s.sceneCardTitle}>{scene.title}</strong>
        <span className={s.cardPlace}><MapPin size={13} aria-hidden="true" />{placeName}</span>
      </button>
      <div className={s.sceneSection}>
        <p className={s.sceneLabel}>Überblick</p>
        {overview ? <p className={s.sceneOverview}>{overview}</p> : <p className={s.sceneEmpty}>Noch kein Überblick – bisher nur eine Idee.</p>}
        {threadNames.length > 0 && <><p className={s.sceneLabel} data-quiet>Handlungsstränge</p><span className={s.sceneChips}>{threadNames.map(name => <span key={name}>{name}</span>)}</span></>}
      </div>
      <ul className={s.sceneAreas} aria-label="Inhalte der Szene">
        {areas.map(area => { const on = area.on(scene); return <li key={area.key} data-on={on || undefined}><area.icon size={14} aria-hidden="true" /><span>{area.label}</span>{on && <i aria-label="vorhanden">✓</i>}</li>; })}
      </ul>
      <div className={s.scenePeople}>
        <span><Users size={14} aria-hidden="true" />{people.length ? people.slice(0, 2).join(", ") + (people.length > 2 ? ` +${people.length - 2}` : "") : <em>Keine NPCs</em>}</span>
        <span><FileText size={14} aria-hidden="true" />{materials.length ? `${materials.length} ${materials.length === 1 ? "Material" : "Materialien"}` : <em>Kein Material</em>}{b.priority === "high" && <b>Priorität hoch</b>}</span>
      </div>
      {next && <button type="button" className={s.sceneNext} onClick={() => onOpenScene(next.id)} aria-label={"Folgeszene öffnen: " + next.title}><small>Mögliche Folgeszene{next.more ? ` · +${next.more}` : ""}</small><span><GitBranch size={14} aria-hidden="true" />{next.title}<ArrowRight size={14} aria-hidden="true" /></span></button>}
      <div className={s.sceneCardActions}>
        <button type="button" className={s.ghost} onClick={() => setInfo(true)}><Info size={15} aria-hidden="true" />Kurzinfo</button>
        <button type="button" className={s.primary} onClick={onOpen} aria-label={"Bearbeiten: " + scene.title}><PencilLine size={15} aria-hidden="true" />Bearbeiten</button>
      </div>
    </div>
    <span className={s.cardMove}>
      <button type="button" aria-label={`${scene.title} nach vorne`} disabled={busy || first} onClick={() => onMove(-1)}><ArrowLeft size={15} aria-hidden="true" /></button>
      <GripVertical size={15} aria-hidden="true" className={s.grip} />
      <details className={s.cardMenu}>
        <summary aria-label={"Weitere Aktionen: " + scene.title}><MoreHorizontal size={16} aria-hidden="true" /></summary>
        <div role="menu" onClick={event => { (event.currentTarget.parentElement as HTMLDetailsElement).open = false; }}>
          <button type="button" role="menuitem" onClick={() => setInfo(true)}><Info size={14} aria-hidden="true" />Kurzinfo</button>
          <button type="button" role="menuitem" onClick={onOpen}><PencilLine size={14} aria-hidden="true" />Bearbeiten</button>
          <button type="button" role="menuitem" disabled={busy} onClick={onTakeOut}><Undo2 size={14} aria-hidden="true" />Aus dem Spielabend nehmen</button>
        </div>
      </details>
      <button type="button" aria-label={`${scene.title} nach hinten`} disabled={busy || last} onClick={() => onMove(1)}><ArrowRight size={15} aria-hidden="true" /></button>
    </span>
    {info && <SceneInfo scene={scene} number={no} plot={plot} status={boardStatusNames[status]} placeName={placeName} people={people} materials={materials} threadNames={threadNames} next={next} onClose={() => setInfo(false)} onOpen={() => { setInfo(false); onOpen(); }} />}
  </>;
}

/** Kurzinfo: everything of the scene's overview at a glance, read only. Loads the full scene once for the longer texts. */
function SceneInfo({ scene, number, plot, status, placeName, people, materials, threadNames, next, onClose, onOpen }: { scene: SceneSummary; number: string; plot: string; status: string; placeName: string; people: string[]; materials: string[]; threadNames: string[]; next: { id: string; title: string } | null; onClose: () => void; onOpen: () => void }) {
  const [full, setFull] = useState<SceneDocument | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/command-center/scenes?id=" + encodeURIComponent(scene.id)).then(r => r.ok ? r.json() as Promise<{ scene?: { document?: SceneDocument } }> : null).then(data => { if (live && data?.scene?.document) setFull(data.scene.document); }).catch(() => undefined);
    return () => { live = false; };
  }, [scene.id]);
  const c = full?.context, b = scene.board || {};
  const narration = full ? richTextToPlainText(full.narration).replace(/\s+/g, " ").trim() : scene.preparation?.narrationExcerpt || "";
  const rows: [string, string][] = [
    ["Situation", c?.situation || scene.preparation?.overview || ""],
    ["Ziel der Szene", c?.purpose || ""],
    ["Voraussetzungen", c?.prerequisites || b.triggers || ""],
    ["Grobe Idee", b.premise || ""],
    ["Stimmung", c?.tone || ""],
    ["Einstiege", (c?.entries || []).join(" · ")],
    ["Ende", c ? (c.ending === "fixed" ? "Festes Ende" : "Offenes Ende") : ""],
    ["Zeitpunkt", b.timeLabel || ""],
    ["Spielergruppe", b.lane || ""],
  ].filter((row): row is [string, string] => !!row[1].trim());
  return <DialogPrimitive.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogPrimitive.Portal>
      <div className={s.welcomePortal}>
        <DialogPrimitive.Overlay className={s.welcomeShade} />
        <DialogPrimitive.Content className={s.welcomeDialog} aria-describedby={undefined}>
          <header className={s.welcomeHead}>
            <div><p className={s.eyebrow}>Szene {number} · {plot} · {status}</p><DialogPrimitive.Title className={s.welcomeTitle}>{scene.title}</DialogPrimitive.Title></div>
            <button type="button" className={s.welcomeClose} onClick={onClose} aria-label="Kurzinfo schließen"><X size={18} aria-hidden="true" /></button>
          </header>
          <div className={s.welcomeBody}>
            {scene.preparation?.imageFileId && <span className={s.sceneImage}><img src={"/api/files?id=" + encodeURIComponent(scene.preparation.imageFileId)} alt="" /></span>}
            <p className={s.sceneInfoMeta}><span><MapPin size={13} aria-hidden="true" />{placeName}</span>{b.minutes ? <span><Clock size={13} aria-hidden="true" />{formatMinutes(b.minutes)}</span> : null}{b.priority === "high" && <span>Priorität hoch</span>}</p>
            {rows.length ? <dl className={s.sceneInfoList}>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : <p className={s.sceneEmpty}>Noch kein Überblick. Unter „Bearbeiten“ legst du Situation, Ziel und Einstiege fest.</p>}
            {narration && <div className={s.sceneInfoBlock}><p className={s.sceneLabel}>Erzählung (Anfang)</p><p>{narration.slice(0, 600)}{narration.length > 600 ? " …" : ""}</p></div>}
            <dl className={s.sceneInfoList}>
              <div><dt>NPCs</dt><dd>{people.join(", ") || "–"}</dd></div>
              <div><dt>Material</dt><dd>{materials.join(", ") || "–"}</dd></div>
              <div><dt>Handlungsstränge</dt><dd>{threadNames.join(", ") || "–"}</dd></div>
              <div><dt>Mögliche Folgeszene</dt><dd>{next?.title || "–"}</dd></div>
            </dl>
          </div>
          <footer className={s.welcomeFoot}>
            <small>Nur zum Nachlesen. Ändern über „Bearbeiten“.</small>
            <button type="button" className={s.ghost} onClick={onClose}>Schließen</button>
            <button type="button" className={s.primary} onClick={onOpen}><PencilLine size={15} aria-hidden="true" />Bearbeiten</button>
          </footer>
        </DialogPrimitive.Content>
      </div>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
