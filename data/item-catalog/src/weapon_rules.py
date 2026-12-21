"""weapon-rules.json: Spielwerte für das Ausspielen am Spieltisch (Angriff, Schaden, Munition, Zubehör).

Schaden, Reichweite, Schussfolge und Magazin folgen der V20-Tabelle (Grundregelwerk S. 280), soweit das Buch eine
passende Zeile hat ("v20"); abgeglichen mit einer Zweitquelle, am Buch selbst noch gegenzulesen. Alles andere ist eine ChroniPlay-Hausregel ("haus") und am Tisch als solche beschriftet:
Schuss-Bonus (accuracy), Mindest-Körperkraft, Zubehör und Spezialmunition kennt die V20-Tabelle nicht.
"""

S, B, A = "single", "burst", "auto"

# slug: (Grundlage, Schuss-/Führungsbonus in Würfeln, Mindest-Körperkraft, Hände, Nachladen in Runden, Feuerarten, eingebautes Zubehör)
GUNS = {
    "pistole-kompakt-9mm": ("v20", 0, 1, 1, 1, [S], []),
    "pistole-dienst-9mm": ("v20", 1, 1, 1, 1, [S], []),
    "pistole-gross-45": ("v20", 0, 2, 1, 1, [S], []),
    "pistole-taktisch-45": ("v20", 1, 2, 1, 1, [S], ["light"]),
    "pistole-reihenfeuer": ("haus", 0, 2, 1, 1, [S, B, A], []),
    "pistole-taschen-380": ("haus", -1, 1, 1, 1, [S], []),
    "pistole-wehrmacht-alt": ("v20", 0, 1, 1, 1, [S], []),
    "revolver-kurzlauf": ("v20", 0, 1, 1, 2, [S], []),
    "revolver-magnum": ("v20", 0, 3, 1, 2, [S], []),
    "mp-klein": ("v20", -1, 2, 1, 1, [S, B, A], []),
    "mp-gross": ("v20", 1, 2, 2, 1, [S, B, A], []),
    "mp-schallgedaempft": ("haus", 1, 2, 2, 1, [S, B, A], ["suppressor"]),
    "jagdgewehr-repetier": ("v20", 0, 2, 2, 1, [S], ["scope"]),
    "scharfschuetzengewehr": ("haus", 1, 2, 2, 1, [S], ["scope", "bipod"]),
    "scharfschuetzengewehr-schwer": ("haus", 0, 4, 2, 2, [S], ["scope", "bipod"]),
    "praezisionsgewehr-selbstlader": ("haus", 1, 2, 2, 1, [S], ["scope"]),
    "unterhebelrepetierer": ("haus", 0, 2, 2, 2, [S], []),
    "karabiner-halbautomat": ("v20", 1, 2, 2, 1, [S], []),
    "kleinkaliber-gewehr": ("haus", 1, 1, 2, 1, [S], []),
    "sturmgewehr-modern": ("v20", 1, 2, 2, 1, [S, B, A], []),
    "sturmgewehr-holzschaft": ("v20", 0, 2, 2, 1, [S, B, A], []),
    "sturmgewehr-kompakt": ("haus", 0, 2, 2, 1, [S, B, A], []),
    "maschinengewehr-leicht": ("haus", 0, 4, 2, 3, [B, A], ["bipod"]),
    "flinte-pump": ("v20", 0, 2, 2, 2, [S], []),
    "flinte-taktisch": ("v20", 1, 2, 2, 2, [S], ["light"]),
    "flinte-pump-abgesaegt": ("haus", -1, 3, 2, 2, [S], []),
    "flinte-doppellauf": ("v20", 0, 2, 2, 1, [S], []),
    "flinte-abgesaegt": ("haus", -1, 3, 1, 1, [S], []),
    "flinte-halbautomatisch": ("v20", 0, 3, 2, 2, [S], []),
    "handarmbrust-pistolengriff": ("haus", 0, 1, 1, 1, [S], []),
    "armbrust-jagd": ("v20", 0, 2, 2, 5, [S], ["scope"]),
    "compoundbogen": ("haus", 0, 2, 2, 1, [S], []),
    "granate-splitter": ("haus", 0, 1, 1, None, [S], []),
    "brandflasche": ("haus", 0, 1, 1, None, [S], []),
}

# Nahkampfwaffen ohne Eintrag: Hausregel-Bonus 0, Mindest-Körperkraft nach Gewicht. "v20" = passende Zeile der Nahkampftabelle.
MELEE_V20 = {"klappmesser-einhand", "springmesser-alt", "kuechenmesser-chef", "saebel-kavallerie", "katana-deko", "langschwert",
             "feuerwehraxt", "baseballschlaeger-alu", "baseballschlaeger-holz", "totschlaeger-leder", "holzpflock-esche"}
MELEE = {  # slug: (Bonus, Mindest-Körperkraft, Hände)
    "katana-deko": (-1, 2, 2), "katana-geschliffen": (1, 2, 2), "langschwert": (0, 2, 1), "saebel-kavallerie": (0, 2, 1),
    "feuerwehraxt": (-1, 3, 2), "tomahawk-taktisch": (1, 1, 1), "kampfmesser-feststehend": (1, 1, 1), "stockdegen": (1, 1, 1),
    "flaschenhals": (-1, 1, 1), "radmutternschluessel": (-1, 2, 1), "kettenschloss-fahrrad": (-1, 2, 1), "billardqueue": (0, 1, 2),
    "teleskopschlagstock": (1, 1, 1),
}

