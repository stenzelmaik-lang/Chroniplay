/**
 * Neutrale Testgeschichte für Engine-Tests und als Rückfall der lokalen Vorschau, wenn kein privates Skript gefunden wird.
 * Bewusst ohne Setting, Namen oder Bilder einer echten Kampagne: zwei Platzhalter-Figuren, ein Raum, ein verdecktes Blatt.
 */
import type { HeroDef, NovelDef } from '../types.ts';

const vitals = { generation: 13, bloodMax: 10, bloodPerRound: 1, blood: 7, willpower: 4, willpowerTemporary: 4, health: { current: 'Gesund', track: [], status: 'active' } };
const sheet = (wahrnehmung: number, geschick: number, disciplines: { name: string; value: number }[]) => ({
  attributes: { Körperkraft: 2, Geschick: geschick, Widerstandsfähigkeit: 2, Charisma: 2, Manipulation: 2, Erscheinungsbild: 2, Wahrnehmung: wahrnehmung, Intelligenz: 2, Geistesschärfe: 2 },
  skills: { Aufmerksamkeit: 2, Sportlichkeit: 2, Nachforschungen: 1 }, disciplines, virtues: { Gewissen: 3, Selbstbeherrschung: 3, Mut: 3 }, humanity: 7, ...vitals,
});

const HEROES: HeroDef[] = [
  { id: 'a', name: 'Figur A', clan: 'Testclan', tagline: 'Schaut zuerst auf den Boden.', origin: { place: 'Raum A', bg: 'demo-raum', scene: 'A1' },
    portrait: 'demo-a', poses: { neutral: 'demo-a' }, sheet: sheet(3, 2, [{ name: 'Auspex', value: 1 }]), sheetNote: 'Testwerte.', inventory: ['karte'],
    focus: [{ id: 'blick', label: 'Blick', text: 'Gilt beim Detailwurf.', checks: ['detail'] }, { id: 'tempo', label: 'Tempo', text: 'Gilt beim Ausweichen.', checks: ['ausweichen'] }] },
  { id: 'b', name: 'Figur B', clan: 'Testclan', tagline: 'Hat eine Lupe dabei.', origin: { place: 'Raum B', bg: 'demo-raum', scene: 'B1' },
    portrait: 'demo-b', poses: { neutral: 'demo-b' }, sheet: sheet(2, 3, []), sheetNote: 'Testwerte.', inventory: ['lupe'],
    focus: [{ id: 'ruhe', label: 'Ruhe', text: 'Gilt beim Ausweichen.', checks: ['ausweichen'] }] },
];

