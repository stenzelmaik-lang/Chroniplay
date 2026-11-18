"""catalog-enrichment.json: genau ein Eintrag je bestehender Item-ID.
Erwerb/Bewertung, ehrliche Zählung eigenständiger Objektarten und deklarative Waffenentwürfe.
Nichts davon aktiviert Regeln; Waffenwerte sind redaktionell und unverifiziert (sourceStatus)."""

# --- Erwerb ---------------------------------------------------------------
CURRENCY = {"bargeld-buendel", "geschenkgutschein"}

# Eigene Ausweise/Schlüssel, Fundstücke, Beweise, Erinnerungsstücke, Unikate ohne Ladenverkauf.
NARRATIVE = {
    # persönliche Dokumente (Wert = Gebühr, keine Ladenware)
    "personalausweis-eigen", "fuehrerschein", "waffenbesitzkarte", "reisepass-fremd",
    # Pläne, Akten, Finanz- und Belegpapiere als Spuren
    "kanalisationsplan", "grundriss-villa", "revierkarte-handgezeichnet", "bauantrag-akte",
    "polizeiakte-kopie", "krankenakte", "mietvertrag", "gesellschaftsvertrag-briefkasten", "testament-notariell",
    "dienstplan-krankenhaus", "tagebuch-fremd", "satzung-loge", "fahrtenbuch-taxi",
    "kontoauszuege", "schuldschein-privat", "kassenbuch-bar",
    "rechnungsbeleg-lager", "pfandschein-leihhaus", "parkticket", "visitenkarte-anwalt", "streichholzbriefchen-club",
    "foto-polaroid-tatort", "fotoalbum-familie", "liebesbriefe-buendel", "negativstreifen", "zeitungsausschnitte",
    # Fundgeräte und Datenträger
    "smartphone-gebraucht-gesperrt", "usb-stick-unbekannt", "festplatte-ausgebaut", "tonbandkassette-beschriftet",
    # konkrete Schlüssel und Zugänge
    "schluessel-wohnung-eigen", "schluessel-hausmeister", "generalschluessel-hotel", "schluessel-gartenlaube", "schluessel-ladenlokal",
    "autoschluessel-funk", "autoschluessel-oldtimer", "motorradschluessel", "transporter-schluessel", "bootsschluessel-schwimmer",
    "zugangskarte-buero", "hotelkarte", "klinikausweis-zugang", "garagentor-handsender",
    "bankschliessfach-schluessel", "tresorschluessel-buero", "schliessfach-bahnhof", "waffenschrank-schluessel", "postfach-schluessel",
    "kirchenportal-schluessel", "schluessel-gruft", "uhrenschluessel", "kryptengitter-schluessel",
    # Erinnerungsstücke, Unikate, Fundstücke
    "amulett-unbekannt", "teddybaer-alt", "feuerzeug-gravur-toter", "kinderzeichnung", "fluchtliste-laminiert", "flaschenhals",
}

# Preis 0, aber ein möglicher Wert ist nur noch nicht bewertet (statt: kein Markt).
UNPRICED = {"generalschluessel-hotel", "gesellschaftsvertrag-briefkasten", "kassenbuch-bar", "schluessel-gruft",
            "amulett-unbekannt", "fotoalbum-familie", "liebesbriefe-buendel"}