# slug: (Munitionsgruppe, Schuss je Packung, Beschriftung, Schadenswürfel +/-, Schadensart oder None, fester Schaden oder None,
#        Rüstung des Ziels +/- (nur wenn vorhanden), Reichweitenfaktor)
AMMO = {
    "munition-pistole-schachtel": ("handgun", 50, "Vollmantel", 0, None, None, 0, 1),
    "ersatzmagazin": ("handgun", 15, "Vollmantel (Ersatzmagazin)", 0, None, None, 0, 1),
    "munition-hohlspitz": ("handgun", 50, "Hohlspitz", 1, None, None, 2, 1),
    "munition-panzerbrechend": ("handgun", 50, "Panzerbrechend", -1, None, None, -3, 1),
    "munition-revolver-schachtel": ("revolver", 50, "Bleirundkopf", 0, None, None, 0, 1),
    "munition-buechse-schachtel": ("rifle", 20, "Büchsenpatrone", 0, None, None, 0, 1),
    "munition-gewehr-schachtel": ("assault", 30, "Gewehrpatrone", 0, None, None, 0, 1),
    "munition-schrot-schachtel": ("shotgun", 25, "Schrot", 0, None, None, 0, 1),
    "munition-flintenlauf": ("shotgun", 10, "Flintenlaufgeschoss", 0, None, None, -1, 2),
    "munition-gummischrot": ("shotgun", 10, "Gummigeschoss", -2, "bashing", None, 0, 1),
    "munition-brandschrot": ("shotgun", 5, "Brandpatrone", 0, "aggravated", 2, 0, 0.5),
    "munition-armbrustbolzen-holz": ("crossbow", 12, "Holzbolzen", 0, None, None, 0, 1),
    "munition-jagdbolzen": ("crossbow", 6, "Jagdbolzen", 0, None, None, 0, 1),
    "munition-pfeile": ("arrow", 6, "Jagdpfeil", 0, None, None, 0, 1),
}

# slug: (Art, Platz an der Waffe, passende Munitionsgruppen, Wirkung in einem Satz)
ACCESSORIES = {
    "zielfernrohr": ("scope", "sight", ["rifle", "assault", "revolver", "crossbow"], "V20: +2 Würfel, sobald gezielt wird."),
    "rotpunktvisier": ("reddot", "sight", ["handgun", "revolver", "rifle", "assault", "shotgun", "crossbow"], "Hausregel: +1 Würfel bis zur normalen Reichweite."),
    "laserzielgeraet": ("laser", "rail", ["handgun", "revolver", "assault", "shotgun"], "Hausregel: +1 Würfel auf kürzeste Distanz."),
    "waffenlicht": ("light", "rail", ["handgun", "assault", "shotgun"], "Hausregel: hebt den Zuschlag für Dunkelheit auf."),
    "schalldaempfer": ("suppressor", "muzzle", ["handgun", "rifle", "assault"], "Leiser Schuss; wer ihn hört, entscheidet die SL."),
    "zweibein": ("bipod", "support", ["rifle", "assault"], "Hausregel: Rückstoß bei Feuerstoß und Dauerfeuer um 1 geringer."),
}


def build(items, enrichment):
    by_id = {i["id"][5:]: i for i in items}
    template = {e["itemId"][5:]: e["weaponTemplate"] for e in enrichment}
    for slug in [*GUNS, *MELEE, *MELEE_V20, *AMMO, *ACCESSORIES]:
        if slug not in by_id:
            raise SystemExit(f"weapon_rules: unbekannte Item-ID item.{slug}")
    weapons = {}
    for slug, it in by_id.items():
        c = it["combat"]
        if "attack" not in c:
            continue
        wt = template[slug]
        damage = c["damage"]
        if wt["weaponType"] == "MELEE":
            grams = it["unitWeightGrams"]
            bonus, need, hands = MELEE.get(slug, (0, 3 if grams >= 2500 else 2 if grams >= 1200 else 1, 1))
            weapons[it["id"]] = {"kind": "melee", "basis": "v20" if slug in MELEE_V20 else "haus", "attack": c["attack"], "damage": damage,
                                 "accuracy": bonus, "minStrength": need, "hands": hands, "concealment": wt["concealmentClass"]}
            continue
        if slug not in GUNS:
            raise SystemExit(f"weapon_rules: item.{slug} hat Angriffswerte, aber keine Tischregel")
        basis, accuracy, need, hands, reload_turns, modes, built_in = GUNS[slug]
        weapons[it["id"]] = {"kind": "thrown" if wt["capacity"] is None else "ranged", "basis": basis, "attack": c["attack"], "damage": damage,
                             "accuracy": accuracy, "minStrength": need, "hands": hands, "concealment": wt["concealmentClass"],
                             "range": wt["rangeMeters"], "rate": wt["ratePerTurn"], "capacity": wt["capacity"], "ammoGroup": wt["ammoGroup"],
                             "reloadTurns": reload_turns, "modes": modes, "builtIn": built_in}
    ammo = {f"item.{s}": {"group": g, "rounds": n, "label": label, "damage": d, "kind": k, "fixedDamage": f, "armor": a, "rangeFactor": r}
            for s, (g, n, label, d, k, f, a, r) in AMMO.items()}
    accessories = {f"item.{s}": {"kind": k, "slot": slot, "groups": groups, "note": note} for s, (k, slot, groups, note) in ACCESSORIES.items()}
    return {"version": "waffen-1", "sourceStatus": "zweitquelle", "weapons": weapons, "ammo": ammo, "accessories": accessories}
