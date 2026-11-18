"use client";
import { useState } from "react";
import { Backpack, ChevronRight, Plus } from "lucide-react";
import type { InventoryItem } from "@/domain/inventory";
import { inventoryLogistics, formatInventoryMass, logisticsIssue } from "@/domain/inventory-logistics";
import { ItemImage, ItemTile } from "./item-tile";
import styles from "./inventory.module.css";

export function BagWorkbench({ items, busy, complete, onSelect, onPack, onUnpack, onCreate }: { items: InventoryItem[]; busy: boolean; complete: boolean; onSelect: (id: string) => void; onPack: (id: string, bagId: string) => void; onUnpack: (id: string) => void; onCreate?: () => void }) {
  const [openId, setOpenId] = useState<string>(), [packingId, setPackingId] = useState("");
  const active = items.filter(i => i.lifecycleStatus === "ACTIVE"), bags = active.filter(i => i.container);
  const bag = bags.find(i => i.id === openId) || bags.find(i => !i.parentContainerId) || bags[0];
  const state = inventoryLogistics(items), contents = active.filter(i => i.parentContainerId === bag?.id);
  const info = bag ? state.items[bag.id] : undefined;
  const candidates = bag ? active.filter(i => i.canEdit && i.id !== bag.id && i.parentContainerId !== bag.id && i.visibility === bag.visibility) : [];
  const packed = candidates.find(i => i.id === packingId);
  const packingIssue = packed && bag ? logisticsIssue(items, { ...packed, parentContainerId: bag.id, location: "BACKPACK", bodySlot: undefined, status: "Mitgeführt" }) : null;
  return <section className={styles.bagWorkbench} aria-label="Taschen und Behälter">
    <header className={styles.zoneHeader}><div><h2>Deine Taschen</h2><p>Öffnen, einpacken, mitnehmen. Der Inhalt bleibt bei seiner Tasche.</p></div>{onCreate && <button className="button" disabled={busy} onClick={onCreate}><Plus size={16}/>Tasche anlegen</button>}</header>
    {!bag ? <div className={styles.emptyZone}><Backpack size={28}/><span>Noch keine eigene Tasche angelegt. Du kannst vorhandene Gegenstände weiterhin lose mitführen.</span></div> : <>
      <div className={styles.bagShelf} aria-label="Tasche auswählen">{bags.map(b => <button type="button" className={styles.bagChoice} aria-pressed={b.id === bag.id} key={b.id} onClick={() => { setOpenId(b.id); setPackingId(""); }}><ItemImage key={`${b.id}:${b.revision}`} item={b}/><strong>{b.name}</strong><small>{b.parentContainerId ? "Eingepackte Tasche" : state.items[b.id]?.effectiveLocation === "STORED" ? "Im Lager" : "Mitgeführt"}</small></button>)}</div>
      <div className={styles.openBag}>
        <div className={styles.bagIdentity}><button className={styles.bagPortrait} aria-label={`${bag.name} bearbeiten`} onClick={() => onSelect(bag.id)}><ItemImage key={`${bag.id}:${bag.revision}`} item={bag}/></button><div><h3>{bag.name}</h3><p>{bag.description || "Deine Ausrüstung, zusammen an einem Ort."}</p><dl className={styles.bagMass}><div><dt>Eigengewicht</dt><dd>{info && formatInventoryMass(info.own)}</dd></div><div><dt>Inhalt{complete ? "" : " · freigegeben"}</dt><dd>{info && formatInventoryMass(info.contents)} / {formatInventoryMass({ knownGrams: bag.container!.maxContentWeightGrams, unknownEntries: 0 })}</dd></div><div><dt>Mit Inhalt{complete ? "" : " · Ausschnitt"}</dt><dd>{info && formatInventoryMass(info.total)}</dd></div></dl><button type="button" className={styles.textButton} disabled={busy} onClick={() => onSelect(bag.id)}>Tasche und Aufbewahrung öffnen <ChevronRight size={14}/></button></div></div>
        <div className={styles.bagContents}><h4>In {bag.name}</h4>{contents.length ? <div className={styles.pocketGrid}>{contents.map(item => <div className={styles.pocketItem} key={item.id}><ItemTile item={item} selected={false} warning={false} onSelect={() => item.container ? setOpenId(item.id) : onSelect(item.id)}/>{item.canEdit && <button type="button" className={styles.textButton} disabled={busy} onClick={() => onUnpack(item.id)}>Herausnehmen</button>}</div>)}</div> : <p className={styles.emptyZone}>Die Tasche ist leer. Wähle unten einen Gegenstand zum Einpacken.</p>}
        {bag.canEdit && <div className={styles.packControls}><label className={styles.field}><span>Gegenstand einpacken</span><select aria-label="Gegenstand zum Einpacken" value={packingId} disabled={busy} onChange={e => setPackingId(e.target.value)}><option value="">Gegenstand auswählen …</option>{candidates.map(i => <option key={i.id} value={i.id}>{i.name} ×{i.quantity}</option>)}</select></label><button className="button primary" disabled={busy || !packed || !!packingIssue} onClick={() => { if (packed) onPack(packed.id, bag.id); }}>Einpacken</button>{packingIssue && <p role="status" className={styles.packingIssue}>{packingIssue}</p>}</div>}</div>
      </div>
    </>}
  </section>;
}
