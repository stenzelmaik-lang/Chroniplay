"use client";
import type { InventoryProjection } from "@/domain/inventory";
import { inventoryLogistics, formatInventoryMass, logisticsIssue } from "@/domain/inventory-logistics";
import type { ItemDraft } from "./shared";
import styles from "./inventory.module.css";

export function ItemLogisticsFields({ draft, projection, busy, physicalLocked=false, onDraft }: { draft: ItemDraft; projection: InventoryProjection; busy: boolean; physicalLocked?:boolean; onDraft: (draft: ItemDraft) => void }) {
  const set = (partial: Partial<ItemDraft>) => onDraft({ ...draft, ...partial });
  const current = projection.items.find(i => i.id === draft.id);
  const state = inventoryLogistics(projection.items);
  const bags = projection.items.filter(i => i.container && i.lifecycleStatus === "ACTIVE" && i.id !== draft.id && i.visibility === draft.visibility && i.canEdit);
  return <fieldset className={styles.profileFields}>
    <legend>Gewicht und Tasche</legend>
    <div className={styles.fieldRow}>
      <label className={styles.field}><span>Stückgewicht in Gramm</span><input aria-label="Stückgewicht in Gramm" type="number" min={0} max={100000000} step={1} required={!draft.id || current?.unitWeightGrams !== undefined || !!draft.container || !!draft.parentContainerId} disabled={busy||physicalLocked} value={draft.unitWeightGrams ?? ""} onChange={e => set({ unitWeightGrams: e.target.value === "" ? undefined : Number(e.target.value) })}/><small>Pro Stück; die Menge wird automatisch eingerechnet.</small></label>
      <div className={styles.formHint}><strong>{draft.unitWeightGrams === undefined ? "Stückgewicht offen" : formatInventoryMass({ knownGrams: draft.unitWeightGrams * draft.quantity, unknownEntries: 0 })}</strong><small>{draft.container ? "Eigengewicht der Tasche ohne Inhalt." : "Gesamtgewicht dieses Eintrags."}</small></div>
    </div>
    {draft.weightKg !== undefined && <p className={styles.formHint}>Bisherige Gewichtsnotiz: {draft.weightKg} kg. Sie bleibt erhalten. Prüfe die Stückbasis, bevor du das neue Stückgewicht einträgst.</p>}
    <label className={styles.containerCheckbox}><input type="checkbox" disabled={busy||physicalLocked} checked={!!draft.container} onChange={e => set({ container: e.target.checked ? { maxContentWeightGrams: 5000 } : undefined, quantity: e.target.checked ? 1 : draft.quantity })}/>Dieser Gegenstand ist eine Tasche oder ein Behälter</label>
    {draft.container && <label className={styles.field}><span>Zulässiges Inhaltsgewicht in Gramm</span><input aria-label="Zulässiges Inhaltsgewicht in Gramm" type="number" required min={1} max={100000000} step={1} disabled={busy||physicalLocked} value={draft.container.maxContentWeightGrams} onChange={e => set({ container: { maxContentWeightGrams: Number(e.target.value) } })}/><small>Nur Inhalt, einschließlich eingepackter Taschen. Der Wert beschreibt diesen Behälter und gibt keine zusätzlichen Trageplätze.</small></label>}
    <label className={styles.field}><span>In eine Tasche packen</span><select aria-label="Zugeordnete Tasche" disabled={busy} value={draft.parentContainerId || ""} onChange={e => set({ parentContainerId: e.target.value || undefined, location: "BACKPACK", status: "Mitgeführt", bodySlot: undefined })}><option value="">Lose aufbewahren / am Körper</option>{bags.map(bag => {
      const reason = logisticsIssue(projection.items, { ...draft, id: draft.id || "item.new", parentContainerId: bag.id, location: "BACKPACK", bodySlot: undefined, lifecycleStatus: "ACTIVE", revision: 0, createdAt: "", updatedAt: "", canEdit: true });
      return <option key={bag.id} value={bag.id} disabled={!!reason && bag.id !== draft.parentContainerId}>{bag.name}{reason ? ` · ${reason}` : ""}</option>;
    })}</select><small>Tasche und Inhalt haben dieselbe Freigabe. Der Inhalt folgt beim Mitnehmen oder Einlagern seiner Tasche.</small></label>
    {current?.container && state.items[current.id] && <p className={styles.formHint}>Aktueller Inhalt: {formatInventoryMass(state.items[current.id].contents)}. Vor dem Archivieren oder Entfernen der Behälterfunktion vollständig ausräumen.</p>}
  </fieldset>;
}
