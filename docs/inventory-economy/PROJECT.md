# Inventar, Ausrüstung, Taschen, Handel und Economy

Stand 2026-12-06. Projekt läuft lokal; kein Gesamtabschluss, keine Veröffentlichung oder Produktionsmigration.

## Auftrag und Arbeitsbereich

Mindestens 500 eigenständige vollständige Gegenstände mit mindestens 500 passenden individuell geprüften Einzelbildern. Inventar, Ausrüstung, Taschen, Händler, Eurokonto, Kauf, Verkauf, Spielerhandel und Itemaktionen an der bestehenden Würfelengine gehören zusammen zum Umfang. Stil: moderne Urban-Noir-/John-Wick-Ausrüstung, keine pauschale Gothic-Dekoration.

Isolierter Worktree chroniplay-inventory, Branch codex/inventory-economy, Basis origin/main 689579c68e8e2149b6bbfc458d6b8fed4c4ec497. Andere Checkouts bleiben erhalten. Die am 23.11. vom Benutzer übergebenen AGENTS.md-Regeln gelten für die Fortsetzung.

## Geprüfter Stand

| Bereich | Tatsächlicher Stand |
|---|---|
| Katalog | 570 strukturell vollständige Entwürfe, 527 unterschiedliche Objektarten nach transparenter Gruppierung; redaktionelle Regelabnahme offen |
| Bilder | 361 tatsächlich importierte Einzelmotive für 328 eigenständige Objektarten; Originale, Transparenz, drei WebP-Größen, Zuordnung und Hashes geprüft; visuelle Abnahme durch das Produktionsteam |
| Inventar | Normale Charakter-/Spieltischintegration, verschachtelte Taschen, Stückgewicht in Gramm, Eigen-/Inhalts-/Gesamtmasse, Aufbewahrung und bestehende Slotprofile 4/8/12/20 |
| Händler und Konto | Serverseitige Preise/Bestände, atomarer Kauf, geschützte Herkunft, SL-Verwaltung und begründete Kontobuchungen mit privaten Belegen |
| Kaufwiederherstellung | Ursprüngliche Anfrage bleibt über Neuladen und neues Fenster erhalten; sicherer serverseitiger Abbruch konkurriert atomar mit der Buchung |
| Verbrauch | Claudes Kern integriert, echter Besitzerpfad, Einheitenverbrauch und Belege, vollständiger Verbrauch archiviert; Wiederherstellung aufgebrauchter Ware gesperrt |
| Spielerhandel | Angebot, Reservierung, Ablehnen/Abbruch, atomare Annahme, Teilstapel, Taschen und Bildweitergabe integriert; 32 Bilder pro Paket über echtes lokales D1 geprüft; bezahlter Zwei-Spieler-Handel im Browser beobachtet |
| Verkauf an Händler | Benutzbarer Rückkauf direkt nachgewiesener Händlerkäufe: Teilmengen, leere Taschen, atomare Buchung, private Belege und Wiederaufnahme nach verlorener Antwort; zusätzliche Bewertung von Altbeständen/Spielerhandel offen |
| Migration | Additive Tabellen bis 0022 und isoliertes Upgrade/Dateirestore geprüft; kontrollierte Altfinanzübernahme mit Quellhash/Beleg lokal benutzbar; produktionsbezogene D1/R2-Wiederherstellung offen |

Die 550 Motive zählen Bildgrößen nicht zusätzlich. 510 eigenständige Objektarten erfüllen das Mindestziel 500. Der vollständige 570er-Katalog enthält noch 20 konkret dokumentierte, vom Bilddienst abgelehnte IDs ohne Motiv. Diese zählen nicht als fertig; keine erneute Produktion oder Umbenennung. Vollständiger physischer Liefer- und Importaudit mit Hashes bestanden, siehe ASSET-IMPORT-FINAL-2026-12-06.md.

## Datenschutzentscheidung

Der Benutzer hat ausdrücklich entschieden: Private Inventare auch aus der SL-Kampagnensicherung ausschließen. Der Export verbirgt fremde private Gegenstände, Carry-Profile, Besitzkanten, abhängige Ereignisse, private Gegenstandsbilder und entsprechende Wiederherstellungsverweise. Private Elternverweise sichtbarer Altinhalte werden entfernt; alte Inventartexte fremder Charaktere ebenfalls. Eigene Daten und bewusst geteilte Gegenstände bleiben erhalten. Vollständige technische D1-/R2-Sicherung erfolgt getrennt.

