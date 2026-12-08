# Kontrollierte Altfinanzzuordnung – lokale Fortsetzung

Branch `codex/inventory-economy`, Ausgangscommit `77ed6f9`; Projektbasis `689579c68e8e2149b6bbfc458d6b8fed4c4ec497`. Vorhandene uncommittete Finanzarbeit wurde erhalten und weitergeführt. Keine neuen Abhängigkeiten oder Schemaänderungen; bestehende Migrationen und Testfälle nicht entfernt. Kein Push, Deploy, Remote-D1 oder Produktionszugriff. Claude einschließlich Arbeitsverzeichnis blieb tabu.

## Benutzbarer Ablauf

Der Eigentümer wählt sein altes Finanzprofil und einen eigenen aktiven Charakter ohne Eurokonto. Er trägt den bewusst abgeglichenen positiven Eurobetrag und eine Begründung ein. Mehrdeutige Altbeträge werden weder interpretiert noch gerundet. Der Antrag teilt nur Profilbezeichnung, Ziel, Wunschbetrag und Begründung mit der SL. Sonstige private Finanznotizen bleiben beim Eigentümer.

Die SL bestätigt genau diesen Antrag im vorhandenen Command Center unter Händler & Konten. Ein neuer Eröffnungsbeleg enthält Quell-ID, Eigentümer, Originalrevision und SHA-256 der unveränderten Quellbytes. Konto, Beleg und Audit entstehen atomar. Eine bereits verwendete Quelle oder ein bestehendes Zielkonto kann nicht noch einmal eröffnet werden. Quell-/Charakteränderungen, zurückgezogene oder abgelehnte Anträge und gesperrte Mitgliedschaften verhindern die Übernahme. Der generische Notizeditor darf Anträge nicht umschreiben oder löschen; Wissenfreigaben dürfen sie nicht an andere Spieler weiterreichen.

Offene Browseraufträge behalten ihre ursprüngliche Kennung und Nutzlast über Neuladen und Fensterwechsel. Eine bestätigte Anfrage liefert denselben Beleg. Auch konkurrierende unterschiedliche Nutzlasten unter derselben Antragskennung werden nach dem atomaren Einfügen noch einmal gegen den gespeicherten Hash geprüft.

## Tatsächlich beobachtet

- Typprüfung und gezieltes ESLint erfolgreich; neue reine Tests 3/3. Pakettests 701/701 und zusätzliche vollständige Sammlung `node --experimental-strip-types --test tests/*.test.mjs` 800/800 bestanden. Ausführung über `node --run test` nutzt unverändert das Pakettestskript, weil pnpm nicht auf PATH liegt. Node 26.13.1; keine Behauptung einer ausgeführten Node-22-CI.
- Vollständiger lokaler Anwendungslauf des Finanzstands: 2481 Prüfungen plus 46 Rollen-/Rückrollprüfungen, Exit 0 (`outputs/finance-dec06-http.log`). Die neue Route wird anonym, als Eigentümer, fremder Spieler, SL und gesperrte SL geprüft. Enthalten sind Quelländerung, Zurückziehen, wiederholte Bestätigung, parallele Freigabe und ignorierter Konto-Write. Quellbytes werden vor/nach Übernahme identisch verglichen und der Beleg-Hash unabhängig berechnet.
- Browser: Eigentümer beantragt bewusst 220 Euro für einen privaten synthetischen Charakter bei ursprünglicher Angabe 125.555. SL sieht keine privaten Quellnotizen. Nach tatsächlicher Buchung ersetzt die lokale Testbrücke die Antwort durch 503 und unterdrückt zwei Beleglesungen. Neuladen behält den Originalauftrag; erneutes Prüfen stellt ihn wieder her. Eigentümerkonto zeigt **220 Euro und genau einen +220-Euro-Beleg**. Screenshots `outputs/finance-recovered-sl-dec06.jpg` und `outputs/finance-owner-account-dec06.jpg`. Die älteren synthetischen Konten/Handelsstände wurden erhalten.
- Beim folgenden Build fiel eine durch ein lokales Editierskript falsch kodierte neue Umlautpassage auf. Die betroffenen Dateien wurden wieder als gültiges UTF-8 gespeichert; anschließender Build erfolgreich. Ein während dieses fehlgeschlagenen Builds gestarteter Anwendungstest brach wegen fehlendem Buildartefakt vor den Prüfungen ab (`outputs/inventory-integrity-http.log`); er zählt nicht als Testnachweis.

## Anschließender Befund am bestehenden Inventarschreibpfad

