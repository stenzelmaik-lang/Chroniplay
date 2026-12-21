"""Händlerentwürfe. Sortimente werden aus Untergruppen und Verfügbarkeit abgeleitet und
anschließend als konkrete catalogItemIds geschrieben, damit Codex sie direkt pflegen kann.
Alles bleibt draft; Rost und Kurator sind bestehende Namen ohne neue bindende Kampagnenhandlung."""

ALL = {"common", "specialist", "restricted", "unique"}
LEGAL = {"common", "specialist"}

MERCHANTS = [
    dict(id="merchant.rost", name="Rost", role="Hinterhof-Hehler und Schrotthändler",
         description="Verkauft Werkzeug, improvisierte Waffen und Fahrzeugzubehör aus einem Schrottplatz-Container; kauft gefundene Schlüssel und Kleinkram ohne Fragen an. Sortiment wechselt erzählerisch.",
         subs=["Improvisierte Waffen", "Schlagwaffen", "Faustwaffen", "Abwehrmittel", "Handwerkzeug", "Elektrowerkzeug",
               "Fahrzeug & Mobilität", "Zugang & Sicherheit", "Fahrzeugschlüssel", "Fortbewegung"],
         avail={"common", "specialist", "restricted"}, exclude=[], extra=["item.klappmesser-einhand", "item.machete-buschmesser", "item.teppichmesser-cutter", "item.springmesser-alt", "item.kuechenmesser-chef", "item.katana-deko", "item.feuerwehraxt", "item.flinte-abgesaegt", "item.flinte-pump-abgesaegt", "item.schalldaempfer-attrappe", "item.mp-klein", "item.sturmgewehr-holzschaft", "item.schalldaempfer", "item.munition-gewehr-schachtel", "item.munition-pistole-schachtel", "item.munition-schrot-schachtel", "item.granate-rauch"],
         buyback=3000,
         notes="Bestehender Name; neue Ausgestaltung nur Entwurf. Erzählerische Vorlagen (acquisition narrative-only) und Zahlungsmittel stehen nicht im Sortiment. Hehlerei-Folgen legt die SL fest."),
    dict(id="merchant.kurator", name="Der Kurator", role="Antiquar, Kunsthändler und Sammler des Okkulten",
         description="Führt ein Antiquariat mit Hinterzimmer: Wertsachen, Kunst, alte Schriften, historische Schlüssel und okkulte Objekte ohne garantierte Wirkung. Kauft Einzelstücke und Erinnerungsstücke an.",
         subs=["Wertsachen", "Okkulte & erzählerische Objekte", "Historische Schlüssel", "Bücher & Schriften", "Fotos & Erinnerungen", "Pflöcke & Sonderanfertigungen"],
         avail=ALL, exclude=[], extra=["item.saebel-kavallerie", "item.langschwert", "item.katana-geschliffen", "item.bajonett-antik", "item.arztkoffer-alt", "item.schrankkoffer-antik", "item.radiowecker-retro", "item.pistole-wehrmacht-alt", "item.urne-bronze", "item.kettenhemd-reenactment", "item.weihrauch-koerner", "item.sarg-schlicht"],
         buyback=5500,
         notes="Bestehender Name; neue Ausgestaltung nur Entwurf. Unikate (unique) werden einzeln verhandelt; erzählerische Vorlagen und Zahlungsmittel stehen nicht im Sortiment. Keine automatische Magie, keine neue Kampagnenhandlung."),
    dict(id="merchant.nachtapotheke", name="Nachtapotheke am Ring", role="Apotheke mit Nachtdienst",
         description="Reguläre Apotheke mit Notdienstklappe: Erste Hilfe, Verbandsmaterial, frei erhältliche und ärztlich verordnete Medikamente, Diagnostik und Pflegeprodukte.",
         subs=["Erste Hilfe", "Verbandsmaterial", "Medikamente", "Diagnostik", "Pflege & Hygiene", "Körperpflege & Kosmetik"],
         avail=LEGAL, exclude=[], extra=[], buyback=0,
         notes="Kein Ankauf. Wer welche Medikamente bekommt, bleibt erzählerisch; keine Kauf- oder Zugangsregel. Keine Heilwerte im Katalog."),
    dict(id="merchant.doktor-hagen", name="Dr. Hagen", role="Entzogener Arzt mit Hinterhofpraxis",
         description="Behandelt ohne Fragen und ohne Akte. Verkauft eingeschränkte Medikamente, chirurgisches Material und Blutkonserven zweifelhafter Herkunft.",
         subs=["Chirurgie & Notfallmedizin", "Blut & Transfusion", "Medikamente"],
         avail={"specialist", "restricted"}, exclude=[], extra=["item.ifak-pouch", "item.tourniquet", "item.haemostyptische-gaze", "item.blutkonserve-tierisch"],
         buyback=2000, notes="Neue Entwurfsfigur. Herkunft der Blutkonserven ist Spielanlass; keine automatische Blutpunkt-Regel."),
    dict(id="merchant.sendemast", name="Sendemast", role="Elektronik-Reparaturladen mit Hinterzimmer",
         description="Handyreparatur vorn, Überwachungs- und Gegenüberwachungstechnik hinten. Datenrettung und Geräteeinrichtung gegen Aufpreis.",
         subs=["Kommunikation", "Computer & Datenträger", "Überwachung & Gegenüberwachung", "Foto, Audio & Video", "Strom & Zubehör", "Unterhaltung & Alltag", "Messen & Prüfen"],
         avail={"common", "specialist", "restricted"}, exclude=["item.smartphone-gebraucht-gesperrt", "item.usb-stick-unbekannt", "item.festplatte-ausgebaut", "item.tonbandkassette-beschriftet"],
         extra=["item.loetkolben-gas"], buyback=2500,
         notes="Neue Entwurfsfigur. Fundgeräte und Zugangskarten sind erzählerische Vorlagen und stehen nicht im Sortiment; Auswertung ist Spielhandlung."),
    dict(id="merchant.spaeti-kaya", name="Späti bei Kaya", role="Spätkauf und Kiosk",
         description="Rund um die Uhr geöffnet: Lebensmittel, Getränke, Tabak, Feuerzeuge, SIM-Karten, Tickets und Kleinkram. Kaya kennt jeden im Block.",
         subs=["Lebensmittel", "Getränke", "Genussmittel", "Feuer & Licht", "Bürokram & Kleinbedarf", "Tierbedarf", "Tickets & Belege"],
         avail=LEGAL, exclude=["item.rechnungsbeleg-lager", "item.pfandschein-leihhaus", "item.parkticket", "item.visitenkarte-anwalt", "item.streichholzbriefchen-club", "item.weihrauch-koerner"],
         extra=["item.batterien-aa-pack", "item.plastiktuete-discounter", "item.einkaufstasche-stoff", "item.prepaid-wegwerfhandy", "item.wasserflasche"],
         buyback=0, notes="Neue Entwurfsfigur. Kein Ankauf; Gerüchte und Hinweise erzählerisch."),
    dict(id="merchant.fundus-lindner", name="Fundus Lindner", role="Secondhand, Kostümverleih und Maßschneiderei",
         description="Vintage-Kleidung, Abendgarderobe, Berufskleidung ohne Hoheitszeichen, Taschen und persönliche Kleinigkeiten. Änderungen über Nacht.",
         subs=["Mäntel & Jacken", "Oberteile", "Hosen & Röcke", "Schuhe", "Kopfbedeckungen", "Brillen", "Handschuhe", "Abendgarderobe", "Berufs- & Tarnkleidung", "Accessoires", "Taschen & Behälter", "Persönliche Gegenstände"],
         avail={"common", "specialist", "unique"}, exclude=["item.leichensack", "item.teddybaer-alt", "item.kinderzeichnung", "item.feuerzeug-gravur-toter", "item.ehering"],
         extra=["item.trenchcoat-verstaerkt", "item.kontaktlinsen-farbig", "item.make-up-abdeckend", "item.rasiermesser-barbier"], buyback=2500,
         notes="Neue Entwurfsfigur. Verstärkter Trenchcoat nur als Maßanfertigung mit Wartezeit (draft)."),
    dict(id="merchant.waidwerk-kessler", name="Waidwerk Kessler", role="Büchsenmacher und Jagdausstatter",
         description="Waffen- und Jagdausstatter mit Schießstand: Schusswaffen, Munition, Optik und Outdoor-Ausrüstung. Kessler kennt seine Kundschaft und fragt nach.",
         subs=["Pistolen", "Revolver", "Maschinenpistolen", "Langwaffen", "Bögen & Armbrüste", "Wurfkörper", "Signal- & Schreckschusswaffen", "Munition", "Waffenzubehör", "Outdoor & Überleben", "Licht & Sicht"],
         avail={"common", "specialist", "restricted"}, exclude=["item.flinte-abgesaegt", "item.flinte-pump-abgesaegt", "item.schalldaempfer-attrappe", "item.sturmgewehr-holzschaft", "item.mp-klein"],
         extra=["item.kampfmesser-feststehend", "item.tomahawk-taktisch", "item.gehoerschutz-elektronisch", "item.ballistische-sonnenbrille", "item.handarmbrust-pistolengriff", "item.wildkamera"],
         buyback=4000, notes="Neue Entwurfsfigur. Keine Kauf- oder Erlaubnisregel; wer was bekommt, entscheidet die SL. Abgeänderte Waffen führt Kessler nicht (siehe Rost)."),
    dict(id="merchant.arbeitsschutz-nord", name="Arbeitsschutz Nord", role="Arbeitsschutz- und Sicherheitsausstatter",
         description="Großhandel für Schutzkleidung, Helme, Atemschutz, Westen und Reinigungschemie; dazu Ausstattung für Unterschlüpfe.",
         subs=["Ballistischer Schutz", "Stich- & Schnittschutz", "Verstärkte Kleidung", "Helme & Kopfschutz", "Atem-, Augen- & Gehörschutz", "Arbeits- & Einsatzschutz", "Reinigung & Chemie", "Haushalt & Unterschlupf"],
         avail={"common", "specialist", "restricted"}, exclude=["item.kettenhemd-reenactment", "item.sarg-schlicht", "item.fluchtliste-laminiert"],
         extra=["item.blaumann", "item.warnweste"], buyback=1500,
         notes="Neue Entwurfsfigur. Eingeschränkte Schutzausrüstung ist erzählerisch, keine Nachweisregel. Rüstungswerte bleiben draft."),
    dict(id="merchant.copyshop-behrens", name="Copyshop & Schlüsseldienst Behrens", role="Copyshop, Schlüsseldienst und Dokumentenservice",
         description="Kopien, Laminierung, Bürobedarf, Schlüsselkopien und Schlösser; unter der Theke Archivkopien, Pläne und gelegentlich Papiere, die besser niemand gesehen hätte.",
         subs=["Schreib- & Bürobedarf", "Karten & Pläne", "Akten & Unterlagen", "Finanzpapiere", "Ausweise & Legitimationen", "Gebäudeschlüssel", "Zugangskarten & Transponder", "Sicherheits- & Tresorschlüssel", "Ermittlung & Forensik"],
         avail={"common", "specialist", "restricted"}, exclude=["item.personalausweis-eigen", "item.fuehrerschein", "item.waffenbesitzkarte", "item.schluessel-wohnung-eigen", "item.inhaberschuldverschreibung", "item.reisepass-fremd"],
         extra=["item.vorhaengeschloss-schwer", "item.zahlenschloss-kabel", "item.dietrichset"], buyback=1000,
         notes="Neue Entwurfsfigur. Eingeschränkte Papiere (Falschausweise) sind Spielanlass, keine Anleitung. Aktenkopien und persönliche Ausweise sind erzählerische Vorlagen, keine Ladenware."),
]


def build(items, acquisition):
    """Nur acquisition == "tradable" kommt ins Sortiment (keine Erzählvorlagen, kein Zahlungsmittel)."""
    by_id = {i["id"]: i for i in items}
    out = []
    for m in MERCHANTS:
        ids = [i["id"] for i in items if i["subcategory"] in m["subs"] and i["availability"] in m["avail"] and i["id"] not in m["exclude"] and acquisition[i["id"]] == "tradable"]
        for e in m["extra"]:
            if e not in by_id:
                raise SystemExit(f"Händler {m['id']}: unbekannte Item-ID {e}")
            if acquisition[e] != "tradable":
                raise SystemExit(f"Händler {m['id']}: {e} ist nicht handelbar ({acquisition[e]})")
            if e not in ids:
                ids.append(e)
        out.append({"id": m["id"], "name": m["name"], "role": m["role"], "description": m["description"],
                    "status": "draft", "currency": "EUR", "catalogItemIds": ids,
                    "buybackBasisPoints": m["buyback"], "notes": m["notes"]})
    return out
