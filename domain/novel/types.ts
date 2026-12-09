/**
 * Visual Novel: settingunabhängiges Datenformat (erstmals für „Die Jagd nach Lukas Weber“, 09.12.2026).
 * Sprechertext, Bühne, Wahl, Proben und Belohnungen sind getrennte Schritte. Nichts davon berührt Hauptkampagne,
 * Spielstände am Tisch oder Nachtgeschäfte: Ein Novel-Spielstand trägt seinen eigenen Bogen und sein eigenes Inventar.
 */
import type { Pool } from '../quest-engine.ts';

/** Bedingung auf Merker (flags) und Variablen (vars). Alle angegebenen Teile müssen gelten. */
export type Cond = {
  hero?: string | string[];
  flag?: string | string[];
  notFlag?: string | string[];
  var?: Record<string, string | string[]>;
  /** Novel-Inventar enthält den Gegenstand (mit Ladung, falls er Ladungen hat). */
  item?: string;
  /** Disziplin im Novel-Bogen mindestens auf dieser Stufe. */
  discipline?: { name: string; min: number };
  /** Bogen trägt Normalschaden. */
  damaged?: boolean;
};

/** Eine Figur auf der Bühne. sprite = freigestellte Ganzfigur, card = gerahmtes Bild (Szenenbild/Porträt ohne Transparenz). */
export type CastMember = { who: string; pose?: string; kind?: 'sprite' | 'card'; mask?: 'counter'; near?: boolean };
/** Platzhalter in cast/pose: '@hero' ist die gespielte Heldin, '@c1'/'@c2' die beiden Mitfiguren, '@companion' die K09-Begleitung. */

export type Intent = 'gespraech' | 'nachfragen' | 'zuhoeren' | 'untersuchen' | 'probe' | 'ruhe' | 'entscheidung' | 'anmelden' | 'weiter';

export type JournalEntry = { id: string; kind: 'spur' | 'gegenstand' | 'vorhaben' | 'notiz' | 'arbeitsweise'; title: string; text: string };

export type CheckSpec = {
  id: string; label: string; pool: Pool; difficulty: number;
  /** Was passiert wird vorher gezeigt, ohne das Ergebnis zu verraten. */
  risk: string;
  /** Karten, die in diesem Einsatzfenster gelten (Karten-ID). */
  cards?: string[];
  cond?: Cond;
  onSuccess: Step[]; onFailure: Step[]; onBotch?: Step[];
};

export type ExamineSpot = {
  id: string; label: string; intent: Intent; hint: string;
  /** Lage auf dem Bild in Prozent (x, y, Breite, Höhe) und optionaler Bildausschnitt für die Nahansicht. */
  box: [number, number, number, number];
  crop?: [number, number, number, number];
  cond?: Cond; repeatable?: boolean;
  steps: Step[];
};

export type Option = {
  id: string; label: string; intent: Intent;
  /** Kurze Lesehilfe zu Absicht und Risiko. Verrät kein Ergebnis. */
  hint?: string;
  cond?: Cond;
  steps: Step[];
};

export type Step =
  | { t: 'stage'; bg?: string; cut?: string | null; cast?: CastMember[]; chapter?: { label: string; title: string; image?: string } | null; caption?: string | null; fx?: 'flicker' | null; prop?: 'akte' | 'schluessel' | null }
  | { t: 'line'; who: string; text: string; cond?: Cond; pose?: string }
  | { t: 'choice'; id: string; prompt?: string; options: Option[]; cond?: Cond }
  | { t: 'examine'; id: string; prompt: string; bg: string; spots: ExamineSpot[]; leave: { label: string; cond?: Cond }; checks?: CheckSpec[]; cond?: Cond }
  | { t: 'check'; spec: CheckSpec; cond?: Cond }
  | { t: 'set'; flag?: string | string[]; var?: Record<string, string>; cond?: Cond }
  | { t: 'journal'; entry: JournalEntry; cond?: Cond }
  | { t: 'item'; id: string; cond?: Cond }
  | { t: 'closeup'; id: string; title: string; lines: string[]; seal?: string; cond?: Cond }
  | { t: 'reveal'; asset: string; name: string; cond?: Cond }
  | { t: 'vitals'; op: 'damage-bashing' | 'heal-blood'; once: string; cond?: Cond }
  | { t: 'if'; cond: Cond; then: Step[]; else?: Step[] }
  | { t: 'goto'; scene: string; cond?: Cond }
  | { t: 'reward'; key: string; xp: number; label: string }
  | { t: 'end'; title: string; text: string };

export type Scene = { id: string; title: string; steps: Step[] };

export type HeroDef = {
  id: string; name: string; clan: string; tagline: string;
  /** Anzeigename der Herkunftsszene in der Auswahl. */
  origin: { place: string; bg: string; scene: string };
  portrait: string; poses: Record<string, string>;
  /** Novel-Startbogen im Format des ChroniPlay-Charakterbogens (Attribute, Fähigkeiten, Disziplinen, Vitalwerte). */
  sheet: Record<string, unknown>;
  /** Welche Werte Novel-Startwerte sind (nicht aus einem Spielerbogen übernommen). */
  sheetNote: string;
  inventory: string[];
};

export type CardDef = { id: string; title: string; trigger: string; effect: string; consumption: string; window: string; bonusDice?: number; charges: number };
export type ItemDef = { id: string; title: string; text: string; kind: 'journal' | 'tool' | 'card' };

export type NovelDef = {
  id: string; title: string; chapterId: string;
  speakers: Record<string, { name: string; sprite?: string; portrait?: string }>;
  heroes: HeroDef[];
  items: Record<string, ItemDef>;
  cards: Record<string, CardDef>;
  scenes: Record<string, Scene>;
  start: string;
  /** Bilder, die erst nach ihrem Reveal-Schritt ausgeliefert werden dürfen. */
  gatedAssets: string[];
};
