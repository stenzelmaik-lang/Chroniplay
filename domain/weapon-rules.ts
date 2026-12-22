/** Ausrüstung am Spieltisch: aus Waffe, Charakterbogen und Ansage wird ein Würfelpool.
 * Reine Rechnung ohne Zufall und ohne Speichern. Jeder Posten nennt seine Grundlage: „bogen“ (Wert der Figur),
 * „v20“ (Regel aus dem Grundregelwerk) oder „haus“ (ChroniPlay-Hausregel). Server und Oberfläche rechnen mit
 * derselben Funktion; maßgeblich ist immer das Ergebnis des Servers. */

export const WEAPON_RULES_VERSION = 'v20-waffen-1';
export type DamageKind = 'bashing' | 'lethal' | 'aggravated';
export type RuleBasis = 'bogen' | 'v20' | 'haus' | 'sl';
export type FireMode = 'single' | 'burst' | 'auto';
export type AccessoryKind = 'scope' | 'reddot' | 'laser' | 'light' | 'suppressor' | 'bipod';
export type WeaponRules = Readonly<{
  kind: 'ranged' | 'melee' | 'thrown'; basis: 'v20' | 'haus';
  attack: Readonly<{ attribute: string; ability: string }>;
  damage: Readonly<{ kind: DamageKind; base: 'fixed' | 'strength'; dice: number }>;
  accuracy: number; minStrength: number; hands: number; concealment: 'T' | 'J' | 'M' | 'N';
  range?: number | null; rate?: number | null; capacity?: number | null; ammoGroup?: string | null; reloadTurns?: number | null;
  modes?: readonly FireMode[]; builtIn?: readonly AccessoryKind[];
}>;
export type AmmoRules = Readonly<{ group: string; rounds: number; label: string; damage: number; kind: DamageKind | null; fixedDamage: number | null; armor: number; rangeFactor: number }>;
export type AccessoryRules = Readonly<{ kind: AccessoryKind; slot: string; groups: readonly string[]; note: string }>;
export type WeaponRuleBook = Readonly<{ version: string; sourceStatus: string; weapons: Record<string, WeaponRules>; ammo: Record<string, AmmoRules>; accessories: Record<string, AccessoryRules> }>;

export const attackRanges = ['close', 'normal', 'long'] as const;
export const attackCovers = ['none', 'light', 'good', 'superior'] as const;
export const attackZones = ['body', 'limb', 'head', 'heart'] as const;
export type AttackChoice = Readonly<{
  mode: FireMode; range: typeof attackRanges[number]; aim: number; cover: typeof attackCovers[number]; zone: typeof attackZones[number];
  dark: boolean; dice: number; difficulty: number;
}>;
export const defaultAttack: AttackChoice = Object.freeze({ mode: 'single', range: 'normal', aim: 0, cover: 'none', zone: 'body', dark: false, dice: 0, difficulty: 0 });
/** Werte der angreifenden Figur, vom Server aus dem Bogen gelesen. */
export type AttackTraits = Readonly<{ attribute: number; ability: number; strength: number; perception: number; potence: number; wounds: number; armorPenalty: number }>;
export type RulePart = Readonly<{ id: string; label: string; amount: number; basis: RuleBasis }>;
export type AttackResult = Readonly<{
  pool: number; difficulty: number; shots: number; capped: boolean; blocked: string | null;
  poolParts: readonly RulePart[]; difficultyParts: readonly RulePart[];
}>;

export const modeLabels: Record<FireMode, string> = { single: 'Einzelschuss', burst: 'Feuerstoß', auto: 'Dauerfeuer' };
export const rangeLabels = { close: 'Kürzeste Distanz', normal: 'Normale Reichweite', long: 'Große Reichweite' } as const;
export const coverLabels = { none: 'Keine Deckung', light: 'Leichte Deckung', good: 'Gute Deckung', superior: 'Fast ganz gedeckt' } as const;
export const zoneLabels = { body: 'Körper', limb: 'Arm oder Bein', head: 'Kopf', heart: 'Herz' } as const;
export const damageKindLabels: Record<DamageKind, string> = { bashing: 'Wucht', lethal: 'Tödlich', aggravated: 'Schwer' };
export const concealmentLabels = { T: 'Tasche', J: 'Jacke', M: 'Mantel', N: 'nicht verbergbar' } as const;
const coverDifficulty = { none: 0, light: 1, good: 2, superior: 3 } as const;
const zoneDifficulty = { body: 0, limb: 1, head: 2, heart: 3 } as const;
const zoneDamage = { body: 0, limb: 0, head: 1, heart: 2 } as const;
/** Fertigkeiten ohne Wert: +1 SG. Talente (Sportlichkeit, Handgemenge) haben diesen Zuschlag nicht. */
const untrainedSkills = new Set(['Schusswaffen', 'Nahkampf']);
export const POOL_LIMIT = 30;