export const DEMO_NOVEL: NovelDef = {
  id: 'demo', title: 'Probelauf', chapterId: 't1', subtitle: 'Neutrale Testgeschichte der Novel-Engine',
  speakers: { stimme: { name: 'Stimme' }, leitung: { name: 'Leitung' } },
  heroes: HEROES,
  items: {
    brief: { id: 'brief', title: 'Testbrief', text: 'Ein Blatt mit drei Stichworten.', kind: 'journal' },
    lupe: { id: 'lupe', title: 'Lupe', text: 'Schaltet das Zusatzdetail frei.', kind: 'tool' },
    karte: { id: 'karte', title: 'Testkarte', text: 'Ein Würfel mehr, einmal.', kind: 'card' },
  },
  cards: { karte: { id: 'karte', title: 'Testkarte', trigger: 'Detailwurf', effect: '+1 Würfel', consumption: 'Einmal, mit dem Wurf.', window: 'Raum', bonusDice: 1, charges: 1 } },
  gatedAssets: ['demo-geheim'],
  gateAlias: { 'demo-geheim-akte': 'demo-geheim' },
  scenes: {
    S0: { id: 'S0', title: 'Auftakt', chapter: 'Prolog', steps: [
      { t: 'stage', bg: 'demo-raum', cast: [], chapter: { label: 'Prolog', title: 'Probelauf' } },
      { t: 'line', who: 'stimme', text: '„Zwei Leute kommen.“' },
      { t: 'choice', id: 'held', prompt: 'Mit wem beginnt es?', options: [
        { id: 'held-a', label: 'Figur A', intent: 'entscheidung', steps: [{ t: 'set', var: { hero: 'a' } }, { t: 'goto', scene: 'A1' }] },
        { id: 'held-b', label: 'Figur B', intent: 'entscheidung', steps: [{ t: 'set', var: { hero: 'b' } }, { t: 'goto', scene: 'A1' }] },
      ] },
    ] },
    A1: { id: 'A1', title: 'Der Raum', chapter: 'Teil 1 · Der Raum', steps: [
      { t: 'stage', bg: 'demo-raum', cast: [{ who: 'leitung', place: { x: 70, h: 80, b: 0 } }], chapter: null },
      { t: 'closeup', id: 'brief', title: 'Testbrief', lines: ['Eins', 'Zwei', 'Drei'] },
      { t: 'choice', id: 't1', recap: 'Erste Frage', timer: 8, options: [
        { id: 'frage', label: '„Was ist hier los?“', intent: 'nachfragen', remember: 'Die Leitung wird sich das merken.', steps: [{ t: 'line', who: 'leitung', text: '„Sieh selbst.“' }, { t: 'set', flag: 'gefragt' }] },
        { id: 'still', label: 'Schweigen', intent: 'ruhe', steps: [] },
      ] },
      { t: 'examine', id: 'raum', prompt: 'Sieh dich um.', bg: 'demo-raum', spots: [
        { id: 'boden', label: 'Boden', intent: 'untersuchen', hint: 'Keine Probe.', box: [40, 70, 20, 20], steps: [{ t: 'set', flag: 'spur' }, { t: 'journal', entry: { id: 'spur', kind: 'spur', title: 'Spur', text: 'Ein Abdruck.' } }] },
        { id: 'lupe', label: 'Mit der Lupe', intent: 'untersuchen', hint: 'Lupe nötig.', box: [45, 75, 8, 8], cond: { item: 'lupe', flag: 'spur', notFlag: 'detail' }, steps: [{ t: 'set', flag: 'detail' }] },
      ], checks: [{ id: 'detail', label: 'Detail', pool: { attr: 'Wahrnehmung', ability: 'Aufmerksamkeit' }, difficulty: 7, cards: ['karte'], risk: 'Nur das Zusatzdetail.',
        cond: { flag: 'spur', notFlag: 'detail' }, onSuccess: [{ t: 'set', flag: 'detail' }], onFailure: [{ t: 'line', who: 'leitung', text: '„Bis dahin stimmt es.“' }] }],
      leave: { label: 'Weiter', cond: { flag: 'spur' } } },
      { t: 'choice', id: 't2', recap: 'Übung', options: [
        { id: 'ausweichen', label: 'Ausweichen', intent: 'probe', steps: [{ t: 'check', spec: { id: 'ausweichen', label: 'Ausweichen', pool: { attr: 'Geschick', ability: 'Sportlichkeit' }, difficulty: 6, risk: 'Wuchtschaden.',
          onSuccess: [], onFailure: [{ t: 'vitals', op: 'damage-bashing', once: 't2' }] } }] },
        { id: 'abstand', label: 'Abstand', intent: 'ruhe', steps: [] },
      ] },
      { t: 'line', who: 'leitung', text: '„Dreh es um.“' },
      { t: 'reveal', asset: 'demo-geheim', name: 'Name X', prompt: 'Das Blatt liegt verdeckt da.', hotspot: { box: [40, 60, 10, 10], label: 'Blatt umdrehen' },
        poster: { photo: 'demo-geheim-akte', kicker: 'Testakte', title: 'Gesucht', fields: [['Name', 'Name X']], stamp: 'Test' } },
      { t: 'line', who: 'leitung', text: '„Name X.“' },
      { t: 'reward', key: 'ende', xp: 1, label: 'Probelauf beendet' },
      { t: 'end', title: 'Ende', text: 'Ende des Probelaufs.' },
    ] },
  },
  start: 'S0',
};
