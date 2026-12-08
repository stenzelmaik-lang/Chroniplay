# Händlerrückkauf: nutzbarer lokaler Pfad

Branch `codex/inventory-economy`, Ausgangscommit `2fd84ce`, Projektbasis `689579c68e8e2149b6bbfc458d6b8fed4c4ec497`. Kein Push, Deploy oder Produktionszugriff. Claude blieb tabu; verwendet wurden ausschließlich Dateien im Inventar-Checkout. Keine Abhängigkeit, Lockfile- oder Schemaänderung, keine Änderung bestehender Migrationen.

## Verhalten

Die SL legt den Rückkaufanteil am bestehenden Händlerprofil fest. Eigentümer wählen im normalen Inventar einen nachweislich gekauften Gegenstand, prüfen die Rückkaufkontakte und bestätigen Menge und Preis. Eine leere Tasche kann vollständig verkauft werden, ein loser Stapel teilweise. Ware muss ausgepackt und eingelagert sein. Befüllte Taschen, aktive Reservierungen und veraltete Angebotsstände werden abgewiesen.

Der Preis verwendet den kleineren nachgewiesenen ursprünglichen und aktuellen Händlerpreis, den ausdrücklich eingestellten Anteil und exakte Ganzzahlrechnung. Die Herkunft wird gegen tatsächliche Kennung, Besitzer, Charakter, Katalog und verbleibende Menge geprüft. Frei erstellte Katalogkopien erzeugen kein Guthaben. Derzeit können direkt nachgewiesene Händlerkäufe verkauft werden; für Altbestände und durch Spielerhandel erhaltene Gegenstände ist eine getrennte bewusste Bewertung weiterhin offen.

Ein D1-Batch verknüpft aktuelle Mitgliedschaft, Charakter, Carry, genaue Gegenstandsdaten, Besitzkante, Originalbeleg, Händlerstand, Kontostand und Reservierungsfreiheit mit einem frischen Vorgangsschlüssel. Konto, Bestand, Inventar/Entity, privater Verkaufsbeleg und Audit werden zusammen geschrieben. Ein abschließender Integritäts-CHECK rollt auch still ignorierte Schreibvorgänge zurück. Wiederholungen bekommen denselben Beleg. Vollständiger Verkauf archiviert den historischen Eintrag; Wiederherstellung als neue Ware wird serverseitig abgelehnt und in der Oberfläche unterdrückt.

Der Händlerbestand erhält ausschließlich zusätzliche Katalogmenge. Eigene Namen, Beschreibungen, Notizen, persönliche Bilder und Medienrechte werden nicht in neue Händlerware kopiert. Private Belege bleiben auch gegenüber einer fremden SL privat. Unklare Antworten behalten ursprüngliche Menge, Preis und Anfragekennung über Neuladen hinweg; die Wiederherstellung hängt nicht davon ab, dass der inzwischen archivierte Gegenstand noch ausgewählt ist.

## Beobachtete Prüfungen

- Pakettest: **696/696**, Exit 0 (`outputs/sale-complete-package-tests.log`).
- Zusätzlich alle `tests/*.test.mjs`: **795/795**, Exit 0 (`outputs/sale-complete-all-tests.log`).
- Vollständiger isolierter HTTP-Lauf: **2458 Prüfungen plus 46 Rollen-/Rückrollprüfungen**, Exit 0 (`outputs/sale-final-http.log`). Darin Preis-/Owner-/Mengeninjektion, anonyme und fremde Spieler-/SL-Zugriffe, Originalpreis, späte ignorierte Bestandsänderung, zwei konkurrierende Verkäufe, Archiv-/Wiederherstellungsschutz, Teilverkauf, Wiederholung, Preisstandwechsel, Reservierung und unbelegte Katalogkopie.
- Reale Schema-Prüfung mit node:sqlite: ignorierte Konto-, Gegenstands-, Carry-, Entity-, Bestands- und Audit-Schreibvorgänge rollen zurück. Frischer Retry-Plan mit gleicher Anfragekennung zahlt nicht erneut.
- Typprüfung, Build und Lint der betroffenen Dateien erfolgreich. Node in dieser Fortsetzung: 26.13.1. pnpm liegt nicht auf PATH; `node --run` führt die vorhandenen Paket-Scripte aus. Keine Behauptung einer ausgeführten GitHub-CI oder einer Node-22-Prüfung.
- Browser mit synthetischen Konten: SL setzt 50 Prozent, A prüft eine Kuriertasche und bestätigt 7,50 EUR. Die lokale Testbrücke ersetzt die tatsächliche Erfolgsantwort durch 503 und unterdrückt zwei Beleglesungen. Nach Neuladen bleibt der Originalverkauf offen; erneutes Prüfen liefert genau einen Verkauf und Guthaben **76→83,50 EUR**. Screenshots `sale-pending-before-reload.jpg`, `sale-pending-after-reload.jpg`, `sale-recovered-account.jpg` unter outputs. Keine echten Zahlungen oder Produktionsdaten. Der letzte Build enthält außerdem die übergreifende Fenstersperre und den Schutz gegen verspätetes Löschen einer neueren offenen Anfrage; dieser letzte Schutz wurde anschließend per Typ-/Buildprüfung validiert, nicht mit einem zweiten gleichzeitigen Browserfenster provoziert.

## Migration und Sicherungswiederherstellung

Neuer separater Test `inventory-upgrade-restore.test.mjs`: Ausgangsschema bis 0018, synthetische alte Inventar-/Finanzdaten mit absichtlich mehrdeutigen Beträgen und unbekannten Erweiterungen, Migrationen 0019–0022 zweimal angewendet. Alte Records/Entities/Besitzkanten bleiben bytegetreu, keine Konten werden aus Altprofilen abgeleitet. Eine Kopie der geschlossenen SQLite-Datei stellt alte Daten und einen neuen Beleg wieder her; Integritäts- und Fremdschlüsselprüfung bestanden. Ein nur innerhalb einer anschließend zurückgerollten Testtransaktion entfernter Schemaausbau verändert alte Daten nicht; der neue Beleg bleibt nach dem Rollback vorhanden. Das ist ein isolierter SQLite-Nachweis, kein Remote-D1-/R2-Backup- oder Produktions-Rollbacknachweis. Neue Buchungen dürfen bei einem späteren Code-Rollback nicht durch Löschen der Commerce-Tabellen verloren gehen.

## Weiter offen

Itemaktionen an derselben bestehenden Check-/W10-Engine, kontrollierte Legacy-/Finanzzuordnung und Bewertung, gezielte Reparatur beschädigter Altbestände sowie vollständige Gesamt- und Regelabnahme. Bildstand tatsächlich importiert: **361 Motive / 328 eigenständige Objektarten**, separat als `1390603` gesichert. Mindestens 172 weitere Objektarten fehlen zum Mindestziel; alle 570 Katalog-IDs bleiben Ziel. Kein Gesamtabschluss.