/** Schaden als Text für Karte und Protokoll, etwa „Körperkraft +2 Tödlich“. */
export function damageText(w: Pick<WeaponRules, 'damage'>, ammo?: AmmoRules | null): string {
  const kind = damageKindLabels[ammo?.kind ?? w.damage.kind];
  if (w.damage.base === 'strength') return `Körperkraft${w.damage.dice ? ' +' + w.damage.dice : ''} · ${kind}`;
  return `${Math.max(1, ammo?.fixedDamage ?? w.damage.dice + (ammo?.damage ?? 0))} · ${kind}`;
}
/** Reichweite in Metern: V20 rechnet bis zur doppelten Grundreichweite, darüber ist kein Schuss mehr möglich. */
export function rangeMeters(w: WeaponRules, ammo?: AmmoRules | null) {
  const normal = Math.max(1, Math.round((w.range ?? 1) * (ammo?.rangeFactor ?? 1)));
  return { close: 2, normal, long: normal * 2 };
}
export function accessoryFits(w: WeaponRules, a: AccessoryRules) { return w.kind === 'ranged' && !!w.ammoGroup && a.groups.includes(w.ammoGroup) && !w.builtIn?.includes(a.kind); }

/** Der Angriffswurf. `loaded` ist die Zahl der Schüsse im Magazin (null = Waffe ohne Magazin). */
export function deriveAttack(w: WeaponRules, t: AttackTraits, c: AttackChoice, loaded: number | null, accessories: readonly AccessoryKind[] = []): AttackResult {
  const poolParts: RulePart[] = [], difficultyParts: RulePart[] = [];
  const add = (id: string, label: string, amount: number, basis: RuleBasis) => { if (amount) poolParts.push(Object.freeze({ id, label, amount, basis })); };
  const raise = (id: string, label: string, amount: number, basis: RuleBasis) => { if (amount) difficultyParts.push(Object.freeze({ id, label, amount, basis })); };
  const gear = new Set<AccessoryKind>([...(w.builtIn ?? []), ...accessories]), ranged = w.kind === 'ranged', mode: FireMode = ranged ? c.mode : 'single';
  let blocked: string | null = null;

  poolParts.push(Object.freeze({ id: 'attribute', label: w.attack.attribute, amount: t.attribute, basis: 'bogen' }));
  poolParts.push(Object.freeze({ id: 'ability', label: w.attack.ability, amount: t.ability, basis: 'bogen' }));
  add('wounds', 'Verletzung', t.wounds, 'v20');
  if (w.attack.attribute === 'Geschick') add('armor', 'Getragene Rüstung', t.armorPenalty, 'v20');
  add('handling', ranged ? 'Schuss-Bonus der Waffe' : 'Führigkeit der Waffe', w.accuracy, 'haus');
  add('weight', 'Zu schwer für die Körperkraft', -Math.max(0, w.minStrength - t.strength), 'haus');

  difficultyParts.push(Object.freeze({ id: 'base', label: 'Grundwert', amount: 6, basis: 'v20' }));
  if (t.ability === 0 && untrainedSkills.has(w.attack.ability)) raise('untrained', w.attack.ability + ' ohne Wert', 1, 'v20');

  let shots = 0;
  if (ranged) {
    if (!(w.modes ?? ['single']).includes(mode)) blocked = 'Diese Waffe kann das nicht: ' + modeLabels[mode] + '.';
    const recoil = (n: number) => gear.has('bipod') && c.aim > 0 ? n - 1 : n;
    if (mode === 'burst') { shots = 3; add('burst', 'Feuerstoß', 2, 'v20'); raise('recoil', 'Rückstoß', recoil(1), 'v20'); }
    else if (mode === 'auto') {
      shots = loaded ?? 0; add('auto', 'Dauerfeuer', 10, 'v20'); raise('recoil', 'Rückstoß', recoil(2), 'v20');
      if (c.zone !== 'body') blocked ??= 'Dauerfeuer lässt sich nicht auf eine Körperstelle richten.';
      if (loaded !== null && w.capacity && loaded * 2 < w.capacity) blocked ??= 'Für Dauerfeuer muss das Magazin mindestens halb voll sein.';
    } else shots = 1;
    if (loaded !== null && loaded < Math.max(1, mode === 'burst' ? 3 : 1)) blocked ??= loaded ? 'Zu wenig Munition für diese Feuerart.' : 'Das Magazin ist leer. Lade zuerst nach.';
    // V20: Zielen gilt nur für einen einzelnen Schuss und braucht mindestens einen Punkt in der Fähigkeit.
    const aim = mode === 'single' && t.ability > 0 ? Math.min(c.aim, t.perception) : 0;
    add('aim', 'Gezielt', aim, 'v20');
    if (aim > 0 && gear.has('scope')) add('scope', 'Zielfernrohr', 2, 'v20');
    else if (gear.has('reddot') && c.range !== 'long') add('reddot', 'Rotpunktvisier', 1, 'haus');
    if (gear.has('laser') && c.range === 'close') add('laser', 'Laser', 1, 'haus');
    if (c.range === 'close') raise('range', 'Kürzeste Distanz', -2, 'v20');
    if (c.range === 'long') raise('range', 'Große Reichweite', 2, 'v20');
  }
  if (w.kind !== 'melee') raise('cover', coverLabels[c.cover], coverDifficulty[c.cover], 'v20');
  raise('zone', 'Gezielter Treffer: ' + zoneLabels[c.zone], zoneDifficulty[c.zone], 'v20');
  if (c.dark && !gear.has('light')) raise('dark', 'Dunkelheit', 2, 'haus');
  add('gm', 'Ansage der Spielleitung', c.dice, 'sl');
  raise('gm', 'Ansage der Spielleitung', c.difficulty, 'sl');

  const rawPool = poolParts.reduce((n, p) => n + p.amount, 0), rawDifficulty = difficultyParts.reduce((n, p) => n + p.amount, 0);
  if (rawPool < 1) blocked ??= 'Nach allen Abzügen bleibt kein Würfel übrig.';
  if (rawDifficulty > 10) blocked ??= 'Die Schwierigkeit läge über 10. So ist der Angriff nicht möglich.';
  return Object.freeze({ pool: Math.max(0, Math.min(POOL_LIMIT, rawPool)), difficulty: Math.max(2, Math.min(10, rawDifficulty)), shots, capped: rawPool > POOL_LIMIT, blocked,
    poolParts: Object.freeze(poolParts), difficultyParts: Object.freeze(difficultyParts) });
}

