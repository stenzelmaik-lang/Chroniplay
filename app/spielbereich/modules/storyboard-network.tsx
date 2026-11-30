"use client";
// Interactive Handlungsnetz (30.11.2026). The SL arranges the scene cards freely, draws connections from the handle on a card
// to another card, removes a connection by selecting it and lays new nodes (scene ideas) by the field above or a double click.
// Positions live in the Netzplan of the book (or of an evening without book); connections stay in the scenes (board.links).
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { Plus, RotateCcw, Unlink } from "lucide-react";
import type { SceneSummary } from "@/domain/story-scene";
import { sceneStatus } from "@/domain/storyboard";
import { boardBlockTypes, boardKind, boardLinkKindNames, boardLinkKinds, boardLinkMax, boardStatusNames, isOptionalBlock, type BoardLink, type BoardStatus } from "@/domain/storyboard-blocks";
import { plotGraph } from "@/domain/storyboard-views";
import { pruneLayout, snapPoint, type BoardLayout, type LayoutNodes, type LayoutPoint } from "@/domain/board-layout";
import s from "./storyboard.module.css";

const colWidth = 236, colGap = 120, rowHeight = 120, rowGap = 26, nodeHeight = 112, margin = 24;
const tone: Record<BoardStatus, string> = { idea: "idea", working: "draft", review: "draft", ready: "ready", deferred: "idea" };
type Drag = { id: string; pointer: number; startX: number; startY: number; from: LayoutPoint; moved: boolean };
type Wire = { from: string; pointer: number; x: number; y: number };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, { method: body ? "POST" : "GET", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({})) as T & { error?: string; message?: string };
  if (!r.ok) throw Object.assign(new Error(d.error || d.message || "Anfrage fehlgeschlagen."), { status: r.status });
  return d;
}

