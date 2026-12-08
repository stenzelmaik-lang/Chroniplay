import { carryGear, carryProfiles, storageTiers, type BodySlot, type CarryProfile, type CarryState, type InventoryCategory, type InventoryItem, type ItemLocation } from "./inventory.ts";
import { inventoryLogistics, logisticsIssue } from "./inventory-logistics.ts";

export const bodySlotLabels: Record<BodySlot, string> = {
  HAND_LEFT: "Linke Hand", HAND_RIGHT: "Rechte Hand", BELT_HOLSTER: "Gürtel / Holster",
  JACKET_INNER_LEFT: "Jacke innen links", JACKET_INNER_RIGHT: "Jacke innen rechts",
  JACKET_OUTER_LEFT: "Jacke außen links", JACKET_OUTER_RIGHT: "Jacke außen rechts",
  TROUSER_POCKET_LEFT: "Hosentasche links", TROUSER_POCKET_RIGHT: "Hosentasche rechts",
  BACK_EXTERNAL: "Rücken außen", HEAD: "Kopf", EYES: "Augen", TORSO: "Oberkörper",
  OUTERWEAR: "Jacke / Mantel", GLOVES: "Handschuhe", LEGS: "Beine", FEET: "Füße",
  ACCESSORY: "Accessoire", COAT_INNER: "Mantel innen",
};
export const wearableSlots: BodySlot[] = ["HEAD", "EYES", "TORSO", "OUTERWEAR", "GLOVES", "LEGS", "FEET", "ACCESSORY"];
export const locationLabels: Record<ItemLocation, string> = { BODY: "Am Körper", BACKPACK: "Im Rucksack", STORED: "Im Lager" };
export const attentionLabels = { UNAUFFAELLIG: "Unauffällig", LEICHT_AUFFAELLIG: "Leicht auffällig", MITTEL_AUFFAELLIG: "Merklich auffällig", SEHR_AUFFAELLIG: "Sehr auffällig" };
export const visibilityLabels = { private: "Nur ich", sl: "Ich & Spielleitung", group: "Spielgruppe" };
export const concealmentLabels = { T: "T · Tasche", J: "J · Jacke", M: "M · Mantel", N: "N · Nicht am Körper verbergbar" };

