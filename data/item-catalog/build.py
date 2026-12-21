"""Erzeugt catalog/*.json, asset-manifest.json und merchants.json aus src/.

Aufruf: python build.py  (keine Abhängigkeiten außer der Python-Standardbibliothek)
Alle Preise, Kampf- und Kapazitätswerte bleiben ausdrücklich Entwurf (draft).
"""
import importlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))
from common import AVAIL, expand_slots  # noqa: E402

MODULES = [
    "cat_waffen_nahkampf", "cat_waffen_fern", "cat_schutz", "cat_werkzeug", "cat_medizin",
    "cat_elektronik", "cat_kleidung", "cat_schluessel", "cat_dokumente", "cat_verbrauch",
    "cat_sonstiges_behaelter", "cat_sonstiges_rest",
]

# Verbindliche Nutzerentscheidung 2026-11-18: plastische, freigestellte Einzelbilder im Stil der
# Referenz stadtrucksack.webp (Codex-Checkout public/inventory-art/). Keine Icon-Sammlung als Ersatz.
ART_STYLE_ID = "urban-noir-plastic-single-v1"
ART_BASE = (f"[Stil {ART_STYLE_ID}, verbindlich] Plastisches, realistisch modelliertes, freigestelltes Einzelbild "
            "genau dieses einen Gegenstands im Stil der Referenz stadtrucksack.webp: Volumen, Materialstruktur und "
            "weiche Eigenschatten deutlich, ruhiges Urban-Noir, neutraler weicher Seitenlichteinfall, Objekt klar "
            "erkennbar und formatfüllend. Kein Icon, kein flaches Piktogramm, keine Icon-Sammlung, kein Sprite-Sheet, "
            "keine Mehrfachobjekte. Keine Texte, Marken, Logos, Hände oder Blut-Splatter. Transparenter Hintergrund, "
            "512x512 PNG oder WebP.")
STABLE_IDS_FILE = "stable-item-ids.json"
PRIORITY_SUBCATEGORY = "Taschen & Behälter"


def update_stable_ids(items):
    """IDs werden nur angehängt, nie entfernt oder umbenannt. Fehlt eine eingefrorene ID, bricht der Build ab."""
    path = ROOT / STABLE_IDS_FILE
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"ids": []}
    known = {e["id"] for e in old["ids"]}
    current = {i["id"]: i for i in items}
    missing = sorted(known - current.keys())
    if missing:
        raise SystemExit(f"Eingefrorene IDs fehlen im Katalog (nicht umbenennen/löschen!): {missing}")
    entries = list(old["ids"])
    for it in items:
        if it["id"] not in known:
            entries.append({"id": it["id"], "assetId": it["assetId"], "name": it["name"],
                            "category": it["category"], "subcategory": it["subcategory"]})
    # Namen/Untergruppen dürfen sich redaktionell ändern; die ID bleibt.
    for e in entries:
        it = current[e["id"]]
        e.update(name=it["name"], category=it["category"], subcategory=it["subcategory"])
    priority = [e["id"] for e in entries if e["subcategory"] == PRIORITY_SUBCATEGORY]
    data = {
        "policy": "Stabile Item-IDs. Einträge werden nur angehängt; eine ID wird nie umbenannt oder entfernt. assetId == id.",
        "artStyle": ART_STYLE_ID,
        "imagePriority": {"subcategory": PRIORITY_SUBCATEGORY, "ids": priority},
        "count": len(entries),
        "ids": entries,
    }
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return len(entries), len(priority)


def build_item(mod, row):
    slug, name, sub, grams, stack, slot_cost, cents, avail, slots, desc, basis, tags, subject, *rest = row
    extra = rest[0] if rest else {}
    subdef = mod.SUBS[sub]
    item_id = f"item.{slug}"
    if "w" in extra:
        attr, abil, kind, base, dice, note = extra["w"]
        combat = {"applicability": "draft", "attack": {"attribute": attr, "ability": abil},
                  "damage": {"kind": kind, "base": base, "dice": dice}, "note": note}
    elif "r" in extra:
        value, pen, note = extra["r"]
        combat = {"applicability": "draft", "armor": {"value": value, "dexterityPenalty": pen}, "note": note}
    else:
        combat = {"applicability": "not-applicable",
                  "reason": extra.get("reason") or subdef.get("reason") or mod.REASON}
    actions = extra.get("a", subdef["actions"])
    container = None
    if "k" in extra:
        cap, note = extra["k"]
        container = {"maxContentWeightGrams": cap, "capacityStatus": "draft", "note": note}
    tag_list = [t.strip() for t in tags.split(",") if t.strip()]
    item = {
        "id": item_id, "name": name, "category": mod.CATEGORY, "subcategory": sub, "description": desc,
        "unitWeightGrams": grams, "stackLimit": stack, "slotCost": slot_cost,
        "price": {"currency": "EUR", "minorUnits": cents, "status": "draft", "basis": basis},
        "availability": AVAIL[avail], "assetId": item_id, "equipmentSlots": expand_slots(slots),
        "combat": combat, "actions": actions, "container": container, "tags": tag_list,
    }
    asset = {"assetId": item_id, "itemId": item_id, "subject": subject,
             "artDirection": f"{ART_BASE} {subdef['art']}", "status": "planned",
             "source": None, "license": None, "path": None}
    return item, asset


def main():
    (ROOT / "catalog").mkdir(exist_ok=True)
    all_items, manifest = [], []
    for name in MODULES:
        mod = importlib.import_module(name)
        items = []
        for row in mod.ITEMS:
            item, asset = build_item(mod, row)
            items.append(item)
            manifest.append(asset)
        out = ROOT / "catalog" / f"{mod.FILE}.json"
        out.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        all_items.extend(items)
    (ROOT / "asset-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    enrichment, acquisition = importlib.import_module("enrichment").build(all_items)
    (ROOT / "catalog-enrichment.json").write_text(json.dumps(enrichment, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    rules = importlib.import_module("weapon_rules").build(all_items, enrichment)
    (ROOT / "weapon-rules.json").write_text(json.dumps(rules, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    merchants_mod = importlib.import_module("merchants")
    merchants = merchants_mod.build(all_items, acquisition)
    (ROOT / "merchants.json").write_text(json.dumps(merchants, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    stable, prio = update_stable_ids(all_items)
    queue = [{"assetId": a["assetId"], "itemId": a["itemId"], "name": next(i["name"] for i in all_items if i["id"] == a["itemId"]),
              "subject": a["subject"], "artStyle": ART_STYLE_ID, "status": a["status"]}
             for a in manifest
             if next(i for i in all_items if i["id"] == a["itemId"])["subcategory"] == PRIORITY_SUBCATEGORY]
    (ROOT / "image-queue-taschen.json").write_text(json.dumps(queue, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(all_items)} Items, {len(manifest)} Motive, {len(merchants)} Händler, {stable} stabile IDs ({prio} Taschen-Priorität) geschrieben.")


if __name__ == "__main__":
    main()