export function PlotNetwork({ scenes: inView, ghosts = [], sequence, scope, busy, onOpen, onCreate, onLinks }: {
  scenes: SceneSummary[];
  ghosts?: SceneSummary[];
  sequence?: string[];
  /** Id of the book (or evening without book) whose Netzplan holds the positions. */
  scope: string;
  busy: boolean;
  onOpen: (id: string) => void;
  /** Creates a scene idea in this view and resolves to its id. */
  onCreate: (title: string) => Promise<string | null>;
  /** Replaces the outgoing connections of a scene. */
  onLinks: (sceneId: string, links: BoardLink[]) => Promise<void>;
}) {
  const scenes = [...inView, ...ghosts], ghostIds = new Set(ghosts.map(scene => scene.id));
  const byId = new Map(scenes.map(scene => [scene.id, scene]));
  const graph = plotGraph(scenes, { sequence });
  const [layout, setLayout] = useState<BoardLayout | null>(null);
  const [moving, setMoving] = useState<Record<string, LayoutPoint>>({});
  const [wire, setWire] = useState<Wire | null>(null);
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState(""), [spot, setSpot] = useState<LayoutPoint | null>(null);
  const [notice, setNotice] = useState(""), [resetAsk, setResetAsk] = useState(false);
  const canvas = useRef<HTMLDivElement>(null), titleField = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null), skipClick = useRef(""), latest = useRef<BoardLayout | null>(null), queue = useRef(Promise.resolve());
  const keyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { latest.current = layout; }, [layout]);

  useEffect(() => {
    let live = true;
    call<{ layout: BoardLayout }>("/api/command-center/layout?scope=" + encodeURIComponent(scope))
      .then(data => { if (live) setLayout(data.layout); })
      .catch(() => { if (live) { setLayout({ scope, version: 0, nodes: {} }); setNotice("Der Netzplan konnte nicht geladen werden. Die Karten stehen automatisch angeordnet."); } });
    return () => { live = false; };
  }, [scope]);

  const auto = new Map(graph.nodes.map(node => [node.id, { x: node.layer * (colWidth + colGap), y: node.row * (rowHeight + rowGap) }]));
  const position = (id: string): LayoutPoint => moving[id] || layout?.nodes[id] || auto.get(id) || { x: 0, y: 0 };
  const placed = scenes.map(scene => ({ id: scene.id, ...position(scene.id) }));
  const width = Math.max(640, ...placed.map(p => p.x + colWidth + margin));
  const height = Math.max(320, ...placed.map(p => p.y + nodeHeight + margin + 40));

  /** Saves the full current arrangement plus the changes, one save after the other so versions never collide. */
  function save(changed: LayoutNodes, current: LayoutNodes, success = "") {
    queue.current = queue.current.then(async () => {
      const base = latest.current;
      if (!base) return;
      const nodes = pruneLayout(current, scenes.map(scene => scene.id), changed);
      try {
        const data = await call<{ layout: BoardLayout }>("/api/command-center/layout", { action: "save", scope, version: base.version, nodes });
        latest.current = data.layout; setLayout(data.layout); setNotice(success);
      } catch (error) {
        if ((error as { status?: number }).status === 409) {
          const fresh = await call<{ layout: BoardLayout }>("/api/command-center/layout?scope=" + encodeURIComponent(scope)).catch(() => null);
          if (fresh) { latest.current = fresh.layout; setLayout(fresh.layout); }
        }
        setNotice((error as Error).message);
      } finally { setMoving({}); }
    });
    return queue.current;
  }

  const arrangement = (): LayoutNodes => Object.fromEntries(placed.map(p => [p.id, { x: p.x, y: p.y }]));
  const toCanvas = (clientX: number, clientY: number) => { const r = canvas.current!.getBoundingClientRect(); return { x: clientX - r.left, y: clientY - r.top }; };

  function nodeDown(event: PointerEvent<HTMLElement>, id: string) {
    if (busy || !layout || event.button !== 0 || (event.target as HTMLElement).closest("[data-handle]")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, from: position(id), moved: false };
  }
  function nodeMove(event: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const dx = event.clientX - d.startX, dy = event.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    setMoving({ [d.id]: { x: Math.max(0, d.from.x + dx), y: Math.max(0, d.from.y + dy) } });
  }
  function nodeUp(event: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    skipClick.current = d.id;
    const point = snapPoint(Math.max(0, d.from.x + event.clientX - d.startX), Math.max(0, d.from.y + event.clientY - d.startY));
    setMoving({ [d.id]: point });
    void save({ [d.id]: point }, arrangement());
  }
  function nodeKey(event: KeyboardEvent<HTMLElement>, id: string) {
    const step = event.shiftKey ? 40 : 8, delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = delta[event.key];
    if (!move || !layout) return;
    event.preventDefault();
    const from = position(id), point = snapPoint(Math.max(0, from.x + move[0]), Math.max(0, from.y + move[1]));
    setMoving(current => ({ ...current, [id]: point }));
    clearTimeout(keyTimer.current);
    const snapshot = { ...arrangement(), [id]: point };
    keyTimer.current = setTimeout(() => void save({ [id]: point }, snapshot), 450);
  }

  function wireDown(event: PointerEvent<HTMLElement>, id: string) {
    if (busy || event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setWire({ from: id, pointer: event.pointerId, ...toCanvas(event.clientX, event.clientY) });
  }
  function wireMove(event: PointerEvent<HTMLElement>) {
    if (wire?.pointer === event.pointerId) setWire({ ...wire, ...toCanvas(event.clientX, event.clientY) });
  }
  async function wireUp(event: PointerEvent<HTMLElement>) {
    if (!wire || wire.pointer !== event.pointerId) return;
    const from = wire.from; setWire(null);
    const target = (document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-node]")?.dataset.node;
    if (!target || target === from) return;
    const links = byId.get(from)?.board?.links || [];
    if (links.some(link => link.to === target)) return setNotice("Diese Verbindung gibt es schon.");
    if (links.length >= boardLinkMax) return setNotice(`Eine Szene hat höchstens ${boardLinkMax} Verbindungen.`);
    await onLinks(from, [...links, { id: crypto.randomUUID(), to: target, kind: "next", label: "", condition: "" }]);
    setNotice("Verbunden: " + (byId.get(from)?.title || "") + " → " + (byId.get(target)?.title || "") + ". Art und Beschriftung legst du in der Szene fest.");
  }
  async function unlink(edgeKey: string) {
    const [from, to] = edgeKey.split("→");
    const links = byId.get(from)?.board?.links || [];
    setSelected("");
    await onLinks(from, links.filter(link => link.to !== to));
    setNotice("Verbindung gelöst.");
  }

  async function createNode() {
    const name = title.trim();
    if (!name || busy) return;
    const lowest = placed.reduce((max, p) => Math.max(max, p.y + nodeHeight + rowGap), 0);
    const point = snapPoint(spot?.x ?? 0, spot?.y ?? (placed.length ? lowest : 0));
    const current = arrangement();
    const id = await onCreate(name);
    if (!id) return;
    setTitle(""); setSpot(null);
    await save({ [id]: point }, current, "Knoten „" + name + "“ angelegt. Öffne ihn, um die Szene auszuarbeiten.");
  }
  function canvasDouble(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("[data-node]")) return;
    const p = toCanvas(event.clientX, event.clientY);
    setSpot(snapPoint(Math.max(0, p.x - colWidth / 2), Math.max(0, p.y - nodeHeight / 2)));
    titleField.current?.focus();
  }

  if (!inView.length && !layout) return <p className={s.empty}>Noch keine Szenen in dieser Ansicht.</p>;
  const linked = graph.edges.filter(edge => !edge.implicit).length, implicit = graph.edges.length - linked;
  const own = layout ? Object.keys(layout.nodes).length > 0 : false;
  const edgeAt = (from: string, to: string) => {
    const a = position(from), b = position(to);
    if (b.x >= a.x + colWidth * 0.6) {
      const x1 = a.x + colWidth, y1 = a.y + nodeHeight / 2, x2 = b.x - 2, y2 = b.y + nodeHeight / 2, c = Math.max(30, (x2 - x1) / 2);
      return { d: `M${x1} ${y1} C ${x1 + c} ${y1}, ${x2 - c} ${y2}, ${x2} ${y2}`, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
    }
    const x1 = a.x + colWidth / 2, y1 = a.y + nodeHeight, x2 = b.x + colWidth / 2, y2 = b.y + nodeHeight, drop = Math.max(y1, y2) + 40;
    return { d: `M${x1} ${y1} C ${x1} ${drop}, ${x2} ${drop}, ${x2} ${y2 + 2}`, mx: (x1 + x2) / 2, my: drop - 8 };
  };
  const chosen = selected ? graph.edges.find(edge => edge.from + "→" + edge.to === selected) : undefined;

  return <section className={s.network} aria-label="Handlungsnetz">
    <div className={s.networkTools}>
      <form className={s.networkCreate} onSubmit={event => { event.preventDefault(); void createNode(); }}>
        <label className={s.field}><span>{spot ? "Neuer Knoten an der gewählten Stelle" : "Neuer Knoten"}</span>
          <input ref={titleField} value={title} maxLength={200} onChange={event => setTitle(event.target.value)} onKeyDown={event => { if (event.key === "Escape") { setSpot(null); setTitle(""); } }} placeholder="Titel der Szenenidee …" /></label>
        <button type="submit" className={s.ghost} disabled={busy || !title.trim()}><Plus size={15} aria-hidden="true" />Knoten anlegen</button>
      </form>
      {own && (resetAsk
        ? <span className={s.networkReset}><span>Eigene Anordnung verwerfen?</span><button type="button" className={`${s.ghost} ${s.danger}`} onClick={() => { setResetAsk(false); void save({}, {}, "Automatisch angeordnet."); }}>Ja, automatisch anordnen</button><button type="button" className={s.ghost} onClick={() => setResetAsk(false)}>Abbrechen</button></span>
        : <button type="button" className={s.ghost} disabled={busy} onClick={() => setResetAsk(true)}><RotateCcw size={15} aria-hidden="true" />Automatisch anordnen</button>)}
    </div>
    <p className={s.viewHint}>Karten ziehen (oder mit den Pfeiltasten verschieben), um sie anzuordnen. Vom Punkt rechts an einer Karte auf eine andere ziehen, um sie zu verbinden. Eine Verbindung anklicken, um sie zu lösen. Doppelklick auf eine freie Stelle legt dort einen neuen Knoten an.
      {linked ? ` ${linked} ${linked === 1 ? "Verbindung" : "Verbindungen"} – sie dienen der Orientierung, du entscheidest am Tisch frei.` : ""}
      {ghosts.length > 0 && " Blasse Karten liegen außerhalb dieser Ansicht."}{graph.outside.length > 0 && ` ${graph.outside.length} ${graph.outside.length === 1 ? "Verbindung führt" : "Verbindungen führen"} zu nicht verfügbaren Szenen.`}</p>
    <ul className={s.legend} aria-label="Arten von Verbindungen">{boardLinkKinds.map(kind => <li key={kind} data-kind={kind}><i aria-hidden="true" />{boardLinkKindNames[kind]}</li>)}{implicit > 0 && <li data-kind="implicit"><i aria-hidden="true" />Abendfolge (ohne Verbindung)</li>}</ul>
    {notice && <p className={s.networkNotice} role="status">{notice}</p>}
    <div className={s.networkScroll} tabIndex={0} aria-label="Netz – seitlich verschiebbar" onKeyDown={event => { if (event.key === "Escape") setSelected(""); }}>
      <div ref={canvas} className={s.networkCanvas} data-wiring={wire ? true : undefined} style={{ width, height }} onDoubleClick={canvasDouble} onPointerDown={event => { if (event.target === event.currentTarget) setSelected(""); }}>
        <svg className={s.networkEdges} width={width} height={height} aria-hidden="true">
          <defs>{boardLinkKinds.map(kind => <marker key={kind} id={"sb-arrow-" + kind} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" data-kind={kind} /></marker>)}</defs>
          {graph.edges.map(edge => {
            const key = edge.from + "→" + edge.to, g = edgeAt(edge.from, edge.to);
            return <g key={key} data-kind={edge.kind} data-implicit={edge.implicit || undefined} data-selected={selected === key || undefined}>
              <path d={g.d} markerEnd={edge.implicit ? undefined : `url(#sb-arrow-${edge.kind})`} />
              {!edge.implicit && !ghostIds.has(edge.from) && <path className={s.edgeHit} d={g.d} onClick={() => setSelected(selected === key ? "" : key)} />}
              {(edge.label || edge.condition) && <text x={g.mx} y={g.my} textAnchor="middle">{(edge.label || "wenn: " + edge.condition).slice(0, 34)}</text>}
            </g>;
          })}
          {wire && (() => { const a = position(wire.from), x1 = a.x + colWidth, y1 = a.y + nodeHeight / 2; return <path className={s.wire} d={`M${x1} ${y1} L${wire.x} ${wire.y}`} />; })()}
        </svg>
        {chosen && (() => { const g = edgeAt(chosen.from, chosen.to); return <button type="button" className={s.unlink} style={{ left: g.mx, top: g.my }} disabled={busy} onClick={() => void unlink(selected)}><Unlink size={14} aria-hidden="true" />Verbindung lösen</button>; })()}
        {placed.map(p => {
          const scene = byId.get(p.id)!, kind = boardKind(scene.board), ghost = ghostIds.has(p.id), status = sceneStatus(scene);
          const into = graph.edges.filter(edge => edge.to === p.id && !edge.implicit).length;
          return <div key={p.id} className={s.nodeWrap} data-node={p.id} data-moving={moving[p.id] ? true : undefined} style={{ left: p.x, top: p.y, width: colWidth, height: nodeHeight }}>
            <button type="button" className={s.node} data-ghost={ghost || undefined} data-readiness={tone[status]} data-status={status}
              onPointerDown={event => nodeDown(event, p.id)} onPointerMove={nodeMove} onPointerUp={nodeUp} onPointerCancel={() => { drag.current = null; setMoving({}); }}
              onKeyDown={event => nodeKey(event, p.id)} onClick={() => { if (skipClick.current === p.id) { skipClick.current = ""; return; } onOpen(p.id); }}
              aria-label={`${scene.title} öffnen · ${boardStatusNames[status]}${into > 1 ? " · Zusammenführung" : ""} · mit Pfeiltasten verschieben`}>
              <span className={s.nodeTop}><small>{ghost ? "Außerhalb · " : ""}{kind === "scene" ? "Szene" : boardBlockTypes[kind].label}{isOptionalBlock(scene.board) && kind !== "optional" ? " · optional" : ""}{into > 1 ? " · Zusammenführung" : ""}</small><span className={s.pill} data-readiness={tone[status]} data-status={status}>{boardStatusNames[status]}</span></span>
              <strong>{scene.title}</strong>
              {(scene.board?.lane || scene.board?.timeLabel) && <small className={s.nodeMeta}>{[scene.board?.lane, scene.board?.timeLabel].filter(Boolean).join(" · ")}</small>}
            </button>
            {!ghost && <span className={s.nodeHandle} data-handle role="presentation" title="Ziehen, um zu verbinden" onPointerDown={event => wireDown(event, p.id)} onPointerMove={wireMove} onPointerUp={event => void wireUp(event)} onPointerCancel={() => setWire(null)} />}
          </div>;
        })}
        {spot && <span className={s.networkSpot} style={{ left: spot.x, top: spot.y, width: colWidth, height: nodeHeight }} aria-hidden="true">Neuer Knoten hier</span>}
      </div>
    </div>
  </section>;
}