export function slotCategoryIssue(category: InventoryCategory, slot?: BodySlot): string | null {
  if (!slot || !wearableSlots.includes(slot) || slot === "ACCESSORY") return null;
  if (["Kleidung", "Schutz / Rüstung"].includes(category)) return null;
  if (slot === "EYES" && ["Werkzeug", "Elektronik", "Sonstiges"].includes(category)) return null;
  return `${bodySlotLabels[slot]} ist ein Kleidungs- oder Schutzplatz. Benutze für diesen Gegenstand eine Hand, Tasche oder Halterung.`;
}
export function statusForLocation(location: ItemLocation) {
  return location === "BODY" ? "Ausgerüstet" as const : location === "STORED" ? "Gelagert" as const : "Mitgeführt" as const;
}
export function concealmentWarning(item: InventoryItem): boolean {
  if (item.lifecycleStatus !== "ACTIVE" || item.location !== "BODY" || !item.weaponProfile?.concealmentClass) return false;
  const slot = item.bodySlot || "", cls = item.weaponProfile.concealmentClass;
  if (cls === "N" || slot === "BACK_EXTERNAL") return true;
  if (cls === "T") return !slot.startsWith("TROUSER_POCKET_") && !slot.startsWith("JACKET_") && slot !== "COAT_INNER";
  if (cls === "J") return !slot.startsWith("JACKET_") && slot !== "COAT_INNER";
  return slot !== "COAT_INNER";
}
export function openlyCarried(item: InventoryItem): boolean {
  return item.lifecycleStatus === "ACTIVE" && item.location === "BODY" &&
    (item.bodySlot === "BACK_EXTERNAL" || item.bodySlot === "HAND_LEFT" || item.bodySlot === "HAND_RIGHT" || item.weaponProfile?.concealmentClass === "N" || concealmentWarning(item));
}
const PROFILE_ORDER: CarryProfile[] = ["BODY_ONLY", "BACKPACK_SMALL", "BACKPACK_MEDIUM", "BACKPACK_LARGE"];
/** Größtes Trageprofil, das eine mitgeführte (nicht gelagerte, nicht verpackte) Katalogtasche freischaltet. */
export function unlockedProfile(items: InventoryItem[]): CarryProfile {
  const worn = wornGear(items);
  return worn ? carryGear[worn.catalogItemId!] : "BODY_ONLY";
}
/** Die getragene Tasche: die größte mitgeführte Katalogtasche. Sie belegt keinen eigenen Platz, sie IST das Gepäck. */
export function wornGear(items: InventoryItem[]): InventoryItem | undefined {
  let best: InventoryItem | undefined, rank = 0;
  for (const i of items) {
    if (i.lifecycleStatus !== "ACTIVE" || i.location === "STORED" || i.parentContainerId || !i.catalogItemId) continue;
    const gear = carryGear[i.catalogItemId];
    if (gear && PROFILE_ORDER.indexOf(gear) > rank) { best = i; rank = PROFILE_ORDER.indexOf(gear); }
  }
  return best;
}
/** Belegte Trageplätze: alles Mitgeführte außer der getragenen Tasche selbst. */
export function carriedSlots(items: InventoryItem[]) {
  const logistics = inventoryLogistics(items), worn = wornGear(items)?.id;
  return items.reduce((sum, i) => sum + (i.lifecycleStatus === "ACTIVE" && i.id !== worn && logistics.items[i.id]?.effectiveLocation !== "STORED" ? i.slotCost : 0), 0);
}
export const profileRank = (p: CarryProfile) => PROFILE_ORDER.indexOf(p);
export function storageSlots(tier: number) { return storageTiers[Math.max(0, Math.min(storageTiers.length - 1, Math.trunc(tier) || 0))].slots; }
export function deriveCarry(profile: CarryProfile, revision: number, items: InventoryItem[], complete = true, storageTier = 0): CarryState {
  const logistics = inventoryLogistics(items);
  const active = items.filter(i => i.lifecycleStatus === "ACTIVE" && logistics.items[i.id].effectiveLocation !== "STORED");
  const stored = items.filter(i => i.lifecycleStatus === "ACTIVE" && !i.parentContainerId && i.location === "STORED");
  const warningItems = active.filter(concealmentWarning).map(i => i.id);
  const openVisibleItems = active.filter(openlyCarried).map(i => i.id);
  const unlocked = unlockedProfile(items), effective = profileRank(profile) <= profileRank(unlocked) ? profile : unlocked;
  return { profile: effective, chosen: profile, unlocked, storageTier: Math.max(0, Math.min(storageTiers.length - 1, Math.trunc(storageTier) || 0)), storageCapacity: storageSlots(storageTier), storageUsed: stored.reduce((sum, i) => sum + i.slotCost, 0),
    revision, capacity: carryProfiles[effective].capacity, used: carriedSlots(items),
    attention: warningItems.length ? "SEHR_AUFFAELLIG" : carryProfiles[effective].attention, openVisibleItems, warningItems, complete: complete && logistics.issues.length === 0 };
}
export function placementIssue(carry: Pick<CarryState, "capacity" | "used"> & Partial<Pick<CarryState, "storageCapacity" | "chosen">>, items: InventoryItem[], candidate: InventoryItem): string | null {
  const issue = logisticsIssue(items, candidate);
  if (issue) return issue;
  const next = [...items.filter(i => i.id !== candidate.id), candidate];
  const used = carriedSlots(next);
  if (candidate.lifecycleStatus === "ACTIVE" && candidate.location === "BODY") {
    const categoryError = slotCategoryIssue(candidate.category, candidate.bodySlot);
    if (categoryError) return categoryError;
    const occupied = items.find(i => i.id !== candidate.id && i.lifecycleStatus === "ACTIVE" && i.location === "BODY" && i.bodySlot === candidate.bodySlot);
    if (occupied) return `${bodySlotLabels[candidate.bodySlot!]} ist bereits durch ${occupied.name} belegt.`;
  }
  // Wer (z. B. nach dem Ablegen einer Tasche) über dem Limit liegt, darf weiter abbauen, aber nichts dazunehmen.
  const usedBefore = carriedSlots(items);
  // Mit "chosen" zählt die Tasche, die dieser Schritt mitnimmt oder ablegt, gleich mit.
  const capacity = carry.chosen ? carryProfiles[profileRank(carry.chosen) <= profileRank(unlockedProfile(next)) ? carry.chosen : unlockedProfile(next)].capacity : carry.capacity;
  if (used > capacity && (used > usedBefore || capacity < carry.capacity)) return `Trageprofil überschritten: ${used - capacity} Slots müssen zuerst gelagert werden.`;
  // Das Lagerlimit gilt, wenn man Mitgeführtes einlagert. Neues (Kauf, Beute, Handel, Spielleitung) und Wiederhergestelltes landet immer im Lager.
  const previous = items.find(i => i.id === candidate.id);
  if (carry.storageCapacity !== undefined && previous?.lifecycleStatus === "ACTIVE" && previous.location !== "STORED") {
    const storedSlots = (list: InventoryItem[]) => list.reduce((sum, i) => sum + (i.lifecycleStatus === "ACTIVE" && !i.parentContainerId && i.location === "STORED" ? i.slotCost : 0), 0);
    const nextStored = storedSlots(next);
    if (nextStored > carry.storageCapacity && nextStored > storedSlots(items)) return `Das Lager ist voll (${carry.storageCapacity} Plätze). Räume etwas aus oder baue das Lager aus.`;
  }
  return null;
}
