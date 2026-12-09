/**
 * Drei vorgefertigte Heldinnen mit eigenen Novel-Startbögen.
 * Format = ChroniPlay-Charakterbogen (attributes, skills, disciplines, Vitalwerte), damit readSheet/poolFor/applyVitals
 * aus dem bestehenden Würfel- und Bogenunterbau unverändert greifen.
 * ALLE Zahlen sind NOVEL-STARTWERTE (Vorschlag von Claude, 09.12.2026): V20-Erschaffung 7/5/3, 13/9/5, 3 Disziplinpunkte,
 * 7 Tugendpunkte, 13. Generation, ohne Hintergründe und Freebies. Kein Wert stammt aus einem Spielerbogen; nichts wird importiert.
 * Vor einer Freigabe gegen die Hausregeln prüfen lassen.
 */
import type { HeroDef } from '../types.ts';

const vitals = (willpower: number, blood: number) => ({ generation: 13, bloodMax: 10, bloodPerRound: 1, blood, willpower, willpowerTemporary: willpower, health: { current: 'Gesund', track: [], status: 'active' } });
const NOTE = 'Novel-Startwerte (Vorschlag nach V20-Erschaffung 7/5/3 · 13/9/5 · 3 Disziplinpunkte, 13. Generation). Nur für diesen Novel-Spielstand, kein Import aus Spielerbögen, kein Übertrag in die Hauptkampagne. Noch gegen die Hausregeln zu prüfen.';

export const HEROES: HeroDef[] = [
  {
    id: 'mara', name: 'Mara Fenn', clan: 'Gangrel', tagline: 'Liest den Boden, bevor sie einem Brief glaubt.',
    origin: { place: 'Schwarzwald', bg: 'bg-intro-mara-wald', scene: 'K01' },
    portrait: 'hero-mara-portraet', poses: { neutral: 'hero-mara-neutral', wachsam: 'hero-mara-wachsam', hockend: 'hero-mara-hockend' },
    sheet: {
      attributes: { Körperkraft: 3, Geschick: 3, Widerstandsfähigkeit: 4, Charisma: 2, Manipulation: 2, Erscheinungsbild: 2, Wahrnehmung: 4, Intelligenz: 2, Geistesschärfe: 2 },
      skills: { Aufmerksamkeit: 3, Sportlichkeit: 3, Handgemenge: 3, Einschüchtern: 2, Empathie: 1, Ausflüchte: 1, Überleben: 3, Heimlichkeit: 3, Tierkunde: 2, Fahren: 1, Nachforschungen: 2, Okkultismus: 1, Medizin: 1, Gesetzeskenntnis: 1 },
      disciplines: [{ name: 'Animalismus', value: 1 }, { name: 'Gestaltwandel', value: 1 }, { name: 'Seelenstärke', value: 1 }],
      virtues: { Gewissen: 3, Selbstbeherrschung: 3, Mut: 4 }, humanity: 6, ...vitals(4, 7),
    },
    sheetNote: NOTE, inventory: ['notizstreifen'],
    focus: [
      { id: 'faehrtenlesen', label: 'Fährtenlesen', text: 'Spuren am Boden und im Staub. Gilt beim Detailwurf im Übungsraum.', checks: ['detail'] },
      { id: 'wachsamkeit', label: 'Wachsamkeit', text: 'Gefahr kommen sehen. Gilt beim Ausweichen in der Übung mit Vance.', checks: ['deckung'] },
    ],
  },
  {
    id: 'toreador', name: 'Romy Dorn', clan: 'Toreador', tagline: 'Sieht zuerst, wohin ein Raum den Blick lenkt.',
    origin: { place: 'Berlin-Kreuzberg', bg: 'bg-intro-elise-atelier', scene: 'K02' },
    portrait: 'hero-toreador-portraet', poses: { neutral: 'hero-toreador-neutral', nachdenken: 'hero-toreador-nachdenken', geste: 'hero-toreador-geste' },
    sheet: {
      attributes: { Körperkraft: 2, Geschick: 2, Widerstandsfähigkeit: 2, Charisma: 3, Manipulation: 3, Erscheinungsbild: 4, Wahrnehmung: 4, Intelligenz: 2, Geistesschärfe: 2 },
      skills: { Ausdruck: 3, Empathie: 3, Aufmerksamkeit: 3, Szenekenntnis: 2, Ausflüchte: 1, Sportlichkeit: 1, Handwerk: 3, Etikette: 3, Vortrag: 1, Heimlichkeit: 1, Fahren: 1, 'Akademisches Wissen': 2, Nachforschungen: 1, Computer: 1, Finanzen: 1 },
      disciplines: [{ name: 'Auspex', value: 1 }, { name: 'Präsenz', value: 2 }],
      virtues: { Gewissen: 4, Selbstbeherrschung: 3, Mut: 3 }, humanity: 7, ...vitals(3, 7),
    },
    sheetNote: NOTE, inventory: ['notizstreifen'],
    focus: [
      { id: 'komposition', label: 'Komposition', text: 'Erkennen, wohin ein Raum den Blick lenkt. Gilt beim Detailwurf im Übungsraum.', checks: ['detail'] },
      { id: 'menschenkenntnis', label: 'Menschenkenntnis', text: 'Absicht im Körper lesen. Gilt beim Ausweichen in der Übung mit Vance.', checks: ['deckung'] },
    ],
  },
  {
    id: 'elisa', name: 'Elisa', clan: 'Brujah', tagline: 'Will wissen, in welcher Reihenfolge etwas passiert ist.',
    origin: { place: 'Hamburg, Hafen', bg: 'bg-intro-jette-hafen', scene: 'K03' },
    portrait: 'hero-elisa-portraet', poses: { neutral: 'hero-elisa-neutral', druck: 'hero-elisa-druck', beobachten: 'hero-elisa-beobachten' },
    sheet: {
      attributes: { Körperkraft: 3, Geschick: 4, Widerstandsfähigkeit: 3, Charisma: 2, Manipulation: 2, Erscheinungsbild: 2, Wahrnehmung: 3, Intelligenz: 3, Geistesschärfe: 2 },
      skills: { Handgemenge: 3, Sportlichkeit: 3, Aufmerksamkeit: 3, Einschüchtern: 2, Führungsqualitäten: 1, Szenekenntnis: 1, Nahkampf: 2, Fahren: 2, Heimlichkeit: 2, Handwerk: 1, Überleben: 2, Nachforschungen: 2, Gesetzeskenntnis: 1, Politik: 1, Medizin: 1 },
      disciplines: [{ name: 'Geschwindigkeit', value: 1 }, { name: 'Potenz', value: 1 }, { name: 'Präsenz', value: 1 }],
      virtues: { Gewissen: 3, Selbstbeherrschung: 2, Mut: 5 }, humanity: 5, ...vitals(5, 7),
    },
    sheetNote: NOTE, inventory: ['lupe', 'notizstreifen'],
    focus: [
      { id: 'ablaufanalyse', label: 'Ablaufanalyse', text: 'Reihenfolgen rekonstruieren. Gilt beim Detailwurf im Übungsraum.', checks: ['detail'] },
      { id: 'selbstbeherrschung', label: 'Selbstbeherrschung', text: 'Unter Druck ruhig bleiben. Gilt beim Ausweichen in der Übung mit Vance.', checks: ['deckung'] },
    ],
  },
];