# --- Eigenständige Objektarten (nur echte Varianten gruppieren) -----------
GROUPS = {
    "baseball-bat": (["baseballschlaeger-alu", "baseballschlaeger-holz"], "Material- und Zustandsvariante desselben Schlägers."),
    "soft-ballistic-vest": (["schutzweste-verdeckt", "schutzweste-gebraucht-abgelaufen"], "Weiche Schutzweste; neu oder ausgemustert ist nur ein Zustandsunterschied."),
    "forged-id": (["ausweis-falsch-gut", "ausweis-falsch-billig"], "Gefälschter Ausweis in zwei Qualitätsstufen."),
    "daypack": (["rucksack-tagesrucksack", "rolltop-rucksack"], "Tagesrucksack um 20–25 l; Rolltop ist eine Verschlussvariante."),
    "trekking-pack": (["rucksack-trekking", "rucksack-expedition"], "Tourenrucksack mit Hüftgurt; 45 l und 75 l sind Größenvarianten."),
    "duffel-bag": (["sporttasche", "seesack-canvas"], "Weiche Schultertasche ohne Fächer; Material- und Stilvariante."),
    "messenger-bag": (["kurierttasche", "lederumhaengetasche"], "Umhängetasche mit Überschlag; Plane oder Leder als Materialvariante."),
    "aluminium-case": (["aktenkoffer-alu", "sicherheitskoffer-kette"], "Alu-Aktenkoffer; die Handgelenkskette ist ein Zusatzmerkmal."),
    "candles": (["teelichter", "kerzen-stumpen", "grablichter"], "Kerzenlicht in verschiedenen Formaten, gleiche Verwendung."),
    "lighter": (["einwegfeuerzeug", "sturmfeuerzeug", "feuerzeug-gravur-toter"], "Feuerzeug; Bauart und erzählerische Gravur sind Varianten."),
    "matches": (["streichhoelzer-sturm", "streichholzbriefchen-club"], "Streichhölzer; Sturmhölzer und Werbebriefchen sind Varianten."),
    "spirits": (["whisky-single-malt", "wodka-billig"], "Spirituose in Flasche; Sorte und Preisklasse sind Varianten."),
    "cigarettes": (["zigaretten", "drehtabak"], "Zigaretten fertig oder selbst gedreht."),
    "smartphone": (["smartphone-aktuell", "smartphone-gebraucht-gesperrt"], "Smartphone; das gesperrte Fundgerät ist dieselbe Objektart."),
    "mechanical-door-key": (["schluessel-wohnung-eigen", "schluessel-kellerabteil", "schluessel-gartenlaube", "schluessel-ladenlokal", "schluessel-sicherungskarte"], "Einzelner Tür- oder Schlossschlüssel; welches Schloss er öffnet, ist Erzählung, nicht Objektart."),
    "vehicle-key": (["autoschluessel-funk", "autoschluessel-oldtimer", "motorradschluessel", "transporter-schluessel", "bootsschluessel-schwimmer"], "Fahrzeugschlüssel; Fahrzeugtyp und Funkfunktion sind Varianten."),
    "access-card": (["zugangskarte-buero", "hotelkarte", "klinikausweis-zugang", "transponder-chip", "parkhaus-dauerkarte"], "Kontaktlose Zugangskarte oder -chip; Ort und Berechtigung sind Erzählung."),
    "locker-safe-key": (["bankschliessfach-schluessel", "tresorschluessel-buero", "schliessfach-bahnhof", "waffenschrank-schluessel", "postfach-schluessel"], "Schlüssel für Fach, Tresor oder Schrank; Ort ist Erzählung."),
    "antique-key": (["kirchenportal-schluessel", "schluessel-gruft", "kryptengitter-schluessel", "schluessel-sekretaer"], "Historischer Bartschlüssel; Ort und Größe sind Varianten."),
    "precious-metal-bullion": (["goldmuenze-unze", "silberbarren-100g"], "Edelmetall als Wertanlage; Metall und Form sind Varianten."),
    "folding-knife": (["klappmesser-einhand", "springmesser-alt"], "Klappmesser; der Öffnungsmechanismus ist eine Variante."),
    "fixed-blade-knife": (["kampfmesser-feststehend", "bajonett-antik"], "Feststehendes Messer mit Scheide; Alter und Herkunft sind Varianten."),
    "sword": (["katana-deko", "saebel-kavallerie"], "Langes Schwert; Bauform und Qualität sind Varianten."),
    "service-pistol": (["pistole-kompakt-9mm", "pistole-wehrmacht-alt"], "Dienstpistole mittlerer Größe; Epoche ist eine Variante."),
    "hidden-body-pouch": (["geldguertel", "brustbeutel"], "Verborgenes Körperfach für Geld und Papiere."),
    "diversion-safe": (["buchsafe", "dosensafe"], "Attrappe mit Geheimfach; Tarnform ist eine Variante."),
    "instrument-case": (["gitarrenkoffer", "geigenkasten"], "Instrumentenkoffer; Instrumentform ist eine Variante."),
}

AMMO = {"munition-pistole-schachtel": "handgun", "munition-revolver-schachtel": "revolver", "munition-buechse-schachtel": "rifle",
        "munition-schrot-schachtel": "shotgun", "munition-knall-schachtel": "blank", "munition-leuchtkugeln": "signal",
        "munition-armbrustbolzen-holz": "crossbow"}

