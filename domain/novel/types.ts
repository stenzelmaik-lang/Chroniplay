/**
 * Visual Novel: settingunabhängiges Datenformat (09.12.2026). Inhalte (Skript, Figuren, Bildpfade) liegen nicht im Repo,
 * sondern im privaten Projektordner und werden von der lokalen Vorschau zur Laufzeit geladen.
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
export type CastMember = { who: string; pose?: string; kind?: 'sprite' | 'card'; mask?: 'counter'; near?: boolean;
  /** Diorama-Platz in Prozent der Bühne: x = Mitte, h = Höhe, b = Abstand unten (darf negativ sein, Sichtkante verdeckt). */
  place?: Place; cond?: Cond };
export type Place = { x: number; h: number; b: number };
/** Ein Bild auf einer Diorama-Ebene. x = linke Kante in %, w/h = Breite oder Höhe in %, b = Abstand unten in %.
 *  plate: die Hintergrundplatte selbst, mit clip als Sichtkante zugeschnitten (z. B. Tischkante vor einer sitzenden Figur). */
export type LayerSprite = { asset: string; x?: number; r?: number; w?: number; h?: number; b: number; opacity?: number; tilt?: boolean; plate?: string; cond?: Cond;
  /** Freie CSS-Transformation, z. B. Perspektive für ein Foto, das flach auf dem Tisch liegt. */
  transform?: string;
  /** Weiche Maske (CSS mask-image) für Platten, z. B. ein ausgeblendeter Flicken. */
  mask?: string };
/** Fünf Welt-Ebenen: 1 Rückraum (bg), 2 Mittelgrund, 3 Figuren (cast), 4 Greifbares, 5 Sichtkante. Bedienung liegt immer darüber. */
export type Layers = { mid?: LayerSprite[]; props?: LayerSprite[]; front?: LayerSprite[] };
/** Klickbares Objekt in der Szene. Dieselbe Aktion steht immer auch als Knopf im Handlungstext. */
export type Hotspot = { box: [number, number, number, number]; label: string };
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
  /** Nahaufnahme statt Bildausschnitt (eigenes Insert-Bild). */
  zoom?: string;
  steps: Step[];
};

export type Option = {
  id: string; label: string; intent: Intent;
  /** Kurze Lesehilfe zu Absicht und Risiko. Verrät kein Ergebnis. */
  hint?: string;
  cond?: Cond;
  /** Dieselbe Wahl als anklickbares Objekt in der Szene. */
  hotspot?: Hotspot;
  /** Nur bei abgelaufenem Timer: nicht sichtbar, nie bewusst wählbar (Zögern ist keine Entscheidung). Ohne Timer unerreichbar. */
  onTimeout?: boolean;
  /** Kurze Einblendung nach der Wahl, z. B. „X wird sich das merken.“ Reine Anzeige, keine Regelwirkung. */
  remember?: string;
  /** Diese Wahl als Karte in der offenen Ermittlungsakte (Karten-ID). */
  card?: string;
  steps: Step[];
};
/** Fahndungsblatt/Akte, die nach einem Reveal als Objekt auf der Bühne liegt. Texte kommen aus dem (privaten) Skript. */
export type Poster = { photo?: string; kicker?: string; title: string; ref?: string; fields: [string, string][]; stamp?: string; note?: string; sign?: string };

/** Ermittlungsakte: Karten liegen auf einer Mappe, Verbindungen und Stempel erscheinen je nach Spielstand. Texte kommen aus dem Skript. */
export type BoardCard = { id: string; kind: 'foto' | 'aussage' | 'notiz' | 'schluss' | 'frage'; title: string; text: string;
  /** Foto-Asset und optional Ausschnitt [x, y, w, h] in Prozent. */
  photo?: string; crop?: [number, number, number, number];
  /** Mittelpunkt auf der Mappe in Prozent und Drehung in Grad. */
  at: [number, number]; rot?: number; cond?: Cond };
export type BoardLink = { from: string; to: string; label?: string; tone?: 'fest' | 'verworfen'; cond?: Cond };
export type BoardStamp = { card: string; text: string; tone?: 'rot' | 'blau'; cond?: Cond };
export type BoardSpec = { id: string; title: string; ref?: string; bg?: string; cards: BoardCard[]; links?: BoardLink[]; stamps?: BoardStamp[] };

