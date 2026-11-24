# Rückkauf: Fortsetzung am 24.11.2026

Branch codex/inventory-economy, Basis dieser Fortsetzung 05a5a31. Sauberer Arbeitsbaum und keine laufenden lokalen Testserver beim Wiederaufnehmen beobachtet. Claude nicht geöffnet oder gelesen.

Erster Berechnungskern domain/commerce-buyback.ts: Preisgrundlage ist der kleinere Wert aus nachgewiesenem ursprünglichem Stückpreis und aktuellem Händlerpreis. Der bewusst konfigurierte Rückkaufanteil wird in Basispunkten angewendet, je Stück abgerundet. BigInt-Zwischenrechnung verhindert Rundungsgewinne auch bei großen Beträgen. Nullbewertung bleibt möglich und darf später nicht als bezahltes Verkaufsangebot dargestellt werden. Ungültige Werte und übergroße Gesamtsummen werden abgewiesen.

Ausgeführt: zwei gezielte Berechnungstests bestanden; zusätzlich alle tests/*.test.mjs mit 792/792 und das vorhandene Pakettest-Script mit 691/691 bestanden. Kein Test geändert oder gelöscht. Keine Abhängigkeit oder Migration hinzugefügt.

Dieser Kern ist ausdrücklich noch kein nutzbarer Verkauf: Die Datenbankverknüpfung von tatsächlichem Gegenstand, aktuellem Besitzer und Originalbeleg, atomare Bestands-/Konten-/Inventaränderung, Reservierungsprüfung, Schutz gegen Wiederherstellung verkaufter Ware, Wiederholungsbeleg und normale Oberfläche müssen noch angeschlossen und direkt geprüft werden. Frei angelegte oder ungeprüft übernommene Ware erhält durch die Berechnung keinen Wertnachweis. Weitere Gesamtprojekt-Lücken siehe PROJECT.md. Kein Push, Deploy oder Produktionszugriff.

Fortsetzung: purchaseValueProof bindet die Bewertung nun an den tatsächlich verbliebenen aktiven Gegenstand, den aktuellen Besitzer, Charakter und Katalogeintrag sowie den Originalkaufbeleg mit konsistenter Stückpreis-/Gesamtsumme. Kopierte Kennungen, Mengenvermehrung, Archivierung und fremde Besitzer/Kampagnen wurden auf dem tatsächlich migrierten SQLite-Schema abgewiesen. Gezielter Test und zusätzliche vollständige Sammlung 793/793 bestanden; Lint der zwei betroffenen Dateien ohne Fehler. Noch kein öffentlich aktivierter Verkaufspfad, keine Buchung oder Datenmigration. Gemeinsamer Transaktionsabschluss und Oberfläche bleiben ausdrücklich offen.


Der spätere nutzbare Funktionsstand und die tatsächliche Abnahme stehen in [BUYBACK-HANDOFF-2026-11-24.md](BUYBACK-HANDOFF-2026-11-24.md). Die früheren Grenzen oben sind historische Zwischenstände.
