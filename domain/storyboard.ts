import type { SceneSummary } from './story-scene.ts';
import type { PreparedSession } from './story-preparation.ts';
import { orderedSessionScenes } from './session-overview.ts';
import { boardStatus, boardStatuses, type BoardStatus } from './storyboard-blocks.ts';

/** Storyboard (Kommandozentrum → Spielabend vorbereiten): Chronik → Buch → Spielabend → Szene.
 * Pure helpers only; nothing here persists or changes a status. Readiness is derived from the
 * scene content the SL already wrote and is only a hint, never a gate. */

export type SceneReadiness = 'idea' | 'draft' | 'ready';

/** idea: no read-aloud text yet · draft: read-aloud text, but no private notes or people/media · ready: text plus SL preparation. */
export function sceneReadiness(scene: Pick<SceneSummary, 'preparation'>): SceneReadiness {
  const p = scene.preparation;
  if (!p || !p.narrationExcerpt) return 'idea';
  const backing = p.sections.some(key => key !== 'narration') || p.npcIds.length > 0 || p.materials.length > 0 || p.embeddedFileIds.length > 0;
  return backing ? 'ready' : 'draft';
}

/** Moves one id to a new index; unknown ids or targets return the list unchanged (new array). */
export function moveId(ids: readonly string[], id: string, toIndex: number): string[] {
  const from = ids.indexOf(id);
  const next = [...ids];
  if (from < 0) return next;
  const target = Math.max(0, Math.min(ids.length - 1, Math.trunc(toIndex)));
  if (target === from) return next;
  next.splice(from, 1);
  next.splice(target, 0, id);
  return next;
}

/** New session sceneIds after reordering the visible evening: visible order first, then
 * ids that stay linked but are currently unavailable (never dropped). */
export function reorderedSessionSceneIds(sessionId: string, session: PreparedSession['document'], scenes: SceneSummary[], id: string, toIndex: number): string[] {
  const visible = orderedSessionScenes(sessionId, session, scenes).map(scene => scene.id);
  const moved = moveId(visible, id, toIndex);
  return [...moved, ...session.sceneIds.filter(existing => !moved.includes(existing))];
}

/** Evenings of a book by actual ids (session.storyIds or a scene of this book); never by title. */
export function bookEvenings(storyId: string, sessions: PreparedSession[], scenes: SceneSummary[]): PreparedSession[] {
  return sessions.filter(session => session.document.status !== 'archived' && (
    session.document.storyIds.includes(storyId) ||
    orderedSessionScenes(session.id, session.document, scenes).some(scene => scene.storyId === storyId)));
}

/** Evenings that belong to no book yet. */
export function looseEvenings(storyIds: string[], sessions: PreparedSession[], scenes: SceneSummary[]): PreparedSession[] {
  return sessions.filter(session => session.document.status !== 'archived' && !storyIds.some(id => bookEvenings(id, [session], scenes).length));
}

/** Scenes of the book that are planned for no evening yet: the "Ideenablage". */
export function unplacedBookScenes(storyId: string, sessions: PreparedSession[], scenes: SceneSummary[]): SceneSummary[] {
  const placed = new Set(sessions.flatMap(session => orderedSessionScenes(session.id, session.document, scenes).map(scene => scene.id)));
  return scenes.filter(scene => !scene.archived && scene.storyId === storyId && !placed.has(scene.id))
    .sort((a, b) => a.title.localeCompare(b.title, 'de') || a.id.localeCompare(b.id));
}

export type EveningProgress = { total: number; idea: number; draft: number; ready: number };
export function eveningProgress(sessionId: string, session: PreparedSession['document'], scenes: SceneSummary[]): EveningProgress {
  const list = orderedSessionScenes(sessionId, session, scenes);
  const out: EveningProgress = { total: list.length, idea: 0, draft: 0, ready: 0 };
  for (const scene of list) out[sceneReadiness(scene)]++;
  return out;
}