export type DamageResult = Readonly<{ pool: number; difficulty: 6; kind: DamageKind; kindAgainstVampire: DamageKind; armorShift: number; parts: readonly RulePart[] }>;
/** Der Schadenswurf nach einem Treffer: Grundschaden plus jeder Erfolg über den ersten hinaus. */
export function deriveDamage(w: WeaponRules, t: Pick<AttackTraits, 'strength' | 'potence'>, netSuccesses: number, zone: AttackChoice['zone'], ammo?: AmmoRules | null): DamageResult {
  if (!Number.isSafeInteger(netSuccesses) || netSuccesses < 1) throw Error('Ohne Treffer gibt es keinen Schadenswurf.');
  const parts: RulePart[] = [], add = (id: string, label: string, amount: number, basis: RuleBasis) => { if (amount) parts.push(Object.freeze({ id, label, amount, basis })); };
  if (w.damage.base === 'strength') { add('strength', 'Körperkraft', t.strength, 'bogen'); add('potence', 'Disziplin Potenz', t.potence, 'v20'); }
  if (ammo?.fixedDamage != null) add('weapon', ammo.label, ammo.fixedDamage, 'haus');
  else { add('weapon', 'Waffe', w.damage.dice, w.basis); add('ammo', ammo?.label ?? '', ammo?.damage ?? 0, 'haus'); }
  add('successes', 'Zusätzliche Erfolge', netSuccesses - 1, 'v20');
  add('zone', 'Gezielter Treffer: ' + zoneLabels[zone], zoneDamage[zone], 'v20');
  // V20: Stumpfe Nahkampfwaffen verletzen mit einem gezielten Kopftreffer tödlich.
  const kind = w.kind === 'melee' && w.damage.kind === 'bashing' && zone === 'head' ? 'lethal' : ammo?.kind ?? w.damage.kind;
  // V20: Kugeln und Bolzen richten bei Kainiten nur Wuchtschaden an, außer der Kopf (Bolzen auch: das Herz) wird gezielt getroffen.
  const vital = zone === 'head' || zone === 'heart' && ['crossbow', 'arrow'].includes(w.ammoGroup ?? '');
  return Object.freeze({ pool: Math.max(1, Math.min(POOL_LIMIT, parts.reduce((n, p) => n + p.amount, 0))), difficulty: 6, kind,
    kindAgainstVampire: w.kind === 'ranged' && kind === 'lethal' && !vital ? 'bashing' : kind, armorShift: ammo?.armor ?? 0, parts: Object.freeze(parts) });
}

