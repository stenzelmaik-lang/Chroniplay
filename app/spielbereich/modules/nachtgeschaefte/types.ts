import type { QuestLook } from '@/domain/quests/presentation';

/** Was /api/quests liefert (siehe server/quest-runs.ts). */
export type Line = { speaker: string | null; text: string };
export type Dice = { dice: number; label: string; untrained: boolean } | null;
export type Option = { index: number; label: string; enabled: boolean; bloodCost: number; dice: Dice };
export type LogEntry = { node: string; text: string; dice?: number[]; successes?: number; tone?: 'good' | 'bad' | 'neutral' };
export type Foe = { name: string; figure: string; count: number; health: number; max: number; round: number; rounds: number | null };
export type NodeView = { kind: 'scene' | 'check' | 'fight' | 'end'; title: string; lines: Line[]; outcome?: 'success' | 'partial' | 'fail'; foe?: Foe };
export type Run = { id: string; questId: string; title: string; kind: string; place: string; image: string | null; look: QuestLook; status: string; revision: number; node: NodeView | null;
  options: Option[]; log: LogEntry[]; logTotal: number; jokerUsed: boolean; canJoker: boolean; vitals: { willpower: number; blood: number | null; damage: number; knockout: number };
  damageThisRun: number; reward: { euroMinor: number; items: string[] } | null };
export type BoardQuest = { id: string; title: string; kind: string; place: string; teaser: string; image: string | null; look: QuestLook; run: { id: string; status: string; euroMinor: number; items: string[] } | null };
export type Board = { characters: { id: string; name: string }[]; selectedCharacter: { id: string; name: string } | null; week: string; nextWeek: string; quests: BoardQuest[]; active: Run | null; npcs: { id: string; title: string }[] };
/** Eine Zeile auf der Bühne: Erzähler, Sprecher oder Systemmeldung (Probe, Treffer). */
export type Beat = Line & { tone?: LogEntry['tone']; dice?: number[]; successes?: number; system?: boolean; id?: string };

export const euros = (minor: number) => (minor / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const slug = (text: string) => text.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const STATUS: Record<string, string> = { won: 'Erledigt', partial: 'Halb geschafft', failed: 'Gescheitert', fled: 'Geflohen', knocked_out: 'Niedergeschlagen', active: 'Läuft' };
/** Szenenbild der Quest: eigenes Bild oder der vereinbarte Ablageort. */
export const sceneSrc = (q: { id?: string; questId?: string; image: string | null }) => q.image ?? `/images/quests/szenen/${q.questId ?? q.id}.webp`;