Konten und persönliche Belege bleiben eigentümerbezogen. Händlerbestände und bekannte SL-Gutschriften können indirekte Rückschlüsse ermöglichen; vollständige mathematische Unbeobachtbarkeit wird nicht behauptet. Bei der Handelsintegration zusätzlich entdeckter allgemeiner Entity-Leseweg für private ITEMs und Carry wurde geschlossen; im vollständigen isolierten Anwendungslauf samt Rollenprüfungen nachgewiesen.

## Nachweise und Grenzen

Geprüfter Handelsstand vom 23.11.: Build und Typprüfung erfolgreich. Vollständiger isolierter Anwendungstest **2438 Prüfungen plus 46 Rollen-/Rollbackprüfungen**, Exit 0; outputs/inventory-20261123-http.log. Die vier zusätzlichen Prüfungen gegenüber dem vorherigen Lauf betreffen anonyme Nutzer und Verbrauch mit eigenem SL-Charakter.

Die ausdrücklich verlangte zusätzliche Sammlung aller tests/*.test.mjs deckte zunächst einen echten Befund auf: **787/788**, fehlende Schema-Metadaten ab 0019. Bestehende SQL-Migrationen blieben unverändert. In einer isolierten Kopie erzeugte der vorhandene db:generate-Befehl die vier fehlenden Snapshots 0019–0022. 28 Tabellenvergleiche über neun neue Tabellen, Referenzprüfung und unveränderte SQL-Hashes bestanden. Der Generator meldet im Hauptarbeitsbereich anschließend „No schema changes, nothing to migrate“. Der ursprüngliche, unveränderte Schematest und danach **788/788** vollständige Tests bestanden. Die CI führt diese zusätzliche Sammlung künftig ebenfalls aus.

Aktuelle Ergänzung Händlerverwaltung: **691/691** Pakettests und **790/790** vollständige tests/*.test.mjs bestanden; geänderte TS-/TSX-/MJS-Dateien ohne Lintfehler oder Warnungen. Typprüfung und Build dieser Ergänzung bestanden; der aktuelle HTTP-Lauf bestand mit **2442 plus 46** Prüfungen, Exit 0 (outputs/management-http.log). Die 2438+46 oben beziehen sich auf den vorherigen Build. Browsernachweis: ungespeicherter Händlertext bleibt beim Speichern eines Angebots erhalten; nach künstlichem 503 und zwei unterdrückten Beleglesungen bleibt die originale Kontobuchung über Neuladen erhalten. Erneutes Prüfen liefert genau denselben Vorgang: A 75→76 EUR, genau ein Beleg über +1 EUR. Kein zweiter Kredit. Screenshots management-*-20261123.jpg. Danach wurde die Anzeige des konkreten Betrags/Grunds im offenen Auftrag ergänzt; diese Anzeige und der Bildstand mit 290 Motiven sind im abschließenden Build ebenfalls erfolgreich enthalten (outputs/management-final-build.log).

Echter Browser: normaler Kauf 100 → 85 EUR. Danach separater bewusst ausgelöster Testkauf 85 → 70 EUR; die Bestätigung wurde nach der Buchung durch 503 ersetzt und zwei Statuslesungen unterdrückt. Nach vollständigem Neuladen blieb die ursprüngliche Anfrage offen, ein neues Fenster stellte genau diesen Beleg wieder her; keine weitere Abbuchung. Screenshots purchase-pending-before-reload.jpg, purchase-pending-after-reload.jpg und purchase-recovered-new-tab.jpg in outputs. Nur synthetische Daten, keine realen Eurozahlungen.

Zusätzlich eingefrorenen Annahmekern einschließlich D1-Grenzwertkorrektur mit 45/45 SQLite-Tests auf echtem Schema geprüft. D1-/HTTP-Lauf enthält vollständige Pakete, Teilstapel, Bezahlung, konkurrierende Annahme, ignorierte Schreibvorgänge mit Rückrollprüfung, 32 private Bilder, Weitergabe und Rechteentzug.

Browser am 23.11., ausschließlich synthetische Konten: A bietet eine Tasche mit Etui und zwei darin liegenden Notizheften für 5 EUR an. B übernimmt das ganze Paket; eigenes Bild lädt über den geschützten Inventarweg, verschachtelte Masse bleibt 1,12 kg. Konten A 70→75, B 50→45 EUR mit je eigenem Beleg. A sieht das Paket nicht mehr. Verbrauch 3→2→aufgebraucht archiviert, keine Wiederherstellungsaktion. Mobile Paketvorschau 390×844 passt ohne horizontalen Überlauf nach Abschluss der Größenanpassung; kein echtes Mobilgerät. Nachweise in outputs/trade-*-20261123.jpg und consumption-archived-20261123.jpg. Der Gesamtauftrag bleibt offen. Aktuelle Details und Befunde stehen in den separaten Claude-Berichten; ursprüngliche Befunde nicht mit behobenen Punkten verwechseln.

## Echte Claude-Zusammenarbeit

Angemeldete Claude Desktop Code-App, eigener bereinigter Arbeitsbereich C:/Users/Stenz/Documents/ChroniPlay-Claude/inventory-catalog-2026-11-18. Kein anderer Codex-Agent wird als Claude ausgegeben. Katalog 858d332, erster Audit 24d823b, Korrekturen 63b06d6; Commerce-Audit 83662a6, Nachprüfung e1bb902; Verbrauchskern 0f9e7d7; Annahmekern d3fe5ea, D1-Grenzwertkorrektur 940087f. Module jeweils eingefroren übernommen, Importpfade angepasst und lokal nachgeprüft. Berichte kennzeichnen ausgeführt, gelesen und nicht geprüft. Kein Push oder Produktionszugriff. Direkter Nutzerwortlaut vom 23.11.: „claude ist erstmal tabu für dich“. Damit ist Claude bis zur Aufhebung tabu: keine App-Bedienung, keine neue Beauftragung, kein Zugriff auf den Claude-Arbeitsbereich. Historische Beiträge bleiben als solche gekennzeichnet.

## Noch zu erfüllen

Bewertung von Altbeständen und aus Spielerhandel erhaltenen Gegenständen für den Händlerrückkauf; endgültige Regel-/Katalogabnahme; mindestens 500 passende eigenständige Bilder; gezielte Reparatur beschädigter Altbestände; vollständiger D1-/R2-Wiederherstellungsnachweis für einen später gesondert freizugebenden Release; abschließende Desktop-/Mobil-/Performanceprüfung und konkret vorbereitete, gesondert zu autorisierende Veröffentlichung.

Vorhandene weightKg-Werte behalten ihre mehrdeutige ursprüngliche Bedeutung. Keine neuen Traglastmali, keine automatische Kampfregel aus Entwurfskatalogen, keine frei erfundenen Blut-/Heilwerte und keine automatische Umrechnung von Gefallen in Euro.


Aktueller Rückkaufnachweis: 696 Pakettests, zusätzlich 795 vollständige Tests, 2458 HTTP-Prüfungen plus 46 Rollen-/Rückrollprüfungen bestanden. Typprüfung, Lint und Build erfolgreich; beobachtete Browser-Wiederaufnahme mit genau einmaligem Erlös. Einzelheiten und Grenzen in [BUYBACK-HANDOFF-2026-11-24.md](BUYBACK-HANDOFF-2026-11-24.md).

## Fortsetzung 6. Dezember

Die kontrollierte Altfinanzzuordnung besitzt jetzt Eigentümerantrag, bewusste SL-Bestätigung, unveränderte Quellbytes, SHA-256-Quellnachweis und genau einen Eröffnungsbeleg. Keine automatische Deutung des Altbetrags. Browserprüfung einschließlich verlorener Antwort und Neuladen: genau 220 Euro, ein Beleg. Prüfdetails und Grenzen in FINANCE-MAPPING-HANDOFF-2026-12-06.md. Die Itemaktionsanbindung ist seit 77ed6f9 vorhanden und separat nachgewiesen; die ältere offene Liste oben beschreibt den historischen Plan und ist in diesem Punkt überholt.
