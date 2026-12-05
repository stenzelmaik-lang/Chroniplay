import type { SceneDocument } from './story-scene.ts';
import { richTextToPlainText } from './location-rich-text.ts';

/**
 * CP-001 / CP-002: small, pure rules that keep the Regie readable during play. Nothing here changes game state; the
 * functions only decide which link, which status line and which material label the GM sees.
 */

/** Scene cards of the Regie as the stage snapshot sends them (GM only). */
export type RegieSceneCard = { id: string; title: string; storyId?: string };

export type RegieEditTarget =
  /** The scene opens in the Werkbank with book, evening and scene in the address (survives a reload). */
  | { kind: 'scene'; href: string; label: string; planned: boolean }
  /** No editable version is known: the GM gets an explanation and a labelled way back to the evening. */
  | { kind: 'missing'; href: string; label: string; reason: string };

const workshop = '/sl/command-center';

function address(params: [string, string | undefined][]) {
  const q = new URLSearchParams([['bereich', 'sitzung']]);
  for (const [key, value] of params) if (value) q.set(key, value);
  return workshop + '?' + q.toString();
}

/**
 * The way back from the Regie to the Werkbank. The Werkbank reads `buch`, `abend` and `szene`; the Regie used to send
 * `scene`, which the Werkbank ignored, so the GM landed on the book overview (reproduced 05.12.2026 in the code).
 * - planned scene of this evening: book, evening and scene
 * - improvised scene (in the campaign, not planned for this evening): book and scene, without evening
 * - unknown scene (deleted, archived or not readable): no scene link, but the evening, with a reason
 */
export function regieEditTarget(input: { sceneId: string; sessionId: string; planned: RegieSceneCard[]; more: RegieSceneCard[] }): RegieEditTarget {
  const planned = input.planned.find(scene => scene.id === input.sceneId);
  const more = planned ? undefined : input.more.find(scene => scene.id === input.sceneId);
  const scene = planned || more;
  if (scene) return {
    kind: 'scene', planned: !!planned, label: 'Vorbereitung bearbeiten',
    href: address([['buch', scene.storyId], ['abend', planned ? input.sessionId : undefined], ['szene', scene.id]]),
  };
  return {
    kind: 'missing', label: 'Zum Abend in der Werkbank', href: address([['abend', input.sessionId]]),
    reason: 'Für diese Szene gibt es keine bearbeitbare Fassung in der Werkbank (gelöscht, archiviert oder nicht mehr verknüpft).',
  };
}

/** What the Regie knows about the evening: preparation, schedule and live state stay separate statements. */
export type RegieEvening = {
  /** Prepared evening (Werkbank) that this live table belongs to; null if the table runs without a prepared evening. */
  prepared: { title: string; date: string; status: string; ready: number; total: number } | null;
  /** Calendar entry linked to this evening. Only a deliberate link counts (EP registration); never guessed. */
  appointment: { title: string; date: string } | null;
  /** When this run of the live table started. */
  startedAt: string;
};

export type RegieStatusLine = { id: string; label: string; value: string; tone: 'ok' | 'info' | 'warn' };

const statusNames: Record<string, string> = { draft: 'Entwurf', ready: 'bereit', active: 'aktiv', completed: 'abgeschlossen', archived: 'archiviert' };