/** Bilder eines Schriftstücks (Asset-IDs). */
export type DocSpec = { envelope?: { sealed: string; open: string; shard?: string }; pages: string[];
  /** Optionale Bilder für die Darstellung: Unterlage (Schreibtisch) und Papierstruktur, die über Briefseiten gelegt wird. */
  desk?: string; paper?: string };

export type Step =
  | { t: 'stage'; bg?: string; cut?: string | null; cast?: CastMember[]; chapter?: { label: string; title: string; image?: string } | null; caption?: string | null; fx?: 'flicker' | null; prop?: 'akte' | null; layers?: Layers | null; poster?: null;
      /** Ermittlungsakte (ID aus NovelDef.boards) offen auf dem Tisch, bis board: null. */
      board?: string | null }
  | { t: 'line'; who: string; text: string; cond?: Cond; pose?: string }
  | { t: 'choice'; id: string; prompt?: string; options: Option[]; cond?: Cond;
      /** Sekunden bis zur Standardantwort (erste Option mit intent 'ruhe'). Nur mit einer solchen Option; in den Einstellungen abschaltbar. */
      timer?: number;
      /** Überschrift für die Entscheidungsübersicht am Kapitelende. */
      recap?: string;
      /** In der offenen Akte: diese Karte wird auf die Karte der gewählten Option gezogen. */
      drag?: string;
      /** In der offenen Akte: die Karten der Optionen werden auf diese Karte gelegt. */
      target?: string }
  | { t: 'examine'; id: string; prompt: string; bg: string; cast?: CastMember[]; layers?: Layers; spots: ExamineSpot[]; leave: { label: string; cond?: Cond }; checks?: CheckSpec[]; cond?: Cond }
  | { t: 'check'; spec: CheckSpec; cond?: Cond }
  | { t: 'set'; flag?: string | string[]; var?: Record<string, string>; cond?: Cond }
  | { t: 'journal'; entry: JournalEntry; cond?: Cond }
  | { t: 'item'; id: string; cond?: Cond }
  | { t: 'closeup'; id: string; title: string; lines: string[]; seal?: string; cond?: Cond;
      /** Schriftstück als echtes Papier: optional erst ein Umschlag (versiegelt → Siegel brechen → geöffnet), dann die Seitenbilder.
       *  `lines` bleiben der Lesetext für Vorlesen und Akte. */
      doc?: DocSpec }
  | { t: 'reveal'; asset: string; name: string; cond?: Cond; hotspot?: Hotspot;
      /** Erzählzeile und Rückseiten-Bild, solange das Motiv verdeckt ist. */
      prompt?: string; back?: string; poster?: Poster }
  | { t: 'vitals'; op: 'damage-bashing' | 'heal-blood'; once: string; cond?: Cond }
  | { t: 'if'; cond: Cond; then: Step[]; else?: Step[] }
  | { t: 'goto'; scene: string; cond?: Cond }
  | { t: 'reward'; key: string; xp: number; label: string }
  | { t: 'end'; title: string; text: string };

export type Scene = { id: string; title: string; steps: Step[];
  /** Kopfzeile während der Szene, z. B. „Kapitel 1 · …“. */
  chapter?: string };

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
  /** Wählbarer Schwerpunkt (V20-Spezialisierung): Zehnen zählen bei den genannten Proben doppelt. */
  focus: FocusDef[];
};
export type FocusDef = { id: string; label: string; text: string; checks: string[] };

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
  /** Weitere Bilder, die mit einem Reveal-Motiv freigegeben werden (Bild-ID → Reveal-Motiv). */
  gateAlias?: Record<string, string>;
  /** Untertitel für den Titelbildschirm. */
  subtitle?: string;
  /** Schlüsselbild des Titelbildschirms. */
  keyArt?: string;
  /** Zusätzliche lokale Bilder außerhalb der Bildmanifeste: Pfad relativ zum Inhaltsordner, Prüfsumme Pflicht. */
  extraAssets?: { id: string; file: string; sha256: string }[];
  /** Bildmanifeste (TSV mit Spalten ID, Datei, SHA256) im Inhaltsordner; base = Ordner, relativ zu dem die Dateipfade gelten. */
  manifests?: { file: string; base: string }[];
  /** Ermittlungsakten, die eine Bühne mit board: <id> aufschlägt. */
  boards?: Record<string, BoardSpec>;
};