/** Storyboard 2.0: the status the SL set, else the derived readiness. Deferred scenes stay in the evening but count apart. */
export function sceneStatus(scene: Pick<SceneSummary, 'preparation' | 'board'>): BoardStatus {
  return boardStatus(scene.board, sceneReadiness(scene));
}
export type EveningStatusProgress = { total: number } & Record<BoardStatus, number>;
export function eveningStatusProgress(sessionId: string, session: PreparedSession['document'], scenes: SceneSummary[]): EveningStatusProgress {
  const out = { total: 0, ...Object.fromEntries(boardStatuses.map(key => [key, 0])) } as EveningStatusProgress;
  for (const scene of orderedSessionScenes(sessionId, session, scenes)) { out.total++; out[sceneStatus(scene)]++; }
  return out;
}

/** Guided entry. Each step is a suggestion derived from the data; the SL may skip any of them. */
export type GuideStepId = 'book' | 'evening' | 'sketch' | 'elaborate' | 'ready';
export const storyboardGuide: { id: GuideStepId; label: string; hint: string }[] = [
  { id: 'book', label: 'Buch wählen', hint: 'Wähle das Buch oder die Kampagne, an der du arbeitest, oder lege ein neues an.' },
  { id: 'evening', label: 'Spielabend anlegen', hint: 'Ein Spielabend bündelt die Szenen, die du an einem Abend spielen willst.' },
  { id: 'sketch', label: 'Szenen skizzieren', hint: 'Halte jede Szene zuerst als grobe Idee fest – ein Titel und ein Satz reichen. Nicht jeder Eintrag muss eine volle Szene sein: Übergang, Ereignis oder Notiz gehen auch.' },
  { id: 'elaborate', label: 'Ausarbeiten', hint: 'Öffne eine Szene und arbeite sie in der Gliederung links durch. Gold kommt am Tisch an, Silber ist nur für dich. Leere Bereiche darfst du überspringen.' },
  { id: 'ready', label: 'Spielbereit', hint: 'Alle Szenen sind spielbereit oder zurückgestellt. Gespielt wird über die Live-Regie.' },
];

/** Deferred scenes (Storyboard 2.0) neither block "Ausarbeiten" nor "Spielbereit". */
export function guideState(input: { bookId: string; eveningId: string; progress: { total: number; idea: number; ready: number; deferred?: number } | null }): Record<GuideStepId, boolean> {
  const p = input.progress, deferred = p?.deferred || 0;
  return {
    book: !!input.bookId,
    evening: !!input.eveningId,
    sketch: !!p && p.total > 0,
    elaborate: !!p && p.total > 0 && p.idea === 0,
    ready: !!p && p.ready > 0 && p.ready + deferred === p.total,
  };
}

const materialKindNames: Record<string, string> = { audio: 'Audio', image: 'Bild', handout: 'Handout', video: 'Video', check: 'Probe' };

/** People and play material of one scene for the evening run-through, with the same rules as the
 * classic evening overview: persons linked as material count as Mitwirkende, places are not material,
 * images embedded in texts are listed once, linked clues follow. Names are looked up, never stored. */
export function sceneResources(scene: Pick<SceneSummary, 'preparation'>, names: ReadonlyMap<string, string>, fileNames: ReadonlyMap<string, string>) {
  const p = scene.preparation;
  if (!p) return { people: [] as string[], materials: [] as string[] };
  const peopleIds = [...new Set([...p.npcIds, ...p.materials.filter(m => m.kind === 'person' && m.referenceId).map(m => m.referenceId as string)])];
  const items = p.materials.filter(m => m.kind !== 'person' && m.kind !== 'place');
  const embedded = p.embeddedFileIds.filter(id => !items.some(item => item.fileId === id));
  return {
    people: peopleIds.map(id => names.get(id) || 'Verknüpfte Person nicht verfügbar'),
    materials: [
      ...items.map(m => (materialKindNames[m.kind] || 'Material') + ': ' + (m.title || (m.fileId ? fileNames.get(m.fileId) : '') || 'Ohne Titel')),
      ...embedded.map(id => 'Bild: ' + (fileNames.get(id) || 'Datei nicht verfügbar')),
      ...p.clueIds.map(id => 'Hinweis: ' + (names.get(id) || 'nicht verfügbar')),
    ],
  };
}

/** Evenings in play order: Spielabend 1 first. Planned dates lead (earliest first), undated evenings
 * follow in natural title order ("Spielabend 2" before "Spielabend 10"). */
