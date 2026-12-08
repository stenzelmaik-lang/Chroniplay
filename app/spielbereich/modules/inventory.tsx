"use client";
import { useMemo, useRef, useState } from "react";
import { Backpack, BookOpen, Box, Briefcase, ChevronRight, CircleCheck, Eye, Lock, Plus, Scale, Search, Shield, Shirt, TriangleAlert, Warehouse, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { carryProfiles, storageTiers, type BodySlot, type CarryProfile, type InventoryItem, type ItemLocation } from "@/domain/inventory";
import { inventoryLogistics, formatInventoryMass } from "@/domain/inventory-logistics";
import {LegacyRepair} from './inventory/legacy-repair';
import {TradeHub} from "./inventory/trade-hub";
import { CatalogBrowser } from "./inventory/catalog-browser";
import { BagWorkbench } from "./inventory/bag-workbench";
import { profileRank, slotCategoryIssue, statusForLocation } from "@/domain/inventory-rules";
import { api } from "./api-client";
import { describeDataError } from "./player-data-cache";
import { BodyLoadout } from "./inventory/body-loadout";
import { ItemTile } from "./inventory/item-tile";
import { ItemEditor } from "./inventory/item-editor";
import {ItemSale} from './inventory/item-sale';
import { ItemInspector } from "./inventory/item-inspector";
import { useInventory } from "./inventory/use-inventory";
import { attentionLabels, bodySlotLabels, freshItem, itemDraft, placementText, type ItemDraft } from "./inventory/shared";
import styles from "./inventory/inventory.module.css";
import { useGameInput, useHotkeys, useSpatialNav } from "./game-ui/use-game-controls";
import { KeyHints } from "./game-ui/key-hints";

type InventoryTab = "pack" | "bags" | "storage";
const TABS: InventoryTab[] = ["pack", "bags", "storage"];
function focusZone(id: string) {
  const zone = document.getElementById(id);
  if (!zone) return;
  zone.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  zone.querySelector<HTMLElement>("[data-nav]:not([disabled]),button:not([disabled])")?.focus({ preventScroll: true });
}

export function InventoryPanel({ dataScope, activeCharacterId, onActiveCharacterChange, embedded=false, inspection=false, tableSessionId }: { embedded?:boolean;inspection?:boolean; tableSessionId?:string; dataScope: string; activeCharacterId: string | null; onActiveCharacterChange: (id: string | null) => void }) {
  const { data: p, error: loadError, loading, load, refresh } = useInventory(dataScope, activeCharacterId, onActiveCharacterChange,inspection);
  const [selectedId, setSelectedId] = useState<string | undefined>(), [draft, setDraft] = useState<ItemDraft | null>(null), [slotTarget, setSlotTarget] = useState<BodySlot | null>(null);
  const [catalogOpen,setCatalogOpen]=useState(false);
  const [tradeOpen,setTradeOpen]=useState(false),[tradeItemId,setTradeItemId]=useState<string|undefined>();
  const [search, setSearch] = useState(""), [category, setCategory] = useState("Alle"), [showArchived, setShowArchived] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null), inputMode = useGameInput();
  const [tab, setTabState] = useState<InventoryTab>("pack");
  const setTab = (next: InventoryTab) => { setTabState(next); requestAnimationFrame(() => focusZone("inventory-pack")); };
  const [saving, setSaving] = useState(false), [uploading, setUploading] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const selected = p?.items.find(i => i.id === selectedId), active = p?.items.filter(i => i.lifecycleStatus === "ACTIVE") || [];
  const filtered = useMemo(() => p?.items.filter(i => (showArchived || i.lifecycleStatus === "ACTIVE") && (category === "Alle" || i.category === category) && [i.name, i.description, ...i.tags].join(" ").toLocaleLowerCase("de-DE").includes(search.toLocaleLowerCase("de-DE"))) || [], [p, search, category, showArchived]);
  const failed = (e: unknown) => { setError(describeDataError(e).detail); setMessage(""); };
  const ready = !!p?.selectedCharacter && !draft && !catalogOpen && !tradeOpen && !slotTarget;
  const cycleTab = (step: number) => setTab(TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]);
  useSpatialNav(rootRef, ready);
  useHotkeys({
    "1": () => setTab("pack"),
    "2": () => setTab("bags"),
    "3": () => setTab("storage"),
    q: () => cycleTab(-1),
    e: () => cycleTab(1),
    "/": () => document.querySelector<HTMLInputElement>('input[aria-label="Inventar durchsuchen"]')?.focus(),
    n: () => { if (!saving && p?.permissions.canCreate) openEditor(); },
    x: () => { if (selectedId) { const tile = document.querySelector<HTMLElement>(`[data-item-id="${selectedId}"]`); tile?.focus(); } },
    Escape: () => { if (selectedId) { const id = selectedId; setSelectedId(undefined); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-item-id="${id}"]`)?.focus()); } },
  }, ready);
  function openEditor(item?: InventoryItem, location: ItemLocation = "BACKPACK", slot?: BodySlot) {
    if (!p?.selectedCharacter || (!item && !p.permissions.canCreate) || (item && !item.canEdit)) return;
    setError(""); setDraft(item ? itemDraft(item) : freshItem(p.selectedCharacter.id, p.permissions.allowedVisibilities[0], location, slot));
  }
  async function persist(data: ItemDraft, action: "update" | "archive" | "restore" = "update") {
    if (!p || saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await api<{ id: string }>("/api/inventory", data.id ? "PATCH" : "POST", { ...data, ...Object.fromEntries(["weightKg","unitWeightGrams","catalogItemId","container","parentContainerId","imageFileId","weaponProfile","armorProfile","bodySlot"].map(key=>[key,data[key as keyof ItemDraft] ?? null])), action: data.id ? action : "create", expectedCarryRevision: p.carry.revision, weaponProfile: data.category === "Waffe" ? data.weaponProfile : undefined, armorProfile: data.category === "Schutz / Rüstung" ? data.armorProfile : undefined });
      setDraft(null); setSlotTarget(null); setSelectedId(action === "archive" ? undefined : result.id);
      await refresh(); setMessage(action === "archive" ? "Archiviert. Der Gegenstand bleibt erhalten." : "Gespeichert. Dein Inventar ist aktuell.");
    } catch (e) { failed(e); } finally { setSaving(false); }
  }
  async function move(id: string, location: ItemLocation, slot?: BodySlot) {
    const item = p?.items.find(i => i.id === id);
    if (!item?.canEdit || item.lifecycleStatus !== "ACTIVE") return;
    await persist({ ...itemDraft(item), location, parentContainerId: undefined, status: statusForLocation(location), bodySlot: location === "BODY" ? slot : undefined });
  }
  async function pack(id: string, parentContainerId: string) {
    const item = p?.items.find(i => i.id === id);
    if (item?.canEdit) await persist({ ...itemDraft(item), parentContainerId, location: "BACKPACK", status: "Mitgeführt", bodySlot: undefined });
  }
  function newBag() {
    if (!p?.selectedCharacter) return;
    setDraft({ ...freshItem(p.selectedCharacter.id, p.permissions.allowedVisibilities[0]), name: "", unitWeightGrams: undefined, container: { maxContentWeightGrams: 5000 } });
  }
  async function upload(file: File) {
    if (!draft || uploading || saving) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > 10 * 1024 * 1024) { setError("Bitte ein PNG-, JPG- oder WebP-Bild bis 10 MB auswählen."); return; }
    setUploading(true); setError("");
    try {
      const form = new FormData(); form.set("file", file); form.set("visibility", draft.visibility); form.set("characterId", draft.characterId);
      const result = await api<{ id: string }>("/api/inventory/media", "POST", form);
      setDraft(current => current ? { ...current, imageFileId: result.id } : current);
    } catch (e) { failed(e); } finally { setUploading(false); }
  }
  async function switchProfile(profile: CarryProfile) {
    if (!p?.selectedCharacter || saving || !p.permissions.canChangeProfile) return;
    setSaving(true); setError(""); setMessage("");
    try { await api("/api/inventory/profile", "PATCH", { characterId: p.selectedCharacter.id, profile, expectedRevision: p.carry.revision }); await refresh(); setMessage("Trageprofil gespeichert."); } catch (e) { failed(e); } finally { setSaving(false); }
  }
  const nextTier = p?.carry.storageTier !== undefined ? storageTiers[p.carry.storageTier + 1] : undefined;
  async function upgradeStorage() {
    if (!p?.selectedCharacter || saving || !nextTier) return;
    setSaving(true); setError(""); setMessage("");
    try { await api("/api/inventory/storage", "POST", { characterId: p.selectedCharacter.id, tier: (p.carry.storageTier ?? 0) + 1, expectedRevision: p.carry.revision }); await refresh(); setMessage(`Lager ausgebaut: ${nextTier.label} mit ${nextTier.slots} Plätzen.`); } catch (e) { failed(e); } finally { setSaving(false); }
  }
  // Spieltisch: show an own carried item to the whole round, or use it (the card says "setzt ein").
  async function showAtTable(item: InventoryItem, use: boolean) {
    if (!tableSessionId) return;
    setSaving(true); setError(""); setMessage("");
    try { await api("/api/live-stage/item", "POST", { sessionId: tableSessionId, itemId: item.id, use }); setMessage(use ? `„${item.name}“ eingesetzt. Die Runde sieht die Karte auf dem Tisch.` : `„${item.name}“ liegt jetzt für alle sichtbar auf dem Tisch.`); } catch (e) { failed(e); } finally { setSaving(false); }
  }
  const selector = p && <label className={styles.characterSelect}><span>Charakter</span><select aria-label="Inventar-Charakter" disabled={saving} value={p.selectedCharacter?.id || ""} onChange={e => { setSelectedId(undefined); setError(""); setMessage(""); onActiveCharacterChange(e.target.value || null); }}><option value="">Charakter auswählen …</option>{p.characters.map(c => <option key={c.id} value={c.id}>{c.name}{c.own ? "" : " · SL-Zugriff"}</option>)}</select></label>;
  if (loading && !p) return <section className={styles.emptyPage} role="status"><Backpack size={32}/><h2>Ausrüstung wird geladen …</h2></section>;
  if (loadError && !p) return <section className={styles.emptyPage} role="alert"><TriangleAlert size={32}/><h2>{describeDataError(loadError).title}</h2><p>{describeDataError(loadError).detail}</p><button className="button" onClick={() => void load(true)}>Erneut laden</button></section>;
  if (!p?.selectedCharacter) return <section className={styles.emptyPage}><Backpack size={36}/><p className={styles.eyebrow}>DEINE AUSRÜSTUNG</p><h2>{p?.characters.length ? "Wessen Inventar öffnest du?" : "Ein Charakter, ein Inventar."}</h2><p>{p?.characters.length ? "Wähle den Charakter für diesen Spielabend." : "Erstelle zuerst deinen Charakter. Gegenstände bleiben eindeutig mit ihm verbunden."}</p>{p?.characters.length ? selector : <a className="button primary" href="/spielbereich?bereich=charaktere">Zu den Charakteren</a>}</section>;
  const logistics = inventoryLogistics(p.items);
  const backpack = filtered.filter(i => i.lifecycleStatus === "ACTIVE" && !i.parentContainerId && i.location === "BACKPACK"), stored = filtered.filter(i => i.lifecycleStatus === "ACTIVE" && !i.parentContainerId && i.location === "STORED"), archived = filtered.filter(i => i.lifecycleStatus === "ARCHIVED");
  const own = p.selectedCharacter.own, canMutate = p.permissions.canEdit, visibleSlots = p.carry.used, capacity = p.carry.capacity;
  const tiles = (items: InventoryItem[], empty: string, freeSlots = 0, lockedSlots = 0, lockTitle = "Mehr Platz mit größerem Gepäck") => items.length || freeSlots ? <div className={styles.itemGrid}>{items.map(item => <ItemTile key={item.id} item={item} selected={item.id === selectedId} warning={p.carry.warningItems.includes(item.id)} onSelect={() => { setSelectedId(item.id); setError(""); }}/>)}{Array.from({ length: freeSlots }, (_, i) => <span key={"free-" + i} className={styles.freeSlot} aria-hidden="true"/>)}{Array.from({ length: lockedSlots }, (_, i) => <span key={"lock-" + i} className={`${styles.freeSlot} ${styles.lockedSlot}`} title={lockTitle} aria-hidden="true"/>)}{!items.length && <span className={styles.freeSlotNote}>{empty}</span>}</div> : <div className={styles.emptyZone}><Box size={23}/><span>{empty}</span></div>;
  const drop = (location: "BACKPACK" | "STORED") => ({ onDragOver: (e: React.DragEvent<HTMLElement>) => { if (e.dataTransfer.types.includes("application/x-chroniplay-item")) e.preventDefault(); }, onDrop: (e: React.DragEvent<HTMLElement>) => { e.preventDefault(); if (!saving) void move(e.dataTransfer.getData("application/x-chroniplay-item"), location); } });
  const packCount = active.filter(i => !i.parentContainerId && i.location === "BACKPACK").length, storedCount = active.filter(i => !i.parentContainerId && i.location === "STORED").length;
  const bagCount = active.filter(i => i.container).length;
  const filtering = !!search || category !== "Alle";
  const tabDrop = (location: "BACKPACK" | "STORED") => ({ onDragOver: (e: React.DragEvent<HTMLElement>) => { if (e.dataTransfer.types.includes("application/x-chroniplay-item")) { e.preventDefault(); e.currentTarget.setAttribute("data-drop", ""); } }, onDragLeave: (e: React.DragEvent<HTMLElement>) => e.currentTarget.removeAttribute("data-drop"), onDrop: (e: React.DragEvent<HTMLElement>) => { e.preventDefault(); e.currentTarget.removeAttribute("data-drop"); if (!saving) void move(e.dataTransfer.getData("application/x-chroniplay-item"), location); } });
  const tabList: { id: InventoryTab; label: string; count?: number; key: string; icon: typeof Backpack }[] = [{ id: "pack", label: "Rucksack", count: packCount, key: "1", icon: Backpack }, { id: "bags", label: "Taschen", count: bagCount, key: "2", icon: Briefcase }, { id: "storage", label: "Lager", count: storedCount, key: "3", icon: Warehouse }];
  return <div ref={rootRef} className={styles.root} data-game-ui data-stage-inventory={embedded||undefined} aria-busy={saving}>
    <header className={styles.hud} data-room-panel data-ornate>
      <div className={styles.hudIdentity}><p className={styles.eyebrow}>{own ? "AUSRÜSTUNG" : "SPIELLEITUNG · GETEILTE AUSRÜSTUNG"}</p><h1 data-room-hide>{p.selectedCharacter.name}</h1>{!embedded && p.characters.length > 1 && selector}</div>
      <div className={styles.hudMeters}>
        <div className={styles.meter}><span><Backpack size={15} aria-hidden="true"/>{p.carry.complete ? "Trageplätze" : "Sichtbare Plätze"}</span><strong>{visibleSlots}<small>/{capacity}</small></strong><div className={styles.capacityTrack} role="progressbar" aria-label={p.carry.complete ? "Belegte Tragekapazität" : "Sichtbare Trageplätze"} aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={Math.min(visibleSlots, capacity)} data-full={visibleSlots >= capacity || undefined}><span style={{ width: Math.min(100, visibleSlots / capacity * 100) + "%" }}/></div></div>
        <div className={styles.meter}><span><Scale size={15} aria-hidden="true"/>Gewicht</span><strong>{formatInventoryMass(logistics.carried)}</strong><small>Lager {formatInventoryMass(logistics.stored)}</small></div>
        <div className={`${styles.meter} ${p.carry.warningItems.length ? styles.attentionWarning : ""}`}><span><Eye size={15} aria-hidden="true"/>Auffälligkeit</span><strong>{attentionLabels[p.carry.attention]}</strong><small>{p.carry.openVisibleItems.length ? p.carry.openVisibleItems.length + " offen getragen" : "nichts offen getragen"}</small></div>
      </div>
    </header>
    {own&&<LegacyRepair key={p.scope+':'+p.selectedCharacter.id} scope={p.scope??dataScope} characterId={p.selectedCharacter.id} carryRevision={p.carry.revision} issues={p.legacyIssues??[]} onDone={async()=>{await refresh();setMessage('Altgegenstand bewusst korrigiert. Das Original bleibt im privaten Beleg erhalten.');}}/>}
    {p.legacyIssues && p.legacyIssues.length > 0 && <div className={styles.error} role="alert"><strong>Alte Inventareinträge müssen geprüft werden.</strong><span>{p.legacyIssues.map(i=>i.name).join(", ")}. Der angezeigte Bestand ist unvollständig; Speichern bleibt zum Bestandsschutz gesperrt.</span><a href="/api/export">Eigene Daten sichern und prüfen</a></div>}
    {!own && <div className={styles.scopeNotice}><Shield size={16}/><span>Du kannst sichtbare Details bearbeiten und Ausrüstung im Lager bereitstellen. Mitnehmen und Anlegen übernimmt der Eigentümer.</span></div>}
    {error && !draft && <div className={styles.error} role="alert"><TriangleAlert size={17}/><span>{error}</span><button type="button" className={styles.textButton} onClick={() => void load(true)}>Aktuellen Stand laden</button></div>}
    <div className={styles.feedback} role="status" aria-live="polite">{message && <><CircleCheck size={14}/>{message}</>}</div>
    <div className={styles.gameLayout}>
      <section id="inventory-body" data-room-panel className={styles.bodyPanel} aria-label="Charakter und Ausrüstung">
        <div className={styles.zoneHeader}><div><p className={styles.eyebrow}>AM KÖRPER</p><h2>Ausrüstung</h2></div><Shirt size={20}/></div>
        <BodyLoadout items={p.items} selectedId={selectedId} busy={saving} onSlot={(slot, item) => item ? setSelectedId(item.id) : setSlotTarget(slot)} onMove={(id, slot) => { if (!saving) void move(id, "BODY", slot); }}/>
        <div className={styles.profilePicker} role="group" aria-label="Trageprofil"><span>Gepäck</span>{Object.entries(carryProfiles).map(([key, value]) => { const exceeds = own && visibleSlots > value.capacity, locked = profileRank(key as CarryProfile) > profileRank(p.carry.unlocked ?? "BODY_ONLY"); return <button type="button" key={key} disabled={saving || !p.permissions.canChangeProfile || exceeds || locked} data-locked={locked || undefined} aria-pressed={p.carry.profile === key} title={locked ? "Dafür brauchst du eine passende Tasche oder einen Rucksack vom Händler, mitgeführt am Körper oder im Gepäck." : exceeds ? "Zuerst " + (visibleSlots - value.capacity) + " Plätze einlagern." : !p.permissions.canChangeProfile ? "Nur der Eigentümer ändert sein persönliches Trageprofil." : value.label} onClick={() => void switchProfile(key as CarryProfile)}>{locked && <Lock size={11} aria-hidden="true"/>}{value.label.replace(" Rucksack", "")}<small>{value.capacity}</small></button>; })}</div>
        {own && p.carry.unlocked === "BODY_ONLY" && <p className={styles.tabHint}>Ohne Tasche trägst du nur, was in Jacke und Hosentaschen passt: 4 Plätze. Rucksäcke und Taschen gibt es beim Händler.</p>}
        {visibleSlots > capacity && <p className={styles.tabHint} role="status">Du trägst mehr, als dein Gepäck fasst. Lagere etwas ein, bevor du Neues mitnimmst.</p>}
      </section>
      <section id="inventory-pack" data-room-panel className={styles.containerPanel} aria-label="Behälter" {...drop(tab === "storage" ? "STORED" : "BACKPACK")}>
        <div className={styles.tabs} role="tablist" aria-label="Behälter">
          {tabList.map(t => { const Icon = t.icon; return <button type="button" role="tab" key={t.id} id={"inventory-tab-" + t.id} aria-selected={tab === t.id} aria-controls="inventory-tabpanel" aria-keyshortcuts={t.key} onClick={() => setTab(t.id)} {...(t.id === "bags" ? {} : tabDrop(t.id === "pack" ? "BACKPACK" : "STORED"))}><Icon size={16} aria-hidden="true"/>{t.label}{t.count !== undefined && <small>{t.count}</small>}<kbd>{t.key}</kbd></button>; })}
        </div>
        <div id="inventory-tabpanel" role="tabpanel" aria-labelledby={"inventory-tab-" + tab} className={styles.tabPanel} data-tab={tab}>
          {tab !== "bags" && <div className={styles.tools}><label className={styles.search}><Search size={16}/><input aria-label="Inventar durchsuchen" placeholder="Suchen …" value={search} onChange={e => setSearch(e.target.value)}/>{search && <button aria-label="Suche zurücksetzen" onClick={() => setSearch("")}><X size={14}/></button>}</label><select aria-label="Gegenstandskategorie filtern" value={category} onChange={e => setCategory(e.target.value)}><option>Alle</option>{["Waffe", "Schutz / Rüstung", "Kleidung", "Elektronik", "Werkzeug", "Medizin", "Schlüssel", "Dokument", "Verbrauchsgegenstand", "Sonstiges"].map(c => <option key={c}>{c}</option>)}</select></div>}
          {tab === "pack" && <>{tiles(backpack, filtering ? "Keine passenden Gegenstände im Rucksack." : "Noch nichts eingepackt. Zieh etwas aus dem Lager hierher.", filtering ? 0 : Math.min(30, Math.max(0, capacity - visibleSlots)), filtering ? 0 : Math.max(0, (Math.ceil(Math.max(backpack.length + Math.max(0, capacity - visibleSlots), 12) / 4) * 4) - backpack.length - Math.max(0, capacity - visibleSlots)))}{filtering && <p className={styles.tabHint}>{filtered.filter(i => i.lifecycleStatus === "ACTIVE").length} Treffer im ganzen Inventar · {filtered.filter(i => i.location === "STORED").length} im Lager</p>}</>}
          {tab === "bags" && <div id="inventory-bags-wrap" className={styles.bagsTab}><BagWorkbench items={p.items} busy={saving} complete={p.carry.complete} onSelect={setSelectedId} onPack={(id, bagId) => void pack(id, bagId)} onUnpack={id => void move(id, "BACKPACK")} onCreate={p.permissions.canCreate ? newBag : undefined}/></div>}
          {tab === "storage" && <div id="inventory-storage">
            <div className={styles.storageBar}><span><Warehouse size={15} aria-hidden="true"/>{storageTiers[p.carry.storageTier ?? 0]?.label ?? "Lager"}</span><strong>{p.carry.storageUsed ?? 0}<small>/{p.carry.storageCapacity ?? 4} Plätze</small></strong>
              {own && nextTier && <button type="button" className="button" disabled={saving} onClick={() => void upgradeStorage()}>Ausbauen: {nextTier.label} · {nextTier.slots} Plätze · {(nextTier.priceMinor / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })}</button>}
              {p.permissions.canCreate && <><button type="button" className="button" disabled={saving} onClick={() => setCatalogOpen(true)}><BookOpen size={15} aria-hidden="true"/>Aus dem Katalog geben</button><button type="button" className="button" disabled={saving} onClick={() => openEditor(undefined, "STORED")}><Plus size={15} aria-hidden="true"/>Eigenen Gegenstand geben</button></>}</div>
            {(p.carry.storageUsed ?? 0) > (p.carry.storageCapacity ?? 4) && <p className={styles.tabHint} role="status">Das Lager ist überfüllt. Was schon drin ist, bleibt. Neues kannst du erst wieder einlagern, wenn Platz frei ist.</p>}
            {tiles(stored, filtering ? "Kein passender Gegenstand im Lager." : "Das Lager ist leer.", filtering ? 0 : Math.max(0, (p.carry.storageCapacity ?? 4) - (p.carry.storageUsed ?? 0)), filtering ? 0 : Math.max(0, 12 - Math.max(p.carry.storageCapacity ?? 4, p.carry.storageUsed ?? 0)), "Mehr Platz mit einem Lagerausbau")}<div className={styles.archiveToggle}><label><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)}/>Archiv zeigen</label><span>Archivieren bewahrt Eigentum und Daten.</span></div>{showArchived && <div className={styles.archiveList}><h3>Archiv</h3>{tiles(archived, "Kein archivierter Gegenstand.")}</div>}</div>}
        </div>
        <p className={styles.dragHint}>Gegenstände per Ziehen zwischen Körper, Rucksack und Lager bewegen – oder auswählen und rechts handeln.</p>
      </section>
      <aside className={styles.detailColumn} aria-label="Gegenstand">
        {selected ? <>
          <ItemInspector key={selected.id} item={selected} projection={p} busy={saving} dataScope={dataScope} onShowAtTable={own&&tableSessionId?use=>void showAtTable(selected,use):undefined} onTrade={own?()=>{setTradeItemId(selected.id);setTradeOpen(true);}:undefined} onConsumed={async message=>{await refresh();setMessage(message);}} onClose={() => setSelectedId(undefined)} onEdit={() => openEditor(selected)} onMove={(where, slot) => void move(selected.id, where, slot)} onArchive={() => void persist(itemDraft(selected), "archive")} onRestore={() => void persist({ ...itemDraft(selected), location: "STORED", status: "Gelagert", parentContainerId: undefined, bodySlot: undefined }, "restore")}/>
          {own&&<ItemSale key={selected.id} item={selected} scope={p.scope??dataScope} carryRevision={p.carry.revision} onDone={async message=>{await refresh();setMessage(message);}}/>}
        </> : <div className={styles.detailEmpty} data-room-panel>
          <div className={styles.detailScene} style={{ backgroundImage: "url(/graphics/game-ui/szene-ausruestung.webp)" }} aria-hidden="true"/>
          <p className={styles.eyebrow}>KEIN GEGENSTAND GEWÄHLT</p>
          <h2>Was nimmst du heute Nacht mit?</h2>
          <p>Wähle einen Slot, um den Gegenstand anzusehen, anzulegen, einzupacken, zu verkaufen oder zu tauschen.</p>
          <dl className={styles.detailStats}><div><dt>Am Körper</dt><dd>{active.filter(i => i.location === "BODY").length}</dd></div><div><dt>Rucksack</dt><dd>{packCount}</dd></div><div><dt>Lager</dt><dd>{storedCount}</dd></div></dl>
        </div>}
      </aside>
    </div>

    {!embedded && <KeyHints mode={inputMode} hints={[{ keys: ["↑", "↓", "←", "→"], pad: "DPAD", label: "Bewegen" }, { keys: ["Enter"], pad: "A", label: "Öffnen" }, { keys: ["Esc"], pad: "B", label: "Schließen" }, { keys: ["1–3"], label: "Behälter" }, { keys: ["Q", "E"], pad: "LB", label: "Behälter wechseln" }, { keys: ["/"], label: "Suchen" }, ...(p.permissions.canCreate ? [{ keys: ["N"], label: "Neu" }] : [])]}/>}
    {tradeOpen&&own&&<TradeHub characterId={p.selectedCharacter.id} itemId={tradeItemId} onRefresh={refresh} onClose={()=>setTradeOpen(false)}/>}
    {catalogOpen && <CatalogBrowser characterId={p.selectedCharacter.id} visibility={p.permissions.allowedVisibilities[0]} onClose={() => setCatalogOpen(false)} onChoose={next => { setCatalogOpen(false); setDraft(next); }}/>}
    {draft && <ItemEditor key={draft.id || "new"} draft={draft} projection={p} saving={saving} uploading={uploading} error={error} onDraft={setDraft} onSave={() => void persist(draft)} onUpload={file => void upload(file)} onClose={() => { setDraft(null); setError(""); }}/>}

    <Dialog open={!!slotTarget} onOpenChange={open => { if (!open && !saving) setSlotTarget(null); }}><DialogContent className={styles.slotDialog}><DialogHeader><p className={styles.eyebrow}>AUSRÜSTUNG ANLEGEN</p><DialogTitle>{slotTarget ? bodySlotLabels[slotTarget] : "Körperplatz"}</DialogTitle><DialogDescription>Wähle einen vorhandenen Gegenstand. Seine Trageplätze und die Belegung werden beim Speichern geprüft.</DialogDescription></DialogHeader>{error && <p role="alert" className={styles.error}>{error}</p>}<div className={styles.slotChoices}>{active.filter(i => i.canEdit && !slotCategoryIssue(i.category, slotTarget || undefined)).map(i => <button type="button" key={i.id} disabled={saving} onClick={() => slotTarget && void move(i.id, "BODY", slotTarget)}><strong>{i.name}</strong><small>{placementText(i)} · {i.slotCost} Plätze</small><ChevronRight size={16}/></button>)}</div>{p.permissions.canCreate && <button className="button primary" disabled={saving || !canMutate} onClick={() => { const slot = slotTarget; setSlotTarget(null); if (slot) openEditor(undefined, "BODY", slot); }}><Plus size={16}/>Neuen Gegenstand hier anlegen</button>}</DialogContent></Dialog>
  </div>;
}