# --- Waffenentwürfe -------------------------------------------------------
# (weaponType, concealmentClass, rangeMeters, ratePerTurn, capacity, ammoGroup, note)
M = "MELEE"
MELEE_NOTE = "Nahkampf: Reichweite, Schussfolge, Kapazität und Munition bewusst null."
WEAPONS = {
    "klappmesser-einhand": (M, "T", None, None, None, None, f"Geschlossen hosentaschentauglich. {MELEE_NOTE}"),
    "springmesser-alt": (M, "T", None, None, None, None, f"Klein und geschlossen taschentauglich. {MELEE_NOTE}"),
    "kampfmesser-feststehend": (M, "J", None, None, None, None, f"17-cm-Klinge mit Scheide; unter Jacke verbergbar. {MELEE_NOTE}"),
    "kuechenmesser-chef": (M, "J", None, None, None, None, f"Ohne Scheide nur in Innentasche sinnvoll. {MELEE_NOTE}"),
    "machete-buschmesser": (M, "M", None, None, None, None, f"Lange Klinge; nur unter Mantel verbergbar. {MELEE_NOTE}"),
    "rasiermesser-barbier": (M, "T", None, None, None, None, f"Geklappt sehr klein. {MELEE_NOTE}"),
    "teppichmesser-cutter": (M, "T", None, None, None, None, f"Werkzeuggröße, unauffällig. {MELEE_NOTE}"),
    "bajonett-antik": (M, "J", None, None, None, None, f"Mit Blechscheide unter Jacke tragbar. {MELEE_NOTE}"),
    "katana-deko": (M, "N", None, None, None, None, f"Über einen Meter lang, nicht am Körper verbergbar. {MELEE_NOTE}"),
    "saebel-kavallerie": (M, "N", None, None, None, None, f"Langes Schwert, nicht verbergbar. {MELEE_NOTE}"),
    "feuerwehraxt": (M, "N", None, None, None, None, f"Groß und schwer, offen getragen. {MELEE_NOTE}"),
    "teleskopschlagstock": (M, "J", None, None, None, None, f"Eingefahren etwa 20 cm; ausgefahren offen sichtbar. {MELEE_NOTE}"),
    "baseballschlaeger-alu": (M, "N", None, None, None, None, f"Nicht am Körper verbergbar. {MELEE_NOTE}"),
    "baseballschlaeger-holz": (M, "N", None, None, None, None, f"Nicht am Körper verbergbar. {MELEE_NOTE}"),
    "totschlaeger-leder": (M, "T", None, None, None, None, f"Kurz und flach, taschentauglich. {MELEE_NOTE}"),
    "spazierstock-knauf": (M, "N", None, None, None, None, f"Offen getragen, aber gesellschaftlich unauffällig; N meint nur 'nicht verbergbar'. {MELEE_NOTE}"),
    "stockdegen": (M, "N", None, None, None, None, f"Offen als Stock getragen, Klinge verborgen; Verdeckung der Klinge ist erzählerisch. {MELEE_NOTE}"),
    "schlagring-messing": (M, "T", None, None, None, None, f"Taschengröße. {MELEE_NOTE}"),
    "handschuhe-quarzsand": (M, "T", None, None, None, None, f"Als Handschuhpaar in jeder Tasche; Tragen als Handschuh ist offene Produktfrage (Körperplatzregel). {MELEE_NOTE}"),
    "kubotan": (M, "T", None, None, None, None, f"Schlüsselanhängergröße. {MELEE_NOTE}"),
    "brecheisen-kurz": (M, "M", None, None, None, None, f"45 cm, unter Mantel tragbar. {MELEE_NOTE}"),
    "radmutternschluessel": (M, "N", None, None, None, None, f"Sperrige Kreuzform. {MELEE_NOTE}"),
    "billardqueue": (M, "N", None, None, None, None, f"Lang, nur zerlegt im Koffer verbergbar. {MELEE_NOTE}"),
    "flaschenhals": (M, "J", None, None, None, None, f"Improvisiert, zerbricht nach Einsatz. {MELEE_NOTE}"),
    "kettenschloss-fahrrad": (M, "M", None, None, None, None, f"Aufgerollt unter Mantel möglich, sonst über der Schulter offen. {MELEE_NOTE}"),
    "eispickel-bar": (M, "T", None, None, None, None, f"Schmal und kurz. {MELEE_NOTE}"),
    "holzpflock-esche": (M, "J", None, None, None, None, f"Innentaschentauglich. Keine Pfählungswirkung festgelegt. {MELEE_NOTE}"),
    "silberdolch-zeremoniell": (M, "J", None, None, None, None, f"Dolchgröße. Keine Silberwirkung festgelegt. {MELEE_NOTE}"),
    # Schusswaffen: Annahmen = wirksame Einsatzdistanz, gezielte Schüsse je Kampfrunde, Magazin/Trommel; keine V20-Werte.
    "pistole-kompakt-9mm": ("FIREARM", "J", 25, 3, 15, "handgun", "Annahme: kompakte Halbautomatik, ca. 15 Schuss, wirksam auf Raumdistanz bis ca. 25 m."),
    "pistole-gross-45": ("FIREARM", "J", 25, 2, 8, "handgun", "Annahme: einreihiges Magazin mit 8 Schuss, starker Rückstoß senkt die Schussfolge."),
    "pistole-taschen-380": ("FIREARM", "T", 10, 2, 6, "handgun", "Annahme: kurze Visierlinie, nur Nahdistanz sinnvoll, 6 Schuss."),
    "pistole-wehrmacht-alt": ("FIREARM", "J", 25, 2, 8, "handgun", "Annahme: historische Bauart mit 8 Schuss; Zuverlässigkeit erzählerisch."),
    "revolver-kurzlauf": ("FIREARM", "J", 15, 2, 5, "revolver", "Annahme: Fünfschüsser mit kurzem Lauf, Nahdistanz."),
    "revolver-magnum": ("FIREARM", "M", 30, 1, 6, "revolver", "Annahme: langer Lauf, sechs Schuss, Rückstoß begrenzt die Schussfolge."),
    "jagdgewehr-repetier": ("FIREARM", "N", 200, 1, 4, "rifle", "Annahme: Kammerverschluss mit kleinem Magazin; Optik für große Distanz."),
    "flinte-pump": ("FIREARM", "N", 30, 1, 5, "shotgun", "Annahme: Röhrenmagazin mit 5 Patronen, wirksam auf kurze bis mittlere Distanz."),
    "flinte-abgesaegt": ("FIREARM", "M", 10, 2, 2, "shotgun", "Annahme: zwei Läufe, gekürzt, sehr kurze wirksame Distanz."),
    "karabiner-halbautomat": ("FIREARM", "N", 150, 3, 10, "rifle", "Annahme: Sportmagazin mit 10 Schuss; Halbautomatik-Regel bleibt offen."),
    "kleinkaliber-gewehr": ("FIREARM", "N", 50, 1, 1, "rifle", "Annahme: Einzellader; ammoGroup rifle ist eine Grobzuordnung, Kaliber legt die SL fest."),
    "handarmbrust-pistolengriff": ("OTHER", "M", 15, 1, 1, "crossbow", "Annahme: ein Bolzen, Spannen kostet Zeit; Fertigkeitszuordnung offen."),
    # Abwehr- und Signalmittel: fachlich beurteilt, ohne Schadenswert
    "pfefferspray": ("OTHER", "T", 3, 1, None, None, "Sprühstoß auf wenige Meter; Wirkung erzählerisch, kein Schadensprofil."),
    "abwehrspray-gel": ("OTHER", "T", 4, 1, None, None, "Gelstrahl, weniger windanfällig; Wirkung erzählerisch, kein Schadensprofil."),
    "elektroschocker-taschen": ("OTHER", "T", None, None, None, None, "Nur Kontakt; keine Reichweite. Wirkung erzählerisch, kein Schadensprofil."),
    "schreckschusspistole": ("OTHER", "J", None, 2, 7, "blank", "Kein Geschoss, daher keine Reichweite; Knall- und Schreckwirkung erzählerisch."),
    "signalpistole-leuchtkugel": ("OTHER", "M", 50, 1, 1, "signal", "Annahme: gefährliche Nahdistanz und Brandgefahr; kein Schadensprofil."),
}


