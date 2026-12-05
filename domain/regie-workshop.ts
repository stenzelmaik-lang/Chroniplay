/**
 * Regie read model for the Szene-2.0 workshop fields (Überblick, Erzählabschnitte mit Regiehinweis, Stimmungen,
 * Beteiligte mit Rolle, Schauplatz-Notizen, Material-Verwendungen).
 *
 * Before this model the Regie only read the classic mirrors (narration, backdropFileId, npcIds, placeId, elements).
 * Everything the SL wrote in the workshop beyond those mirrors never reached the table, and the workshop's
 * "Übernehmen" actions even moved classic element texts (NPC cues, dialogue notes, place notes) into fields the
 * Regie did not read. This module closes that gap. Pure; the server resolves titles and files.
 *
 * Everything here is SL-only, exactly like the rest of the Regie context. Nothing is released by reading it.
 */
import type { SceneDocument } from './story-scene.ts';
import type { StageEffect } from './live-stage.ts';

export type RegieOverview = { situation: string; purpose: string; prerequisites: string; entries: string[]; tone: string; ending: 'open' | 'fixed' };
export type RegiePassage = { id: string; title: string; text: string; direction: string; moodId: string; moodName: string };
export type RegieMood = { id: string; name: string; isDefault: boolean; backdrop: { fileId: string; name: string } | null; youtube: { id: string; title: string; videoId: string }[]; effects: StageEffect[] };
export type RegieCastRole = { why: string; wants: string; knows: string; hides: string; reacts: string; intervenes: string; leaves: string };
export type RegieCast = { presence: 'start' | 'later' | 'maybe'; role: RegieCastRole; dialogue: string; cardNote: string };
export type RegiePlaceNote = { note: string; unlockable: boolean };
export type RegieMaterialUse = { how: 'open' | 'search' | 'handover' | 'other'; byNpc: string; condition: string; audience: string; takeable: boolean };

export const castRoleLabels: Record<keyof RegieCastRole, string> = {
  why: 'Warum in der Szene', wants: 'Will', knows: 'Weiß', hides: 'Verschweigt', reacts: 'Reagiert auf', intervenes: 'Greift ein, wenn', leaves: 'Verlässt die Szene, wenn',
};
export const castPresenceLabels: Record<RegieCast['presence'], string> = { start: 'Von Anfang an da', later: 'Kommt später dazu', maybe: 'Vielleicht' };
export const materialHowLabels: Record<RegieMaterialUse['how'], string> = { open: 'Offen sichtbar', search: 'Durch Untersuchung', handover: 'Wird übergeben', other: 'Sonstiger Weg' };

const filled = (v: string) => v.trim().length > 0;

/** The scene's overview, or null when the SL wrote none of it. */
export function regieOverview(d: SceneDocument): RegieOverview | null {
  const c = d.context;
  if (!c) return null;
  const out = { situation: c.situation, purpose: c.purpose, prerequisites: c.prerequisites, entries: [...c.entries], tone: c.tone, ending: c.ending };
  return [out.situation, out.purpose, out.prerequisites, out.tone].some(filled) || out.entries.length || out.ending === 'fixed' ? out : null;
}

/** Passages in their order, each with its SL direction and the mood it starts (name resolved, unknown mood dropped). */
export function regiePassages(d: SceneDocument): RegiePassage[] {
  const moods = new Map((d.moods || []).map(m => [m.id, m.name]));
  return (d.passages || []).map(p => ({ id: p.id, title: p.title, text: p.text, direction: p.direction, moodId: moods.has(p.moodId) ? p.moodId : '', moodName: moods.get(p.moodId) || '' }));
}

/**
 * Named moods. A backdrop is only offered when the file exists in the campaign and is an image; otherwise the mood
 * still offers its music and effects. `files` maps file id to name and mime.
 */
export function regieMoods(d: SceneDocument, files: ReadonlyMap<string, { name: string; mime: string }>): RegieMood[] {
  return (d.moods || []).map(m => {
    const f = m.backdropFileId ? files.get(m.backdropFileId) : undefined;
    return { id: m.id, name: m.name, isDefault: m.isDefault, backdrop: f && f.mime.startsWith('image/') ? { fileId: m.backdropFileId, name: f.name } : null, youtube: m.youtube.map(t => ({ id: t.id, title: t.title, videoId: t.videoId })), effects: [...m.effects] };
  });
}

/** Cast role per NPC id (the NPC card itself still comes from the world). */
export function regieCast(d: SceneDocument): Map<string, RegieCast> {
  return new Map((d.cast || []).map(c => [c.npcId, { presence: c.presence, role: { ...c.role }, dialogue: c.dialogue, cardNote: c.cardNote }]));
}

