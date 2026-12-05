"use client";
// Orte-Werkstatt: flat, numbered outline of one Hauptort. Every entry can be opened, renamed, moved up/down,
// dragged to another place, given a new Raum and put into the recoverable Papierkorb (with "Rückgängig").
// The stored model stays unchanged: Hauptort → Bereich → Raum, Erkenntnisse daneben, stable ids, soft delete.
import { ArrowDown, ArrowUp, ArchiveRestore, CornerDownRight, GripVertical, Lightbulb, MapPin, MoreHorizontal, Pencil, Plus, RefreshCw, Search, Trash2, Undo2 } from "lucide-react";
import { type DragEvent, type FormEvent, type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { allowedParentLevel, buildLocationOutline, type OutlineLevel, type OutlineRow, stepTarget, subtreeIds } from "@/domain/location-outline";
import { api } from "./api-client";
import styles from "./location-outline.module.css";

export type OutlineEntry = {
  id: string; locationId: string; parentId: string | null; level: OutlineLevel; position: number; revision: number;
  title: string; lifecycle: string; visibility?: string; groupPublication: string; groupDiscovery: string;
};
type Place = { id: string; title: string; lifecycle?: string };
type Creating = { level: OutlineLevel; parentId: string; afterId: string | null };

const levelName: Record<OutlineLevel, string> = { location: "Hauptort", area: "Bereich", room: "Raum", information: "Erkenntnis" };
// Tree status for the group of players. A section never handled by the CMS (no release row) shows its original
// text (Grundfassung) once discovered; the server projection treats it the same way.
export const treeReach = (item: OutlineEntry) => item.visibility === "gm" ? "sl" : item.groupPublication === "publish" ? (item.groupDiscovery === "hidden" ? "draft" : "table") : item.groupPublication === "draft" && item.groupDiscovery !== "hidden" ? "table" : "draft";
export const treeStatus = (item: OutlineEntry) => item.visibility === "gm" ? "nur für dich" : item.groupPublication === "publish" ? (item.groupDiscovery === "hidden" ? "freigegeben, noch unentdeckt" : "freigegeben") : item.groupPublication === "block" ? "gesperrt" : item.groupPublication === "revoke" ? "verborgen" : item.groupDiscovery !== "hidden" ? "Grundfassung sichtbar" : "noch nicht freigegeben";
const reachLabel = (reach: string) => reach === "sl" ? "Nur für dich" : reach === "table" ? "Spieler sehen das" : "Spieler sehen das noch nicht";

export function LocationOutline({ placeId, places, nodes, selectedId, publisher, busy, loading, guard, onSelect, onPlaceChange, onNewPlace, onCreate, onReload }: {
  placeId: string; places: Place[]; nodes: OutlineEntry[]; selectedId: string; publisher: boolean; busy: boolean; loading: boolean;
  /** Resolves false when unsaved editor changes must stay. */
  guard: () => Promise<boolean>;
  onSelect: (id: string) => void; onPlaceChange: (id: string) => void; onNewPlace: () => void;
  onCreate: (level: OutlineLevel, parentId: string, title: string) => Promise<boolean>;
  /** Reloads the tree; `select` names the entry to open afterwards. */
  onReload: (select?: string, placeId?: string) => Promise<void>;
}) {
  const outline = useMemo(() => buildLocationOutline(nodes), [nodes]);
  const byId = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);
  const [search, setSearch] = useState("");
  const [working, setWorking] = useState(false);
  const [menuFor, setMenuFor] = useState("");
  const [menuAt, setMenuAt] = useState<{ top: number; right: number; up: boolean }>({ top: 0, right: 0, up: false });
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [moving, setMoving] = useState<{ id: string; parentId: string } | null>(null);
  const [creating, setCreating] = useState<Creating | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [dragId, setDragId] = useState("");
  const [dropHint, setDropHint] = useState<{ id: string; mode: "before" | "after" | "into" } | null>(null);
  const [trash, setTrash] = useState<{ open: boolean; items: OutlineEntry[]; places: Place[]; loaded: boolean }>({ open: false, items: [], places: [], loaded: false });
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());
  const disabled = busy || working || loading;
  const root = outline.root;
  const counts = useMemo(() => ({
    areas: outline.sections.filter(row => row.node.level === "area").length,
    rooms: outline.sections.filter(row => row.node.level === "room").length,
    insights: outline.insights.length,
  }), [outline]);
  const needle = search.trim().toLocaleLowerCase("de-DE");
  const matches = (row: OutlineRow<OutlineEntry>) => !needle || `${row.number} ${row.node.title} ${row.parentTitle}`.toLocaleLowerCase("de-DE").includes(needle);
  const sections = outline.sections.filter(matches);
  const insights = outline.insights.filter(matches);

  useEffect(() => { rowRefs.current.get(selectedId)?.scrollIntoView({ block: "nearest" }); }, [selectedId]);
  useEffect(() => {
    if (!menuFor) return;
    const close = (event: MouseEvent | globalThis.KeyboardEvent) => {
      if (event instanceof globalThis.KeyboardEvent && event.key !== "Escape") return;
      if (event instanceof MouseEvent && (event.target as HTMLElement | null)?.closest?.("[data-outline-menu]")) return;
      setMenuFor("");
    };
    const hide = () => setMenuFor("");
    window.addEventListener("mousedown", close); window.addEventListener("keydown", close); window.addEventListener("resize", hide); window.addEventListener("scroll", hide, true);
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", close); window.removeEventListener("resize", hide); window.removeEventListener("scroll", hide, true); };
  }, [menuFor]);

  const structure = useCallback(async <T,>(body: Record<string, unknown>) =>
    api<T>("/api/cms/location-structure", "POST", { reason: "Orte-Werkstatt: Gliederung bearbeitet", ...body }), []);

  async function run(task: () => Promise<void>) {
    if (disabled) return;
    setWorking(true); setMenuFor("");
    try { await task(); }
    catch (error) {
      const status = (error as { status?: number }).status;
      toast.error(status === 409 ? "Jemand hat den Ort inzwischen geändert. Die Gliederung wurde neu geladen, bitte versuch es noch einmal." : (error as Error).message);
      if (status === 409) await onReload().catch(() => {});
    } finally { setWorking(false); }
  }

  async function step(row: OutlineRow<OutlineEntry>, direction: -1 | 1) {
    const target = stepTarget(row.siblings, row.node.id, direction);
    if (!target) return;
    await run(async () => {
      await structure({ action: "reorder", entityId: row.node.id, expectedRevision: row.node.revision, beforeId: target.beforeId });
      await onReload(selectedId);
      window.requestAnimationFrame(() => rowRefs.current.get(row.node.id)?.focus());
    });
  }

  async function remove(entry: OutlineEntry) {
    if (!(await guard())) return;
    const affected = subtreeIds(nodes, entry.id).length - 1;
    await run(async () => {
      const result = await structure<{ revision: number; locationId: string }>({ action: "remove", entityId: entry.id, expectedRevision: entry.revision });
      const fallback = entry.id === selectedId || subtreeIds(nodes, entry.id).includes(selectedId) ? (entry.parentId ?? "") : selectedId;
      if (entry.level === "location") await onReload(undefined, "");
      else await onReload(fallback);
      setTrash(current => ({ ...current, loaded: false }));
      const restore = async () => {
        try {
          await structure({ action: "restore", entityId: entry.id, expectedRevision: result.revision, reason: "Orte-Werkstatt: Löschen rückgängig gemacht" });
          await onReload(entry.id, entry.locationId);
          setTrash(current => ({ ...current, loaded: false }));
          toast.success(`„${entry.title}“ ist wieder da.`);
        } catch (error) { toast.error(`Rückgängig war nicht mehr möglich: ${(error as Error).message} Du findest den Eintrag im Papierkorb.`); }
      };
      toast(`„${entry.title}“ liegt im Papierkorb`, {
        description: affected ? `Mit ${affected} ${affected === 1 ? "Untereintrag" : "Untereinträgen"}. Texte, Bilder und Freigaben bleiben erhalten.` : "Texte, Bilder und Freigaben bleiben erhalten.",
        duration: 12000,
        action: { label: "Rückgängig", onClick: () => { void restore(); } },
      });
    });
  }

  async function rename(event: FormEvent) {
    event.preventDefault();
    if (!renaming) return;
    const entry = byId.get(renaming.id), title = renaming.title.trim();
    if (!entry || !title || title === entry.title) { setRenaming(null); return; }
    await run(async () => {
      await structure({ action: "rename", entityId: entry.id, expectedRevision: entry.revision, title });
      setRenaming(null);
      await onReload(selectedId);
      toast.success("Name in der Gliederung geändert. Der freigegebene Spielertext bleibt, bis du eine neue Fassung freigibst.");
    });
  }

  async function moveTo(entry: OutlineEntry, parentId: string, beforeId: string | null = null) {
    if (!(await guard())) return;
    await run(async () => {
      if (parentId !== entry.parentId) {
        const moved = await structure<{ revision: number }>({ action: "move", entityId: entry.id, expectedRevision: entry.revision, parentId });
        if (beforeId) await structure({ action: "reorder", entityId: entry.id, expectedRevision: moved.revision, beforeId });
        toast.success(`„${entry.title}“ gehört jetzt zu „${byId.get(parentId)?.title ?? "dem Ziel"}“.`);
      } else {
        await structure({ action: "reorder", entityId: entry.id, expectedRevision: entry.revision, beforeId });
      }
      setMoving(null);
      await onReload(selectedId);
    });
  }

  async function submitCreation(event: FormEvent) {
    event.preventDefault();
    if (!creating || !newTitle.trim() || disabled) return;
    setWorking(true);
    try { if (await onCreate(creating.level, creating.parentId, newTitle.trim())) { setCreating(null); setNewTitle(""); } }
    finally { setWorking(false); }
  }
  async function beginCreation(next: Creating) {
    setMenuFor("");
    if (!(await guard())) return;
    setCreating(next); setNewTitle("");
  }

  async function loadTrash() {
    try {
      const [tree, catalog] = await Promise.all([
        placeId ? api<{ nodes: OutlineEntry[] }>(`/api/cms/locations?place=${encodeURIComponent(placeId)}&includeInactive=1`) : Promise.resolve({ nodes: [] as OutlineEntry[] }),
        api<{ locations: Place[] }>("/api/cms/locations?includeInactive=1"),
      ]);
      const all = new Map(tree.nodes.map(node => [node.id, node]));
      // Only the entry that was deleted is listed; its sub-entries come back with it.
      const items = tree.nodes.filter(node => node.lifecycle !== "active" && node.level !== "location" && (!node.parentId || all.get(node.parentId)?.lifecycle === "active"));
      setTrash(current => ({ ...current, items, places: catalog.locations.filter(place => place.lifecycle && place.lifecycle !== "active"), loaded: true }));
    } catch (error) { toast.error((error as Error).message); }
  }
  useEffect(() => { if (trash.open && !trash.loaded) { const timer = window.setTimeout(() => { void loadTrash(); }, 0); return () => window.clearTimeout(timer); } });
  useEffect(() => { const timer = window.setTimeout(() => setTrash(current => ({ ...current, loaded: false })), 0); return () => window.clearTimeout(timer); }, [placeId]);

  async function restoreEntry(entry: { id: string; title: string; revision?: number }, locationId: string) {
    await run(async () => {
      let revision = entry.revision;
      if (revision === undefined) {
        const tree = await api<{ nodes: OutlineEntry[] }>(`/api/cms/locations?place=${encodeURIComponent(locationId)}&includeInactive=1`);
        revision = tree.nodes.find(node => node.id === entry.id)?.revision;
      }
      if (revision === undefined) throw new Error("Der Eintrag wurde nicht mehr gefunden.");
      await structure({ action: "restore", entityId: entry.id, expectedRevision: revision, reason: "Orte-Werkstatt: aus dem Papierkorb geholt" });
      await onReload(entry.id, locationId);
      setTrash(current => ({ ...current, loaded: false }));
      toast.success(`„${entry.title}“ ist wiederhergestellt.`);
    });
  }

  // Drag and drop: drop on the upper/lower half of a sibling reorders, drop on a fitting parent moves into it.
  function dropMode(target: OutlineEntry, event: DragEvent<HTMLElement>): "before" | "after" | "into" | null {
    const dragged = byId.get(dragId);
    if (!dragged || dragged.id === target.id || subtreeIds(nodes, dragged.id).includes(target.id)) return null;
    const box = event.currentTarget.getBoundingClientRect(), upper = event.clientY < box.top + box.height / 2;
    if (target.level === dragged.level) return upper ? "before" : "after";
    if (allowedParentLevel(dragged.level).includes(target.level)) return "into";
    return null;
  }
  function onDragOver(target: OutlineEntry, event: DragEvent<HTMLElement>) {
    const mode = dropMode(target, event);
    if (!mode) { if (dropHint?.id === target.id) setDropHint(null); return; }
    event.preventDefault(); event.dataTransfer.dropEffect = "move";
    if (dropHint?.id !== target.id || dropHint.mode !== mode) setDropHint({ id: target.id, mode });
  }
  async function onDrop(target: OutlineEntry, event: DragEvent<HTMLElement>) {
    event.preventDefault();
    const mode = dropMode(target, event), dragged = byId.get(dragId);
    setDropHint(null); setDragId("");
    if (!mode || !dragged) return;
    if (mode === "into") { await moveTo(dragged, target.id); return; }
    const siblings = nodes.filter(node => node.parentId === target.parentId && node.level === target.level && node.lifecycle === "active").sort((x, y) => x.position - y.position || x.title.localeCompare(y.title, "de-DE")).map(node => node.id).filter(id => id !== dragged.id);
    const beforeId = mode === "before" ? target.id : siblings[siblings.indexOf(target.id) + 1] ?? null;
    await moveTo(dragged, target.parentId ?? "", beforeId);
  }

  function onRowKey(row: OutlineRow<OutlineEntry>, event: KeyboardEvent<HTMLButtonElement>) {
    if (!publisher) return;
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) { event.preventDefault(); void step(row, event.key === "ArrowUp" ? -1 : 1); }
    else if (event.key === "Delete") { event.preventDefault(); void remove(row.node); }
    else if (event.key === "F2") { event.preventDefault(); setRenaming({ id: row.node.id, title: row.node.title }); }
  }

  const moveTargets = (entry: OutlineEntry) => {
    const levels = allowedParentLevel(entry.level), blocked = new Set(subtreeIds(nodes, entry.id));
    return [root, ...outline.sections.map(row => row.node)].filter((node): node is OutlineEntry => Boolean(node && levels.includes(node.level) && !blocked.has(node.id)));
  };
  const numberOf = (id: string) => outline.sections.find(row => row.node.id === id)?.number ?? "";

  function creationForm(level: OutlineLevel) {
    const parent = creating ? byId.get(creating.parentId) : undefined;
    return <form className={styles.createRow} data-level={level} onSubmit={event => void submitCreation(event)}>
      <label><span className="sr-only">Name {levelName[level] === "Erkenntnis" ? "der Erkenntnis" : levelName[level] === "Raum" ? "des Raums" : "des Bereichs"}</span>
        <input autoFocus required maxLength={160} value={newTitle} disabled={working} onChange={event => setNewTitle(event.target.value)} onKeyDown={event => { if (event.key === "Escape") { setCreating(null); setNewTitle(""); } }}
          placeholder={level === "area" ? "Neuer Bereich, z. B. Hinterhof" : level === "room" ? "Neuer Raum, z. B. Tresen" : "Neue Erkenntnis, z. B. Spuren am Tor"} /></label>
      <small>{level === "information" ? `Gehört zu „${parent?.title ?? ""}“ und bleibt verborgen, bis du sie freigibst.` : `${levelName[level]} in „${parent?.title ?? ""}“. Der erste Entwurf bleibt unveröffentlicht.`}</small>
      <div><button type="button" className="button" onClick={() => { setCreating(null); setNewTitle(""); }} disabled={working}>Abbrechen</button><button type="submit" className="button primary" disabled={working || !newTitle.trim()}><Plus size={14} aria-hidden="true" /> Anlegen</button></div>
    </form>;
  }

  function entryRow(row: OutlineRow<OutlineEntry>, kind: "section" | "insight") {
    const entry = row.node, reach = treeReach(entry), selected = entry.id === selectedId;
    const canUp = row.index > 0, canDown = row.index < row.siblings.length - 1;
    const hint = dropHint?.id === entry.id ? dropHint.mode : undefined;
    return <li key={entry.id} className={styles.entry} data-level={entry.level} data-kind={kind} data-selected={selected || undefined} data-drop={hint} data-dragging={dragId === entry.id || undefined}
      onDragOver={publisher ? event => onDragOver(entry, event) : undefined} onDragLeave={() => { if (dropHint?.id === entry.id) setDropHint(null); }} onDrop={publisher ? event => void onDrop(entry, event) : undefined}>
      {publisher && <span className={styles.grip} draggable={!disabled} aria-hidden="true" title="Ziehen zum Verschieben"
        onDragStart={event => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", entry.id); setDragId(entry.id); }} onDragEnd={() => { setDragId(""); setDropHint(null); }}><GripVertical size={15} /></span>}
      {renaming?.id === entry.id ? <form className={styles.renameForm} onSubmit={event => void rename(event)}>
        <label><span className="sr-only">Name in der Gliederung</span><input autoFocus maxLength={160} value={renaming.title} disabled={working} onChange={event => setRenaming({ id: entry.id, title: event.target.value })} onKeyDown={event => { if (event.key === "Escape") setRenaming(null); }} /></label>
        <button type="submit" className="button primary" disabled={working || !renaming.title.trim()}>Speichern</button><button type="button" className="button" onClick={() => setRenaming(null)}>Abbrechen</button>
      </form> : <button type="button" className={styles.entryMain} ref={element => { if (element) rowRefs.current.set(entry.id, element); else rowRefs.current.delete(entry.id); }}
        aria-current={selected ? "true" : undefined} aria-keyshortcuts={publisher ? "Alt+ArrowUp Alt+ArrowDown F2 Delete" : undefined}
        onClick={() => onSelect(entry.id)} onDoubleClick={() => { if (publisher) setRenaming({ id: entry.id, title: entry.title }); }} onKeyDown={event => onRowKey(row, event)}>
        {kind === "section" ? <span className={styles.number}>{row.number}</span> : <Lightbulb size={14} className={styles.insightIcon} aria-hidden="true" />}
        <span className={styles.copy}>
          <strong>{entry.title}</strong>
          <small>{kind === "insight" ? <>bei {row.parentTitle}</> : levelName[entry.level]} · <span data-reach={reach}>{treeStatus(entry)}</span></small>
        </span>
        <i className={styles.reach} data-reach={reach} title={reachLabel(reach)} aria-label={reachLabel(reach)} />
      </button>}
      {publisher && renaming?.id !== entry.id && <span className={styles.tools} data-open={menuFor === entry.id || undefined}>
        <button type="button" className={styles.tool} aria-label={`„${entry.title}“ nach oben`} title="Nach oben (Alt+↑)" disabled={disabled || !canUp || !!needle} onClick={() => void step(row, -1)}><ArrowUp size={14} /></button>
        <button type="button" className={styles.tool} aria-label={`„${entry.title}“ nach unten`} title="Nach unten (Alt+↓)" disabled={disabled || !canDown || !!needle} onClick={() => void step(row, 1)}><ArrowDown size={14} /></button>
        <span className={styles.menuWrap} data-outline-menu>
          <button type="button" className={styles.tool} aria-haspopup="menu" aria-expanded={menuFor === entry.id} aria-label={`Weitere Aktionen für „${entry.title}“`} title="Weitere Aktionen" disabled={disabled} onClick={event => { const box = event.currentTarget.getBoundingClientRect(), up = box.bottom > window.innerHeight - 240; setMenuAt({ top: up ? box.top - 4 : box.bottom + 4, right: Math.max(8, window.innerWidth - box.right), up }); setMenuFor(current => current === entry.id ? "" : entry.id); }}><MoreHorizontal size={15} /></button>
        </span>
      </span>}
      {moving?.id === entry.id && <form className={styles.moveForm} onSubmit={event => { event.preventDefault(); if (moving.parentId && moving.parentId !== entry.parentId) void moveTo(entry, moving.parentId); else setMoving(null); }}>
        <label className="field"><span>„{entry.title}“ gehört künftig zu</span><select autoFocus value={moving.parentId} onChange={event => setMoving({ id: entry.id, parentId: event.target.value })}>
          {moveTargets(entry).map(target => <option key={target.id} value={target.id}>{target.level === "location" ? "Hauptort · " : `${numberOf(target.id)} `}{target.title}{target.id === entry.parentId ? " (bisher)" : ""}</option>)}
        </select></label>
        <div><button type="button" className="button" onClick={() => setMoving(null)}>Abbrechen</button><button type="submit" className="button primary" disabled={working || !moving.parentId || moving.parentId === entry.parentId}>Verschieben</button></div>
      </form>}
      {creating?.afterId === entry.id && creationForm(creating.level)}
    </li>;
  }

  function actionMenu() {
    const entry = byId.get(menuFor);
    if (!entry) return null;
    // Rendered into <body>: transformed ancestors would otherwise move a fixed menu away from its button.
    return createPortal(<span data-outline-menu className={styles.menu} role="menu" data-up={menuAt.up || undefined} style={{ top: menuAt.top, right: menuAt.right }}>
            <button type="button" role="menuitem" onClick={() => { setMenuFor(""); setRenaming({ id: entry.id, title: entry.title }); }}><Pencil size={14} aria-hidden="true" /> Umbenennen <kbd>F2</kbd></button>
            {entry.level === "area" && <button type="button" role="menuitem" onClick={() => void beginCreation({ level: "room", parentId: entry.id, afterId: outline.sections.filter(row => row.node.parentId === entry.id).at(-1)?.node.id ?? entry.id })}><CornerDownRight size={14} aria-hidden="true" /> Raum hinzufügen</button>}
            {entry.level !== "information" && <button type="button" role="menuitem" onClick={() => void beginCreation({ level: "information", parentId: entry.id, afterId: null })}><Lightbulb size={14} aria-hidden="true" /> Erkenntnis hinzufügen</button>}
            {moveTargets(entry).length > (entry.parentId ? 1 : 0) && <button type="button" role="menuitem" onClick={() => { setMenuFor(""); setMoving({ id: entry.id, parentId: entry.parentId ?? "" }); }}><CornerDownRight size={14} aria-hidden="true" /> Verschieben nach …</button>}
            <button type="button" role="menuitem" data-danger onClick={() => void remove(entry)}><Trash2 size={14} aria-hidden="true" /> In den Papierkorb <kbd>Entf</kbd></button>
    </span>, document.body);
  }

  const currentPlace = places.find(place => place.id === placeId);
  return <div className={styles.outline} data-orte-werkstatt="gliederung">
    <div className={styles.head}>
      <p className={styles.eyebrow}><MapPin size={13} aria-hidden="true" /> Orte-Werkstatt</p>
      {currentPlace && <h2 className={styles.placeTitle}>{currentPlace.title}</h2>}
      <div className={styles.placeSwitch}>
        <label><span className={styles.switchLabel}>Hauptort wechseln</span>
          <select aria-label="Hauptort" value={placeId} disabled={loading || working} onChange={event => onPlaceChange(event.target.value)}>
            {!places.length && <option value="">Noch keine Orte</option>}
            {places.map(place => <option key={place.id} value={place.id}>{place.title}</option>)}
          </select></label>
        {publisher && <button type="button" className={styles.iconButton} aria-label="Neuer Hauptort" title="Neuer Hauptort" onClick={onNewPlace} disabled={disabled}><Plus size={15} /></button>}
        <button type="button" className={styles.iconButton} aria-label="Gliederung neu laden" title="Neu laden" disabled={disabled} onClick={async () => { if (await guard()) await onReload(selectedId); }}><RefreshCw size={15} /></button>
      </div>
      {root && <p className={styles.counts}>{counts.areas} {counts.areas === 1 ? "Bereich" : "Bereiche"} · {counts.rooms} {counts.rooms === 1 ? "Raum" : "Räume"} · {counts.insights} {counts.insights === 1 ? "Erkenntnis" : "Erkenntnisse"}</p>}
    </div>

    <label className={styles.search}><Search size={15} aria-hidden="true" /><span className="sr-only">In diesem Ort suchen</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder={currentPlace ? `In „${currentPlace.title}“ suchen` : "Suchen"} /></label>

    <div className={styles.scroll}>
      {loading && !nodes.length ? <p className={styles.empty}>Ortsbestand wird geladen …</p> : !root ? <p className={styles.empty}>{places.length ? "Wähle oben einen Hauptort." : "Lege deinen ersten Hauptort an."}</p> : <>
        <button type="button" className={styles.overview} data-selected={root.id === selectedId || undefined} aria-current={root.id === selectedId ? "true" : undefined}
          ref={element => { if (element) rowRefs.current.set(root.id, element); else rowRefs.current.delete(root.id); }} onClick={() => onSelect(root.id)}>
          <span className={styles.overviewLabel}>Übersicht</span>
          <strong>{root.title}</strong>
          <small><i className={styles.reach} data-reach={treeReach(root)} aria-hidden="true" /> Grunddaten, Beschreibung, Karte · {treeStatus(root)}</small>
        </button>

        <section className={styles.group} aria-labelledby="orte-gliederung">
          <h3 id="orte-gliederung"><span>Gliederung</span>{publisher && <small>Ziehen oder ↑ ↓ zum Sortieren</small>}</h3>
          {sections.length ? <ol className={styles.list}>{sections.map(row => entryRow(row, "section"))}</ol> : <p className={styles.empty}>{needle ? "Keine passenden Bereiche oder Räume." : "Noch keine Bereiche. Ein Bereich ist ein Teil des Ortes, zum Beispiel Eingangshalle oder Hinterhof."}</p>}
          {publisher && !needle && (creating?.level === "area" ? creationForm("area") : <button type="button" className={styles.addButton} disabled={disabled} onClick={() => void beginCreation({ level: "area", parentId: root.id, afterId: null })}><Plus size={14} aria-hidden="true" /> Bereich hinzufügen</button>)}
        </section>

        <section className={styles.group} aria-labelledby="orte-erkenntnisse">
          <h3 id="orte-erkenntnisse"><span>Erkenntnisse</span><small>Hinweise, die Spieler entdecken können</small></h3>
          {insights.length ? <ul className={styles.list}>{insights.map(row => entryRow(row, "insight"))}</ul> : <p className={styles.empty}>{needle ? "Keine passenden Erkenntnisse." : "Noch keine Erkenntnisse."}</p>}
          {publisher && !needle && (creating?.level === "information" && creating.afterId === null ? creationForm("information") : <button type="button" className={styles.addButton} disabled={disabled} onClick={() => { const selectedEntry = byId.get(selectedId); const owner = selectedEntry && selectedEntry.level !== "information" ? selectedEntry : root; void beginCreation({ level: "information", parentId: owner.id, afterId: null }); }}><Plus size={14} aria-hidden="true" /> Erkenntnis {byId.get(selectedId) && byId.get(selectedId)!.level !== "information" && selectedId !== root.id ? `bei „${byId.get(selectedId)!.title}“` : "zum Hauptort"}</button>)}
        </section>

        {outline.detached.length > 0 && <section className={styles.group}><h3><span>Ohne Zuordnung</span></h3><ul className={styles.list}>{outline.detached.map((entry, index) => entryRow({ node: entry, number: "–", parentTitle: "", siblings: [entry.id], index }, "section"))}</ul></section>}
      </>}
    </div>

    {publisher && <div className={styles.foot}>
      <button type="button" className={styles.trashToggle} aria-expanded={trash.open} onClick={() => setTrash(current => ({ ...current, open: !current.open, loaded: false }))}><Trash2 size={14} aria-hidden="true" /> Papierkorb &amp; Archiv{trash.loaded ? ` (${trash.items.length + trash.places.length})` : ""}</button>
      {trash.open && <div className={styles.trash}>
        {!trash.loaded ? <p className={styles.empty}>Wird geladen …</p> : !trash.items.length && !trash.places.length ? <p className={styles.empty}>Der Papierkorb ist leer.</p> : <ul>
          {trash.places.map(place => <li key={place.id}><span><strong>{place.title}</strong><small>Hauptort · {place.lifecycle === "archived" ? "Archiv" : "Papierkorb"}</small></span><button type="button" className="button" disabled={disabled} onClick={() => void restoreEntry({ id: place.id, title: place.title }, place.id)}><ArchiveRestore size={14} aria-hidden="true" /> Zurückholen</button></li>)}
          {trash.items.map(item => <li key={item.id}><span><strong>{item.title}</strong><small>{levelName[item.level]} · {item.lifecycle === "archived" ? "Archiv" : "Papierkorb"}{item.parentId && byId.get(item.parentId) ? ` · aus „${byId.get(item.parentId)!.title}“` : ""}</small></span><button type="button" className="button" disabled={disabled} onClick={() => void restoreEntry(item, item.locationId)}><Undo2 size={14} aria-hidden="true" /> Zurückholen</button></li>)}
        </ul>}
        <p className={styles.trashNote}>Nichts wird endgültig gelöscht. Untereinträge, Texte, Bilder und Freigaben kommen beim Zurückholen mit.</p>
      </div>}
    </div>}
    {actionMenu()}
    <span className="sr-only" aria-live="polite">{working ? "Gliederung wird gespeichert …" : ""}</span>
  </div>;
}
