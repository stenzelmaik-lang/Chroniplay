import type { InventoryItem, ItemLocation } from './inventory.ts';

export type InventoryMass = { knownGrams: number; unknownEntries: number };
export type ItemLogistics = { effectiveLocation: ItemLocation; own: InventoryMass; contents: InventoryMass; total: InventoryMass };
const zero = (): InventoryMass => ({ knownGrams: 0, unknownEntries: 0 });
const plus = (a: InventoryMass, b: InventoryMass): InventoryMass => ({ knownGrams: a.knownGrams + b.knownGrams, unknownEntries: a.unknownEntries + b.unknownEntries });
const validMass = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 100_000_000;

/** A read-only forest. Every physical entry contributes its own mass exactly once.
 * Nested entries inherit their root's location; moving a bag never rewrites contents.
 * Incomplete excerpts and old unknown weights never masquerade as a complete load. */
export function inventoryLogistics(entries: readonly InventoryItem[]) {
  const active = entries.filter(i => i.lifecycleStatus === 'ACTIVE');
  const index = new Map(active.map(i => [i.id, i]));
  const children = new Map<string, InventoryItem[]>();
  const issues: string[] = [];
  const issue = (text: string) => { if (!issues.includes(text)) issues.push(text); };
  if (index.size !== active.length) issue('Doppelte Gegenstandskennung im Inventar.');
  const locations = new Map<string, ItemLocation>();
  for (const entry of active) {
    if (!Number.isSafeInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > 100000) issue('Ungültige Gegenstandsmenge.');
    if (entry.unitWeightGrams !== undefined && !validMass(entry.unitWeightGrams)) issue('Ungültiges Stückgewicht.');
    if (entry.container && (!validMass(entry.container.maxContentWeightGrams) || entry.container.maxContentWeightGrams === 0)) issue('Ungültige Gewichtsgrenze des Behälters.');
    if (entry.container && entry.quantity !== 1) issue('Behälter müssen einzeln geführt werden.');
    if (entry.parentContainerId) {
      const parent = index.get(entry.parentContainerId);
      if (!parent?.container) issue('Aktiver Behälter nicht verfügbar. Inhalte zuerst umräumen.');
      else if (parent.characterId !== entry.characterId) issue('Behälter und Inhalt müssen zum selben Charakter gehören.');
      else if (parent.visibility !== entry.visibility) issue('Behälter und Inhalt benötigen dieselbe Freigabe.');
      if (entry.bodySlot || entry.location === 'BODY') issue('Ein Gegenstand im Behälter kann keinen eigenen Körperplatz belegen.');
      const contents = children.get(entry.parentContainerId) ?? [];
      contents.push(entry); children.set(entry.parentContainerId, contents);
    }
    const seen = new Set<string>();
    let root: InventoryItem | undefined = entry;
    while (root) {
      if (seen.has(root.id)) { issue('Kreis in der Taschenzuordnung.'); break; }
      seen.add(root.id);
      if (seen.size > 12) { issue('Höchstens zwölf Ebenen von Gegenständen und Behältern sind erlaubt.'); break; }
      if (!root.parentContainerId) { locations.set(entry.id, root.location); break; }
      root = index.get(root.parentContainerId);
    }
  }
  const items: Record<string, ItemLogistics> = Object.create(null);
  const visiting = new Set<string>();
  function rollup(entry: InventoryItem, depth = 0): ItemLogistics {
    if (items[entry.id]) return items[entry.id];
    if (visiting.has(entry.id) || depth > 12) return { effectiveLocation: entry.location, own: zero(), contents: zero(), total: { knownGrams: 0, unknownEntries: 1 } };
    visiting.add(entry.id);
    const known = validMass(entry.unitWeightGrams) && Number.isSafeInteger(entry.quantity) && entry.quantity >= 1 && entry.quantity <= 100000;
    const own = { knownGrams: known ? entry.unitWeightGrams! * entry.quantity : 0, unknownEntries: known ? 0 : 1 };
    const contents = (children.get(entry.id) ?? []).reduce((sum, child) => plus(sum, rollup(child, depth + 1).total), zero());
    visiting.delete(entry.id);
    return items[entry.id] = { effectiveLocation: locations.get(entry.id) ?? entry.location, own, contents, total: plus(own, contents) };
  }
  let carried = zero(), stored = zero();
  for (const entry of active) {
    const info = rollup(entry);
    // Sum own mass rather than subtree totals to avoid counting nested mass twice.
    if (info.effectiveLocation === 'STORED') stored = plus(stored, info.own);
    else carried = plus(carried, info.own);
  }
  return { items, carried, stored, issues, complete: issues.length === 0 && carried.unknownEntries === 0 && stored.unknownEntries === 0 };
}

/** Validate the complete prospective inventory before the existing character CAS. */
export function logisticsIssue(entries: readonly InventoryItem[], candidate: InventoryItem): string | null {
  const next = [...entries.filter(i => i.id !== candidate.id), candidate];
  const state = inventoryLogistics(next);
  if (state.issues.length) return state.issues[0];
  for (const entry of next) {
    if (entry.lifecycleStatus !== 'ACTIVE' || !entry.container) continue;
    const mass = state.items[entry.id].contents;
    if (mass.unknownEntries) return 'Für die Gewichtsgrenze müssen alle Inhalte ein eindeutiges Stückgewicht besitzen.';
    if (mass.knownGrams > entry.container.maxContentWeightGrams) return 'Die Gewichtsgrenze eines Behälters wird überschritten.';
  }
  return null;
}

export function formatInventoryMass(mass: InventoryMass): string {
  const weight = (mass.knownGrams / 1000).toLocaleString('de-DE', { maximumFractionDigits: 3 }) + ' kg';
  return mass.unknownEntries ? `${weight} + ${mass.unknownEntries} ohne Stückgewicht` : weight;
}