export function sortEvenings(sessions: PreparedSession[]): PreparedSession[] {
  return [...sessions].sort((a, b) => {
    const da = a.document.date, db = b.document.date;
    if (da && db && da !== db) return da < db ? -1 : 1;
    if (!!da !== !!db) return da ? -1 : 1;
    return a.document.title.localeCompare(b.document.title, 'de', { numeric: true }) || a.id.localeCompare(b.id);
  });
}

/** New storyIds of an evening when the SL picks its book ("" = no book). Other linked stories that are
 * not one of the selectable books (e.g. archived ones) stay linked; the chosen book comes first. */
export function assignEveningBook(storyIds: readonly string[], bookIds: readonly string[], bookId: string): string[] {
  const kept = storyIds.filter(id => !bookIds.includes(id));
  return [...new Set(bookId ? [bookId, ...kept] : kept)];
}

/** Chronik "Als Nächstes" (29.11.2026). Evening dates are timezone-less datetime-local values; compare them with the local clock in the same form. */
export function localNow() {
  const d = new Date(), pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** Next evening: the earliest one dated now or later; otherwise the most recently changed one that is still open. */
export function nextEvening(sessions: PreparedSession[], now = localNow()): { session: PreparedSession; upcoming: boolean } | null {
  const open = sessions.filter(item => item.document.status !== "archived" && item.document.status !== "completed");
  const upcoming = open.filter(item => item.document.date && item.document.date >= now).sort((a, b) => a.document.date.localeCompare(b.document.date));
  if (upcoming.length) return { session: upcoming[0], upcoming: true };
  const latest = [...open].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  return latest.length ? { session: latest[0], upcoming: false } : null;
}

/** Card figures of a book (01.12.2026): its evenings, every scene of those evenings plus the idea tray (each once),
 * how many are ready or deferred, and the evening to work on next. Counts what the SL actually planned, not only
 * scenes that carry the book id. */
export function bookOverview(storyId: string, sessions: PreparedSession[], scenes: SceneSummary[], now = localNow()) {
  const evenings = bookEvenings(storyId, sessions, scenes), seen = new Set<string>(), list: SceneSummary[] = [];
  for (const evening of evenings) for (const scene of orderedSessionScenes(evening.id, evening.document, scenes)) if (!scene.archived && !seen.has(scene.id)) { seen.add(scene.id); list.push(scene); }
  for (const scene of unplacedBookScenes(storyId, sessions, scenes)) if (!seen.has(scene.id)) { seen.add(scene.id); list.push(scene); }
  const statuses = list.map(sceneStatus);
  return {
    evenings: evenings.length,
    scenes: list.length,
    ready: statuses.filter(status => status === 'ready').length,
    deferred: statuses.filter(status => status === 'deferred').length,
    ideas: unplacedBookScenes(storyId, sessions, scenes).length,
    next: nextEvening(evenings, now),
  };
}

export type LiteSegment = { text: string; bold?: true; italic?: true };
export type LiteLine = { bullet: boolean; segments: LiteSegment[] };
/** Short SL texts are often typed with a little Markdown (**fett**, *kursiv*, "- " lists, "# " headings). Cards show
 * them as text with emphasis instead of raw asterisks. Never HTML: the result is rendered as plain text nodes. */
export function liteText(value: string, maxLines = 40): LiteLine[] {
  const lines = value.replace(/\r\n?/g, '\n').split('\n').map(line => line.trim()).filter(Boolean).slice(0, maxLines);
  return lines.map(line => {
    const bullet = /^([-*•]|\d+[.)])\s+/.test(line);
    const body = line.replace(/^#{1,6}\s+/, '').replace(/^([-*•]|\d+[.)])\s+/, '').replace(/^>\s?/, '');
    const segments: LiteSegment[] = [];
    const pattern = /(\*\*|__)(.+?)\1|(\*|_)(?=\S)(.+?)(?<=\S)\3/g;
    let last = 0;
    for (const match of body.matchAll(pattern)) {
      if (match.index > last) segments.push({ text: body.slice(last, match.index) });
      segments.push(match[2] !== undefined ? { text: match[2], bold: true } : { text: match[4], italic: true });
      last = match.index + match[0].length;
    }
    if (last < body.length) segments.push({ text: body.slice(last) });
    return { bullet, segments: segments.map(segment => ({ ...segment, text: segment.text.replace(/\*\*|__/g, '') })).filter(segment => segment.text) };
  }).filter(line => line.segments.length);
}