function day(value: string) {
  if (!value) return '';
  const date = new Date(value.length === 10 ? value + 'T12:00:00' : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + (value.length > 10 ? ', ' + date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr' : '');
}

/**
 * Status lines for the Regie head. "Szenen vorbereitet", "Regie verbunden" and "Spielabend läuft" are three separate
 * statements. There is no separate rehearsal mode: the last line says so, instead of labelling a run as a rehearsal.
 */
export function regieStatusLines(input: { evening: RegieEvening | null; connected: boolean; tableScene: string; viewedScene: string; viewedIsTable: boolean; sharedNarration: string }): RegieStatusLine[] {
  const e = input.evening, lines: RegieStatusLine[] = [];
  lines.push({ id: 'table', label: 'Am Tisch', value: input.tableScene || 'Keine Szene gestartet', tone: input.tableScene ? 'ok' : 'info' });
  if (!input.viewedIsTable && input.viewedScene) lines.push({ id: 'viewed', label: 'Du siehst privat', value: input.viewedScene + ' (noch nicht am Tisch)', tone: 'info' });
  lines.push({ id: 'narration', label: 'Erzählung freigegeben', value: input.sharedNarration || 'Keine – Vorlesetext bleibt privat', tone: 'info' });
  lines.push({ id: 'live', label: 'Spielabend', value: e?.startedAt ? 'Läuft seit ' + day(e.startedAt) : 'Läuft', tone: 'ok' });
  lines.push({ id: 'connection', label: 'Regie', value: input.connected ? 'Verbunden' : 'Verbindung gestört', tone: input.connected ? 'ok' : 'warn' });
  if (e?.prepared) {
    const p = e.prepared;
    lines.push({ id: 'prepared', label: 'Vorbereitung', value: p.title + ' · ' + p.ready + '/' + p.total + ' Szenen spielbereit · Status ' + (statusNames[p.status] || p.status), tone: p.total && p.ready === p.total ? 'ok' : 'info' });
    lines.push({ id: 'date', label: 'Termin in der Vorbereitung', value: p.date ? day(p.date) : 'Noch kein Termin eingetragen', tone: p.date ? 'info' : 'warn' });
  } else lines.push({ id: 'prepared', label: 'Vorbereitung', value: 'Kein vorbereiteter Spielabend mit diesem Tisch verknüpft', tone: 'warn' });
  lines.push(e?.appointment
    ? { id: 'appointment', label: 'Kalendertermin', value: e.appointment.title + ' · ' + day(e.appointment.date), tone: 'ok' }
    : { id: 'appointment', label: 'Kalendertermin', value: 'Nicht zugeordnet. Die Zuordnung entsteht erst bei der Registrierung des gespielten Abends.', tone: 'warn' });
  lines.push({ id: 'rehearsal', label: 'Probe oder echter Abend', value: 'Es gibt keinen getrennten Probelauf. Würfe, Pager, Handouts und Ereignisse landen in diesem Spielabend.', tone: 'warn' });
  return lines;
}

/** Material from the scene plan to the table: stored, planned, on the table only for the GM, visible for an audience. */
export type MaterialStage = 'stored' | 'planned' | 'gm' | 'visible';
export type MaterialPlacement = { visibility: 'sl' | 'group' | string; recipients: string[] | null } | null | undefined;

export function materialStage(placed: MaterialPlacement, planned: boolean): MaterialStage {
  if (!placed) return planned ? 'planned' : 'stored';
  return placed.visibility === 'sl' ? 'gm' : 'visible';
}

export const materialStageLabels: Record<MaterialStage, string> = {
  stored: 'Hinterlegt · privat',
  planned: 'Zum Ausspielen eingeplant · privat',
  gm: 'Auf dem Tisch · nur für dich sichtbar',
  visible: 'Sichtbar',
};

/** One label per state. "Sichtbar" always names its audience; a private draft never reads as played. */
export function materialStageText(placed: MaterialPlacement, planned: boolean, names: (id: string) => string): string {
  const stage = materialStage(placed, planned);
  if (stage !== 'visible') return materialStageLabels[stage];
  return 'Sichtbar für ' + (placed!.recipients === null ? 'die ganze Runde' : placed!.recipients.map(names).join(', ') || 'niemanden');
}

/** Direct link from a scene to its building blocks in the Command Center (the existing material editor). */
export function sceneMaterialHref(sceneId: string) {
  return '/sl/command-center?bereich=vorbereitung&material=szenen&szene=' + encodeURIComponent(sceneId);
}

/** The audience as the button says it, so the target is visible before the click. */
export function audienceButtonText(verb: string, audience: string[] | null, names: (id: string) => string) {
  if (audience === null) return verb + ' · an alle';
  if (!audience.length) return verb + ' · Empfänger wählen';
  return verb + ' · an ' + audience.map(names).join(', ');
}

/**
 * CP-002 P0a: the "In der Regie" preview of one scene in the Werkbank. One row per building block: is it there, where
 * does the GM find it in the Regie, and what do players see (and when)? It reads only the scene document; nothing is
 * changed or released. "missing" means empty, never wrong; the GM decides what a scene needs.
 */
export type RegieReadinessState = 'ready' | 'missing' | 'unassigned';
export type RegieReadinessRow = { id: string; label: string; state: RegieReadinessState; detail: string; regie: string; table: string };

const filled = (value: string | undefined) => !!value && richTextToPlainText(value).trim().length > 0;
const count = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many);

type ReadinessScene = Pick<SceneDocument, 'narration' | 'atmosphere' | 'dialogueNotes' | 'secrets' | 'gmNotes' | 'npcIds' | 'placeId' | 'elements' | 'whispers' | 'backdropFileId'>
  & Partial<Pick<SceneDocument, 'passages' | 'moods' | 'cast' | 'places' | 'materialUses' | 'checks' | 'youtube' | 'interactionCards'>>;

export function regieReadiness(d: ReadinessScene): RegieReadinessRow[] {
  const passages = (d.passages || []).filter(p => filled(p.text));
  const directions = (d.passages || []).filter(p => filled(p.direction)).length;
  const npcs = new Set([...d.npcIds, ...(d.cast || []).map(c => c.npcId)]);
  const places = new Set([...(d.placeId ? [d.placeId] : []), ...(d.places || []).map(p => p.placeId)]);
  const moods = d.moods || [];
  const pagers = d.elements.filter(e => e.kind === 'pager' || e.material?.type === 'pager');
  const readyPagers = pagers.filter(e => (e.pager?.text || '').trim() || filled(e.text));
  const materials = d.elements.filter(e => e.kind !== 'pager' && e.material?.type !== 'pager' && (!!e.material || ['image', 'handout', 'audio', 'video'].includes(e.kind)));
  const plannedIds = new Set((d.materialUses || []).map(u => u.materialId));
  const planned = materials.filter(m => plannedIds.has(m.id)).length;
  const checks = (d.checks || []).length + d.elements.filter(e => e.kind === 'check').length;
  const whispers = d.whispers.length;
  const privateNotes = [filled(d.secrets), filled(d.gmNotes), directions > 0].filter(Boolean).length;
  const atmosphere = filled(d.atmosphere), moodPictures = moods.filter(m => m.backdropFileId).length + (d.backdropFileId ? 1 : 0);
  const rows: RegieReadinessRow[] = [
    { id: 'narration', label: 'Erzählung', state: passages.length || filled(d.narration) ? 'ready' : 'missing',
      detail: passages.length ? count(passages.length, 'Abschnitt', 'Abschnitte') + (directions ? ' · ' + count(directions, 'Regiehinweis', 'Regiehinweise') : '') : filled(d.narration) ? 'Vorlesetext' : 'Kein Vorlesetext',
      regie: 'Szene führen → Erzählung', table: 'Privat. Du erzählst mündlich; am Tisch erscheint sie nur nach „Erzählung freigeben“.' },
    { id: 'atmosphere', label: 'Atmosphäre & Stimmung', state: atmosphere || moods.length || moodPictures ? 'ready' : 'missing',
      detail: [atmosphere ? 'Beschreibung' : '', moods.length ? count(moods.length, 'Stimmung', 'Stimmungen') : '', moodPictures ? count(moodPictures, 'Bild', 'Bilder') : '', (d.youtube || []).length ? 'Musik' : ''].filter(Boolean).join(' · ') || 'Nichts vorbereitet',
      regie: 'Szene führen → Atmosphäre; Stimmungen und Ortsbild rechts daneben', table: 'Text privat. Bild, Effekt und Musik erst, wenn du sie aktivierst – dann für alle.' },
    { id: 'npcs', label: 'Dialoge & NSCs', state: npcs.size ? 'ready' : filled(d.dialogueNotes) ? 'unassigned' : 'missing',
      detail: npcs.size ? count(npcs.size, 'NSC', 'NSCs') + ((d.cast || []).length ? ' mit Rolle' : '') : filled(d.dialogueNotes) ? 'Dialoghilfe ohne verknüpften NSC' : 'Kein NSC verknüpft',
      regie: 'Szene führen → Dialoge; Akte unter Proben & NPCs', table: 'Akte privat. Porträt erst nach „Auftreten lassen“, für die gewählten Spieler.' },
    { id: 'places', label: 'Orte', state: places.size ? 'ready' : 'missing', detail: places.size ? count(places.size, 'Ort', 'Orte') : 'Kein Ort verknüpft',
      regie: 'Szene führen → Orte der Szene', table: 'Privat, bis du einen Ort freischaltest.' },
    { id: 'material', label: 'Material', state: materials.length ? 'ready' : 'missing',
      detail: materials.length ? count(materials.length, 'Material', 'Materialien') + ' hinterlegt · ' + planned + ' zum Ausspielen eingeplant' : 'Kein Szenenmaterial',
      regie: 'Interaktion → Szenenmaterialien; rechts unter „Bereit zum Ausspielen“', table: 'Privat, bis du es freigibst – dann nur für die gewählte Zielgruppe.' },
    { id: 'pager', label: 'Pager', state: readyPagers.length ? 'ready' : pagers.length ? 'unassigned' : 'missing',
      detail: pagers.length ? count(readyPagers.length, 'Pager', 'Pager') + ' mit Text' + (pagers.length > readyPagers.length ? ' · ' + (pagers.length - readyPagers.length) + ' ohne Text' : '') : 'Kein Pager vorbereitet',
      regie: 'Erzählung: rechts unter „Bereit zum Ausspielen“; Interaktion → Pager vorbereitet', table: 'Kommt nur nach „Ausspielen“ an, nur bei den gewählten Empfängern. „Test“ sendet nichts.' },
    { id: 'whispers', label: 'Visionen & Briefe', state: whispers ? 'ready' : 'missing', detail: whispers ? count(whispers, 'Botschaft', 'Botschaften') : 'Keine',
      regie: 'Szene führen → Visionen & Briefe', table: 'Nur für die gewählte Figur, erst nach dem Ausspielen.' },
    { id: 'checks', label: 'Proben', state: checks ? 'ready' : 'missing', detail: checks ? count(checks, 'Probe', 'Proben') : 'Keine Probe vorbereitet',
      regie: 'Proben & NPCs → Proben', table: 'Erst beim Anfordern, nur für die gewählten Spieler.' },
    { id: 'private', label: 'Private Hinweise', state: privateNotes ? 'ready' : 'missing',
      detail: [filled(d.secrets) ? 'Geheimnisse' : '', filled(d.gmNotes) ? 'SL-Notizen' : '', directions ? 'Regiehinweise' : ''].filter(Boolean).join(' · ') || 'Keine',
      regie: 'Szene führen → Geheimnisse, SL-Notizen; Regiehinweise in der Erzählung', table: 'Nie am Tisch.' },
  ];
  return rows;
}
