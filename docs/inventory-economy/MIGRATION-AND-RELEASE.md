# Migration und Releasevorbereitung – Projekt bleibt lokal

Stand 2026-11-18. Keine Produktionsmigration, kein Push und keine Veröffentlichung ausgeführt. Dies ist eine prüfbare Vorbereitung, keine Releasefreigabe.

Fortsetzung 2026-12-06: Die folgenden offenen Punkte beschreiben den ursprünglichen Plan. Kontrollierte Altfinanzübernahme mit unveränderten Quellbytes, Quellhash und Importbeleg ist inzwischen lokal benutzbar; siehe [Finanzübergabe](FINANCE-MAPPING-HANDOFF-2026-12-06.md). Direkter Händlerrückkauf, reservierter Spielerhandel und Itemaktionsvorschläge am vorhandenen Probenweg sind in eigenen Übergaben nachgewiesen. Isolierter SQLite-Upgrade-/Dateiwiederherstellungsnachweis liegt in `tests/inventory-upgrade-restore.test.mjs`; er ersetzt keine reale Remote-D1-/R2-Wiederherstellung. Beschädigte Altinventarreparatur, zusätzliche Rückkaufbewertungen und Gesamt-/Bildabnahme bleiben offen. Bestehende Quellen und Freigaben werden weiterhin nicht automatisch umgedeutet.

## Bereits ausgeführt

`0019_inventory_commerce_foundation.sql` legt ausschließlich neue Tabellen/Indizes an. Sie schreibt weder `records`, `entities`, Beziehungen, Trageprofile, Medien noch alte Finanzprofile um. Grammgewichte werden nicht aus dem mehrdeutigen alten `weightKg` abgeleitet. Alte Europrofile ergeben kein automatisch gewähltes Charakterkonto.

`tests/inventory-migration.test.mjs` baut eine isolierte lokale D1 bis Migration 0018 auf, legt synthetische Altdaten an (Inventar mit unbekannter Gewichtsbasis, zwei mehrdeutige Finanzprofile, Erweiterungsfelder und SL-Text), wendet 0019 zweimal an und vergleicht die vollständigen bisherigen Records, Entities und Beziehungen unverändert. Konten/Belege bleiben leer. `foreign_key_check` ist fehlerfrei. Anschließend werden ausschließlich die leeren neuen Tabellen dieser flüchtigen Testdatenbank entfernt und neu aufgebaut; die vorherigen Daten bleiben identisch. D1 erlaubt in dieser Testumgebung `PRAGMA integrity_check` nicht; eine erfolgreiche solche Prüfung wird nicht behauptet.

Die normalen API-Tests prüfen synthetische Käufe mit echten D1-Transaktionen: späte und still ignorierte Writes rollen zurück; parallele Käufe können den letzten Bestand nur einmal verbrauchen; Wiederholung derselben Anfrage liefert denselben Beleg. SL-Kontobuchungen enthalten Betrag und Begründung, keine fremden Vorher-/Nachhersalden. Spieler erhalten ihre Gutschriftbelege. Exportfilter schließen fremde Kaufbelege und entsprechende `world_events` aus.

## Vor einer später ausdrücklich autorisierten Produktivmigration

1. Unveränderten Ausgangscommit, Migrationstand und reale Tabellen-/R2-Zuordnung feststellen. Administratives vollständiges D1-Backup plus getrennte R2-Sicherung erzeugen und Wiederherstellbarkeit prüfen. Der Benutzerexport der SL ist wegen persönlicher Korrespondenz und Kontodaten ausdrücklich keine vollständige technische Sicherung.
2. Eine isolierte geschützte Kopie dieser Sicherung verwenden. Record-/Entity-/Beziehungs-/Datei- und Besitzkennungen, Original-JSON-Hashes, Archivstatus und Eigentümer vor der Änderung protokollieren. Private Inhalte nicht in öffentliche Prüfberichte kopieren.
3. 0019 auf diese Kopie anwenden. Alte Datensätze und Medienreferenzen müssen danach unverändert sein; neue Tabellen beginnen leer. Reproduzierbarkeit und Rollen-/Exporttests auf der Kopie prüfen.
4. Altfinanzprofile einzeln zuordnen: eindeutiger Charakter, tatsächlicher Eigentümer, Währung und nachvollziehbare Betragsbasis. Mehrere Profile, Textbeträge, unklare Rundung, fehlende Eigentümer oder unklare Charakterbezüge bleiben offene Prüffälle. Dafür fehlt noch ein eigener wiederholbarer Übernahmeablauf mit Quellhash/Importbeleg; freie SL-Gutschriften ersetzen diesen Nachweis nicht.
5. Taschen-/Gewichts-Altdaten gezielt prüfen. Fehlende Grammwerte bleiben unbekannt; beschädigte Beziehungen müssen in einem gesonderten Korrekturablauf reparierbar werden. Keine massenhafte Neuinterpretation von Mengen, Körperplätzen oder Slotprofilen.
6. Erst nach finaler Funktions-, Regel-, Katalog-, Bild- und Oberflächenabnahme Release konkret vorlegen. Mindestens 500 eigenständige Objektarten müssen mit ihren tatsächlichen passenden Einzelbildern abgedeckt sein. Varianten, Vorschaumaße und geplante Motive werden nicht mehrfach gezählt.

## Rückweg

Vor der ersten Commerce-Buchung kann ein kontrollierter Rollback auf einer isolierten Kopie die noch leeren neuen Tabellen entfernen. Das ist ausschließlich synthetisch erprobt. Für Produktion ist der bevorzugte Code-Rollback additiv: vorherige Anwendung verwenden und neue Tabellen unangetastet erhalten.

Nach einer echten Buchung dürfen Konten, Bestände und Belege nicht durch Löschen der Tabellen oder Einspielen einer älteren Datenbank ohne Buchungsabgleich verschwinden. Neue Belege und Eigentumsänderungen sichern, Änderungen pausieren und fachlich nachvollziehbar berichtigen. Vorher-/Nachher-Vergleich und konkrete Reparatur müssen zum tatsächlich erreichten Stand passen.

## Noch keine Freigabe

Rückkauf mit vertrauenswürdiger Herkunft, beidseitiger Charakterhandel mit Reservierungen, vollständige Würfelengine-Anbindung, kontrollierte Altfinanzübernahme, beschädigte Legacy-Reparatur sowie mindestens 500 fertig geprüfte Objektbilder sind noch offen. Die lokale technische Grundlage allein schließt das Gesamtprojekt nicht ab.
