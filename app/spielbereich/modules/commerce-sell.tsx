"use client";
/* eslint-disable @next/next/no-img-element -- Small local decorative art, no remote images. */
import { useCallback, useEffect, useState } from "react";
import { PackageOpen } from "lucide-react";
import type { InventoryItem, InventoryProjection } from "@/domain/inventory";
import { api } from "./api-client";
import { ItemImage } from "./inventory/item-tile";
import { ItemSale } from "./inventory/item-sale";
import ui from "./commerce.module.css";

/** Sell tab of the shop screen: the character's own sellable items as slots, the sale itself runs through the audited ItemSale flow. */
export function MerchantSell({ characterId, scope, merchantName, onSold }: { characterId: string; scope: string; merchantName: string; onSold: (message: string) => void }) {
  const [data, setData] = useState<InventoryProjection | null>(null), [error, setError] = useState(""), [selectedId, setSelectedId] = useState("");
  const fetchItems = useCallback(() => api<InventoryProjection>("/api/inventory?characterId=" + encodeURIComponent(characterId)), [characterId]);
  const load = useCallback(async () => { try { setData(await fetchItems()); setError(""); } catch (e) { setError((e as Error).message); } }, [fetchItems]);
  useEffect(() => {
    let active = true;
    fetchItems().then(next => { if (active) { setData(next); setError(""); } }, e => { if (active) setError((e as Error).message); });
    return () => { active = false; };
  }, [fetchItems]);
  const items = (data?.items ?? []).filter((i: InventoryItem) => i.lifecycleStatus === "ACTIVE" && i.canEdit && !i.parentContainerId && i.location !== "BODY");
  const selected = items.find(i => i.id === selectedId);
  return <div className={ui.shopBody}>
    <section className={ui.wares} data-room-panel aria-label="Deine Ware">
      <p className={ui.eyebrow}>DEINE TASCHEN</p>
      {error && <p role="alert" className={ui.notice}>{error}</p>}
      {!data && !error && <p className={ui.muted} role="status">Inventar wird geladen …</p>}
      {data && !items.length && <div className={ui.waresEmpty}><img className={ui.emptyArt} src="/graphics/game-ui/leer-theke.webp" alt="" width={512} height={512} loading="lazy"/><p>Nichts zum Verkaufen. Angelegte Ausrüstung zuerst ablegen.</p></div>}
      <div className={ui.waresGrid}>{items.map(i => <button type="button" data-nav key={i.id} data-category={i.category} className={ui.ware} aria-pressed={selectedId === i.id} onClick={() => setSelectedId(i.id)}>
        <ItemImage item={i}/><span className={ui.wareStock}>×{i.quantity}</span><span className={ui.wareName}>{i.name}</span><span className={ui.wareMeta}>{i.location === "STORED" ? "Lager" : "Rucksack"}</span>
      </button>)}</div>
    </section>
    <aside className={ui.tooltip} data-room-panel aria-live="polite">
      {!selected ? <div className={ui.offerEmpty}><PackageOpen size={26} aria-hidden="true"/><p>Wähle etwas aus deinen Taschen. {merchantName} sagt dir, was es ihm wert ist.</p></div> : <>
        <div className={ui.tooltipImage}><ItemImage item={selected}/></div>
        <p className={ui.eyebrow}>{selected.category}</p><h3>{selected.name}</h3>
        <ItemSale key={selected.id} item={selected} scope={scope} merchantName={merchantName} carryRevision={data!.carry.revision} onDone={async message => { setSelectedId(""); await load(); onSold(message); }}/>
      </>}
    </aside>
  </div>;
}
