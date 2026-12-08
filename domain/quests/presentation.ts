/**
 * Nachtgeschäfte: wie ein Auftrag aussieht (Kulisse, Wetter, Siegel, Papier).
 * Reine Darstellung ohne Spielwirkung. Neue Aufträge bekommen ihr Aussehen automatisch aus Art und Ort;
 * wer es genauer will, setzt in der Quest `look: { scenery: 'hafen', weather: 'fog' }`.
 * Die Kulissen sind gezeichnete Ersatzbilder, bis ein gemaltes Szenenbild unter
 * public/images/quests/szenen/<questId>.webp liegt.
 */
export const SCENERIES = ['gasse', 'kirmes', 'friedhof', 'wald', 'hafen', 'bar', 'villa', 'museum', 'klinik', 'parkhaus', 'land'] as const;
export const WEATHERS = ['rain', 'fog', 'embers', 'dust', 'lights', 'clear'] as const;
export const SEALS = ['key', 'dagger', 'fist', 'fang', 'cards', 'coin', 'case', 'mask', 'skull', 'car', 'lantern'] as const;
export const PAPERS = ['kraft', 'cream', 'slate', 'black'] as const;

export type Scenery = typeof SCENERIES[number];
export type Weather = typeof WEATHERS[number];
export type Seal = typeof SEALS[number];
export type Paper = typeof PAPERS[number];
export type QuestLook = { scenery: Scenery; weather: Weather; seal: Seal; paper: Paper; wax: string; seed: number };

type Rule<T> = [RegExp, T];
// Reihenfolge zählt: der erste Treffer gewinnt.
const SCENERY_BY_PLACE: Rule<Scenery>[] = [
  [/kirmes|jahrmarkt|rummel/i, 'kirmes'],
  [/friedhof|gruft|kapelle/i, 'friedhof'],
  [/parkhaus|tiefgarage/i, 'parkhaus'],
  [/klinik|krankenhaus|hospital/i, 'klinik'],
  [/museum|galerie|antiquariat|auktion/i, 'museum'],
  [/taberna|gaststätte|kneipe|bar\b|club|wettbüro|imbiss/i, 'bar'],
  [/villa|hotel|weingut|tiergarten|schloss/i, 'villa'],
  [/hafen|schrott|lagerhaus|güter|container|werft|gewerbe/i, 'hafen'],
  [/reichswald|wald|kleingärten|forst/i, 'wald'],
  [/grenze|scheune|landstraße|hof\b|uedem|feld/i, 'land'],
];
const SEAL_BY_KIND: Rule<Seal>[] = [
  [/duell|kampf|faust|prügel/i, 'fist'],
  [/jagd|kopfgeld/i, 'fang'],
  [/grab/i, 'skull'],
  [/auto/i, 'car'],
  [/glücksspiel|poker|wett/i, 'cards'],
  [/betrug|fälsch|kunst/i, 'mask'],
  [/inkasso|schutzgeld|erpress/i, 'coin'],
  [/schmuggel|kurier|hehler/i, 'case'],
  [/raub|überfall/i, 'dagger'],
  [/dieb|einbruch/i, 'key'],
];
const WAX: Record<Seal, string> = { key: '#8d1d1d', dagger: '#7a1220', fist: '#9a2a14', fang: '#5e0f18', cards: '#2c4a3a', coin: '#8a6a1c', case: '#3a3226', mask: '#4a2450', skull: '#2a2a30', car: '#1f3550', lantern: '#6d4a1a' };

function pick<T>(rules: Rule<T>[], text: string, fallback: T) { return rules.find(([re]) => re.test(text))?.[1] ?? fallback; }

/** Kleiner, stabiler Hash (FNV-1a), damit dieselbe Quest immer gleich aussieht. */
export function lookSeed(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function questLook(quest: { id: string; kind: string; place: string; look?: Partial<QuestLook> }): QuestLook {
  const scenery = pick(SCENERY_BY_PLACE, quest.place, 'gasse');
  const seal = pick(SEAL_BY_KIND, quest.kind, 'lantern');
  const weather: Weather = scenery === 'kirmes' ? 'lights' : scenery === 'friedhof' || scenery === 'wald' || scenery === 'land' ? 'fog'
    : scenery === 'bar' ? 'embers' : scenery === 'museum' || scenery === 'villa' || scenery === 'parkhaus' ? 'dust' : 'rain';
  const seed = lookSeed(quest.id);
  const paper = PAPERS[seed % 3];
  return { scenery, weather, seal, paper, wax: WAX[seal], seed, ...quest.look };
}