export type Victim = 'vampire' | 'mortal';
export type SoakTraits = Readonly<{ stamina: number; fortitude: number; armor: number }>;
/** Absorption. Sterbliche widerstehen tödlichem Schaden nur mit Rüstung; Feuer hält weder Fleisch noch Weste auf. */
export function deriveSoak(victim: Victim, kind: DamageKind, t: SoakTraits, armorShift = 0) {
  const parts: RulePart[] = [], add = (id: string, label: string, amount: number, basis: RuleBasis) => { if (amount) parts.push(Object.freeze({ id, label, amount, basis })); };
  if (kind === 'bashing' || victim === 'vampire' && kind === 'lethal') add('stamina', 'Widerstandsfähigkeit', t.stamina, 'bogen');
  if (victim === 'vampire') add('fortitude', 'Disziplin Seelenstärke', t.fortitude, 'v20');
  if (kind !== 'aggravated' && t.armor > 0) { add('armor', 'Rüstung', t.armor, 'v20'); add('ammo', 'Munition gegen Rüstung', Math.max(-t.armor, armorShift), 'haus'); }
  return Object.freeze({ pool: Math.max(0, Math.min(POOL_LIMIT, parts.reduce((n, p) => n + p.amount, 0))), difficulty: 6 as const, parts: Object.freeze(parts) });
}
/** Was am Ende auf der Gesundheitsleiste landet. Kainiten halbieren Wucht nach der Absorption (abgerundet). */
export function damageLevels(victim: Victim, kind: DamageKind, damageSuccesses: number, soakSuccesses: number): number {
  const rest = Math.max(0, damageSuccesses - soakSuccesses);
  return victim === 'vampire' && kind === 'bashing' ? Math.floor(rest / 2) : rest;
}

/** Hausregel: Fachgerät hilft. Proben mit passender Ausrüstung dieser Kategorien erhalten einen Würfel. */
const helpfulCategories = new Set(['Werkzeug', 'Medizin', 'Elektronik']);
export const equipmentBonus = (category: string) => helpfulCategories.has(category) ? 1 : 0;
/** Verfügbare Schüsse in mitgeführten Packungen; verschossene Patronen zählt der Eintrag selbst mit. */
export function roundsLeft(quantity: number, ammo: AmmoRules, spent: number) { return Math.max(0, quantity * ammo.rounds - Math.max(0, spent)); }