def build(items):
    group_of = {}
    for key, (members, note) in GROUPS.items():
        for m in members:
            if m in group_of:
                raise SystemExit(f"{m} in zwei Gruppen")
            group_of[m] = (key, note)
    known = {i["id"][5:] for i in items}
    for s in set(group_of) | NARRATIVE | CURRENCY | UNPRICED | set(WEAPONS) | set(AMMO):
        if s not in known:
            raise SystemExit(f"enrichment: unbekannte Item-ID item.{s}")
    out, acquisition = [], {}
    for it in items:
        s = it["id"][5:]
        acq = "currency" if s in CURRENCY else "narrative-only" if s in NARRATIVE else "tradable"
        priced = it["price"]["minorUnits"] > 0
        val = "priced" if priced else "unpriced" if s in UNPRICED else "no-market"
        if s in group_of:
            key, note = group_of[s]
        elif s in AMMO:
            key, note = f"ammo-{AMMO[s]}", f"Munition der Waffengruppe '{AMMO[s]}'; Kaliberzuordnung legt die SL fest."
        else:
            key, note = s, f"{it['name']}: eigenständige Objektart ({it['subcategory']}), keine bloße Variante eines anderen Eintrags."
        wt = None
        if s in WEAPONS:
            t, c, r, rate, cap, ammo, note_w = WEAPONS[s]
            wt = {"status": "draft", "weaponType": t, "concealmentClass": c, "rangeMeters": r, "ratePerTurn": rate,
                  "capacity": cap, "ammoGroup": ammo, "note": note_w, "sourceStatus": "editorial-unverified"}
        out.append({"itemId": it["id"], "acquisition": acq, "valuation": val, "distinctUseKey": key,
                    "distinctUseNote": note, "weaponTemplate": wt})
        acquisition[it["id"]] = acq
    return out, acquisition