Der ältere normale Editor prüfte `meta.changes` erst nach `db.batch`. Ein still ignoriertes Entity-/Besitz-/Audit-Write konnte dadurch nicht innerhalb dieser Transaktion zurückgerollt werden. Der Schreibplan besitzt jetzt eine abschließende SQL-Konsistenzprüfung im selben Batch: Record, Entity, genau eine passende Besitzkante, Bildrechtebereinigung und Audit müssen zum neuen Stand passen. Eine inkonsistente angewandte Operation löst innerhalb der Transaktion einen SQLite-Fehler aus. Neue HTTP-Fehlerinjektionen prüfen Erstellung und Änderung für Records, Entities, Beziehungen und Audit. Dieser Befund ist vom bereits separat geprüften Kauf-/Handels-/Verkaufsplan zu unterscheiden.

Der erste vollständige Lauf dieser neuen Fehlerinjektion brach im neuen Entity-Anlagetest ab (`outputs/inventory-integrity-final-http.log`): Der vorhandene Datenbanktrigger erzeugt zuerst einen Legacy-Typ und der normale Schreibplan setzt danach ITEM. Die Testbedingung auf einen INSERT bereits mit Typ ITEM traf deshalb nicht zu. Die neue Testdatei wurde auf die tatsächliche Anlage mit `item.`-Kennung korrigiert; bestehende Tests blieben erhalten. Der nachfolgende Lauf bestätigt alle acht ignorierten Erstellung-/Änderungsfälle sowie erfolgreiche reguläre Erstellung und Bearbeitung. Der abschließende Gesamtausgang wird unten getrennt dokumentiert.

Eine einzelne lokale Antwortprobe auf dem bereits aufgebauten synthetischen Bestand lieferte Finanzübersicht 15 ms/601 Bytes und Katalogseite 34 ms/10062 Bytes, jeweils HTTP 200. Dies ist eine Loopback-Stichprobe, kein Lasttest und keine Aussage über Produktionslatenz.

## Grenzen und offener Gesamtumfang

Keine Zusammenführung in bereits bestehende Konten und keine automatische Entscheidung über historische Währungen, mehrere Finanzprofile oder unklare Salden. Die Listen sind auf 100 Quellen beziehungsweise die letzten 100 Anträge begrenzt; maximal 20 offene Anträge je Eigentümer. Keine Prüfung auf echtem Mobilgerät, kein vollständiger Remote-D1-/R2-Wiederherstellungsnachweis. Browsernachweis betrifft synthetische Daten, keine echten Zahlungen.

Gezielte Reparatur beschädigter Inventarzeilen ist weiterhin offen: ungültige Zeilen werden geschützt angezeigt und sperren normale Änderungen. Sie werden nicht still in neue Gegenstände umgedeutet. Ebenso offen bleiben zusätzliche Rückkaufbewertungen für Altbestände/Spielerhandel, endgültige Regelabnahme, vollständige Desktop-/Mobil-/Performanceabnahme und das Bildminimum. Aktuell importiert: 438 geprüfte Motive für 400 eigenständige Objektarten, 100 Objektarten fehlen zum Mindestziel 500. Das Gesamtprojekt ist damit nicht abgeschlossen.

## Abschließender Prüfstand dieser Funktionsänderung

Vollständiger korrigierter Anwendungslauf: **2493 plus 46 Prüfungen, Exit 0**, `outputs/inventory-integrity-corrected-http.log` und `.exit`. Pakettest **701/701**, vollständige Zusatzsammlung **800/800**, beide Exit 0 (`outputs/inventory-integrity-package.log`, `outputs/inventory-integrity-all.log`). Typprüfung Exit 0, gezieltes ESLint Exit 0, Build Exit 0 (`outputs/inventory-integrity-types.log`, `outputs/finance-last-lint.log`, `outputs/inventory-integrity-final-build.log`). Der letzte Build ergänzt ausschließlich die im Browser entdeckte Textlesbarkeit des Finanzpanels; die Geschäftslogik entspricht dem vollständig geprüften Build. Anschließende Browserkontrolle bei **390×844**, Dokumentbreite exakt 390, kein horizontaler Überlauf, Begründung und Status gut lesbar; Screenshot `outputs/finance-mobile-final-dec06.jpg`. Kein echtes Mobilgerät.

Während der Fortsetzung wurde der nächste Assetstand bereits importiert: **550 Motive/510 Objektarten**, Importer Exit 0. Das zuvor genannte Bilddefizit gilt für den älteren 438er-Prüfstand; die gesonderte abschließende Produktprüfung dieses neuen Bildstands folgt.
