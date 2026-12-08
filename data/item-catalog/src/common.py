"""Gemeinsame Helfer für die Katalog-Quelldateien (redaktionelle Entwürfe, keine Live-Regeln)."""

def chk(id, label, attribute, ability, note):
    return {"id": id, "label": label, "kind": "check-draft", "attribute": attribute, "ability": ability, "note": note}

def nar(id, label, note):
    return {"id": id, "label": label, "kind": "narrative", "note": note}

# Kurzschreibweise für BodySlot-Gruppen aus reference/inventory.ts
SLOT_GROUPS = {
    "H": ["HAND_RIGHT", "HAND_LEFT"],
    "P": ["TROUSER_POCKET_LEFT", "TROUSER_POCKET_RIGHT"],
    "J": ["JACKET_INNER_LEFT", "JACKET_INNER_RIGHT"],
    "JO": ["JACKET_OUTER_LEFT", "JACKET_OUTER_RIGHT"],
    "C": ["COAT_INNER"],
    "B": ["BELT_HOLSTER"],
    "BK": ["BACK_EXTERNAL"],
}

def expand_slots(spec):
    if not spec:
        return []
    out = []
    for part in spec.split(","):
        part = part.strip()
        for s in SLOT_GROUPS.get(part, [part]):
            if s not in out:
                out.append(s)
    return out

AVAIL = {"c": "common", "s": "specialist", "r": "restricted", "u": "unique"}

def melee(ability, kind, base, dice, note):
    return {"w": ("Geschick", ability, kind, base, dice, note)}

def armor(value, penalty, note):
    return {"r": (value, penalty, note)}