/** True when the SL prepared anything for this NPC in this scene. */
export function castHasRegieContent(c: RegieCast | undefined): boolean {
  return !!c && (filled(c.dialogue) || filled(c.cardNote) || Object.values(c.role).some(filled));
}

/** Scene note and unlock hint per place id (the place itself and its state stay in the Orte model). */
export function regiePlaceNotes(d: SceneDocument): Map<string, RegiePlaceNote> {
  return new Map((d.places || []).map(p => [p.placeId, { note: p.note, unlockable: p.unlockable }]));
}

/** How each library material comes into play, keyed by the mirrored element id (= use id). */
export function regieMaterialUses(d: SceneDocument, names: ReadonlyMap<string, string>): Map<string, RegieMaterialUse> {
  return new Map((d.materialUses || []).map(u => [u.id, { how: u.how, byNpc: u.byNpcId ? names.get(u.byNpcId) || '' : '', condition: u.condition, audience: u.audience, takeable: u.takeable }]));
}

/** Files a mood may put on the stage. The backdrop command accepts these in addition to the Szenenbild. */
export function moodBackdropIds(d: Pick<SceneDocument, 'moods'>): string[] {
  return (d.moods || []).map(m => m.backdropFileId).filter(Boolean);
}

/**
 * The stage commands that activate one mood, in order. Each is an existing, GM-only stage command; nothing new is
 * released by the mood itself. A mood without picture keeps the current picture, one without music keeps the music.
 * Effects are always set, so a mood without effects ends running ones (a mood is a whole atmosphere).
 */
export function moodCommands(mood: RegieMood, sceneTitle: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  if (mood.backdrop) out.push({ action: 'backdrop', fileId: mood.backdrop.fileId });
  out.push({ action: 'effects', effects: [...mood.effects] });
  if (mood.youtube.length) out.push({ action: 'youtubeList', tracks: mood.youtube.map(t => ({ video: t.videoId, title: t.title || 'Ambiente' })), label: mood.name || sceneTitle });
  return out;
}

/** NPC dossier content the Regie needs at the table (Kommandozentrum NSC-Akte): short profile and the SL blocks. */
export const regieNpcBlockKinds = ['short_profile', 'profile', 'personality', 'sl_secrets', 'sl_agenda', 'sl_playstyle'] as const;
const npcBlockLabels: Record<string, string> = { short_profile: 'Kurzprofil', profile: 'Kurzprofil', personality: 'Persönlichkeit', sl_secrets: 'Geheimnisse', sl_agenda: 'Aktuelle Agenda', sl_playstyle: 'Spielweise' };
export type RegieNpcBlock = { kind: string; label: string; content: string };
export type RegieNpcFact = { label: string; value: string };

/** Blocks of one NPC in a fixed reading order (profile first, then the SL blocks); empty blocks are dropped. */
export function regieNpcBlocks(rows: readonly { kind: string; content: string; position: number }[]): RegieNpcBlock[] {
  const order = (k: string) => (regieNpcBlockKinds as readonly string[]).indexOf(k);
  return rows.filter(r => order(r.kind) >= 0 && r.content.trim())
    .sort((x, y) => order(x.kind) - order(y.kind) || x.position - y.position)
    .map(r => ({ kind: r.kind, label: npcBlockLabels[r.kind], content: r.content }));
}

/** Identity facts of an NPC dossier (all SL-visible here; the Regie is SL only). */
export function regieNpcFacts(content: Record<string, unknown>): RegieNpcFact[] {
  const value = (key: string) => Array.isArray(content[key]) ? (content[key] as unknown[]).filter(v => typeof v === 'string').join(' · ') : typeof content[key] === 'string' || typeof content[key] === 'number' ? String(content[key]) : '';
  return ([['title', 'Titel'], ['role', 'Rolle'], ['stance', 'Haltung'], ['affiliation', 'Zugehörigkeit'], ['known_for', 'Bekannt für'], ['npc_status', 'Figurenstatus'], ['location_note', 'Aufenthalt']] as const)
    .map(([key, label]) => ({ label, value: value(key).trim() })).filter(f => f.value);
}

/** The short text of an NPC card: the dossier summary, else the older free text. */
export function regieNpcSummary(content: Record<string, unknown>): string {
  for (const key of ['summary', 'text']) if (typeof content[key] === 'string' && (content[key] as string).trim()) return content[key] as string;
  return '';
}