/** Eigene Waffen ohne Katalogvorlage: liest „4“ oder „Kraft+2“ aus dem Waffenprofil. Unlesbares ergibt keine Regel. */
export function customWeapon(profile: { damage: string; range?: string; capacity?: string; weaponType?: string; concealmentClass?: 'T' | 'J' | 'M' | 'N' | null } | undefined): WeaponRules | null {
  if (!profile) return null;
  const kind: DamageKind = /schwer/i.test(profile.damage) ? 'aggravated' : /wucht|schlag/i.test(profile.damage) ? 'bashing' : 'lethal';
  const strength = /^\s*(?:Kraft|Körperkraft)\s*(?:\+\s*(\d{1,2}))?/i.exec(profile.damage), fixed = /^\s*(\d{1,2})(?!\d)/.exec(profile.damage);
  if (!strength && !fixed) return null;
  const dice = Math.min(20, Number(strength ? strength[1] ?? 0 : fixed![1]));
  if (!strength && dice < 1) return null;
  const common = { basis: 'haus' as const, damage: { kind, base: strength ? 'strength' as const : 'fixed' as const, dice }, accuracy: 0, minStrength: 1, hands: 1, concealment: profile.concealmentClass ?? 'N' as const };
  if (strength || profile.weaponType === 'MELEE') return { kind: 'melee', attack: { attribute: 'Geschick', ability: 'Nahkampf' }, ...common };
  const range = /\d{1,4}/.exec(profile.range ?? ''), capacity = /\d{1,3}/.exec(profile.capacity ?? '');
  return { kind: 'ranged', attack: { attribute: 'Geschick', ability: 'Schusswaffen' }, ...common, range: range ? Math.max(1, Number(range[0])) : 20, capacity: capacity ? Number(capacity[0]) || null : null, ammoGroup: null, modes: ['single'], builtIn: [] };
}

/** Was der Spieltisch über einen ausgespielten Gegenstand weiß. `own` nur für die Person, der er gehört. */
export type CombatAmmoOption = Readonly<{ itemId: string; name: string; label: string; left: number; damage: string }>;
export type CombatAccessoryOption = Readonly<{ itemId: string; name: string; kind: AccessoryKind; slot: string; note: string }>;
export type CombatItemAction = Readonly<{ id: string; label: string; attribute: string; ability: string; note: string; pool: number | null; difficulty: number; parts: readonly RulePart[]; blocked: string | null }>;
export type CombatView = Readonly<{
  itemId: string; name: string; category: string; weightGrams: number | null; weapon: WeaponRules | null; armor: Readonly<{ value: number; dexterityPenalty: number }> | null;
  own: null | Readonly<{ characterId: string; characterName: string; blocked: string | null; traits: AttackTraits | null; loaded: number | null; ammo: AmmoRules | null; ammoOptions: readonly CombatAmmoOption[]; accessories: readonly CombatAccessoryOption[]; actions: readonly CombatItemAction[] }>;
}>;
export type CombatPhase = 'attack' | 'damage' | 'soak' | 'check';
/** Steht am Würfelereignis. Die Runde sieht Waffe, Rechnung und Ergebnis; `resolution` bleibt verdeckt, bis die SL offen würfelt. */
export type CombatRef = Readonly<{
  phase: CombatPhase; title: string; itemId: string; itemName: string; characterId?: string;
  /** Gesetzt, wenn eine Standardfigur der Spielleitung handelt oder widersteht. `figureId` verlässt den Server nur für die SL. */
  figureId?: string; npc?: true; parts: readonly RulePart[]; difficultyParts: readonly RulePart[];
  zone?: AttackChoice['zone']; mode?: FireMode; shots?: number; ammo?: AmmoRules | null; attackId?: string; damageId?: string;
  damageKind?: DamageKind; kindAgainstVampire?: DamageKind; armorShift?: number;
  resolution?: CombatResolution;
}>;
export type CombatResolution = Readonly<{ victim?: Victim; characterId: string | null; figureId?: string; name: string; soakId: string | null; kind: DamageKind; levels: number; applied: boolean; open: boolean }>;

/** Was die Runde von einem Wurf erfährt: Werte, Name und Kennung einer Gegnerfigur bleiben bei der Spielleitung. */
export function playerCombatRef(ref: CombatRef): CombatRef {
  const { resolution, figureId: _figure, ...rest } = ref; void _figure;
  const secret: CombatRef = ref.npc ? { ...rest, parts: [], difficultyParts: [] } : rest;
  if (!resolution?.open) return secret;
  if (!resolution.figureId) return { ...secret, resolution };
  const { figureId: _target, victim: _victim, ...shown } = resolution; void _target; void _victim;
  return { ...secret, resolution: { ...shown, name: 'Gegner' } };
}
/** Alles, womit die Spielleitung eine Figur bewaffnen kann. */
export type Arsenal = Readonly<{
  weapons: readonly Readonly<{ id: string; name: string; group: string; image: string | null; rules: WeaponRules }>[];
  ammo: readonly Readonly<{ id: string; name: string; rules: AmmoRules }>[];
  accessories: readonly Readonly<{ id: string; name: string; rules: AccessoryRules }>[];
}>;
