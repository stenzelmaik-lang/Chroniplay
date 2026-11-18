# Inventar, Ausrüstung, Taschen, Handel und Economy

Stand 2026-11-18. Projekt läuft; kein Gesamtabschluss und keine Live-Freigabe.

## Ziel und Ausgangspunkt

Mindestens 500 unterschiedliche vollständige Items UND 500 passende geprüfte Einzelassets. Charakterinventar, Charakterbogen, Spieltisch, Taschen, Charakterhandel, Händlerpflege, serverseitige Konten und Buchungsbelege gehören gemeinsam zum Umfang. Bestandserhalt, Rollen-/Medienschutz, mobile Bedienung und echte Würfelengine sind Abnahmekriterien.

Basis: frisch geholtes origin/main `689579c68e8e2149b6bbfc458d6b8fed4c4ec497`. Eigener Worktree `chroniplay-inventory`, Branch `codex/inventory-economy`. Keine AGENTS.md in übergeordneten Ordnern oder im Repository gefunden. Fremde Checkouts bleiben erhalten.

## Bestandsabgleich

- `domain/inventory.ts`, `domain/inventory-rules.ts`: zehn Kategorien; Körperplätze, Status, Mengen; bestätigte Slotprofile 4/8/12/20 pro Eintrag. `weightKg` ist optionale Information ohne eindeutige Mengenbasis. Keine echten Behälterbeziehungen.
- `server/inventory.ts`, `server/inventory-write.ts`: charakterbezogene Eigentumsprüfung, private Projektionen, CAS über Trageprofil, D1-Batch mit Mutations-ID, Archivierung und eigene Medien. Diese Schutzmechanismen weiterverwenden.
- `app/spielbereich/modules/inventory/`: Körperdarstellung, Kacheln, Editor, Details. Bereits in normalen Spielbereich und Spieltisch integriert.
- `merchant.tsx`: zwei feste Frontend-Sortimente (Rost/Kurator), Clientpreise, getrennte Geld-/Warenanfragen, kein ausreichender Charakterbezug. Fehler bestätigt, noch nicht behoben.
- `economy.tsx`: erstes persönliches wirtschaft-Record statt eindeutigem Charakterkonto; frei bearbeiteter Saldo, Einnahmenvorschau; keine gemeinsame atomare Kaufbuchung.
- Bestehende Waffen-/Rüstungsprofile enthalten freie beschreibende Zahlen/Texte, keine verbindliche vollständige Katalog-Regelsammlung. `domain/w10.ts` unterstützt normale V20-Proben; Hybridregeln und laufende Check-Lifecycle getrennt prüfen.

## Ausführbare Arbeitspakete / Reihenfolge

1. Bestandsaufnahme und isolierter Arbeitsstand; Rollen, Datenfluss, Testeinstiege dokumentieren.
2. Explizites Stückgewicht in ganzzahligen Gramm ergänzen; Altwerte unverändert halten. Sichere Taschenstruktur, Eigen-/Inhaltsgewicht, Umräumen und Archivschutz durch bestehende CAS-Autorität. Danach echte Oberfläche und Integration prüfen.
3. Katalogvertrag und vollständige >=500 Definitionen; sichere deklarative Aktionen; Regelentwürfe von bestätigten Regeln trennen; Katalogverwaltung und Such-/Seitennavigation.
4. >=500 individuelle Assets produzieren/beschaffen, Herkunft/Lizenz/Zuordnung und visuelle Prüfung. Keine geplanten Motive als fertige Bilder zählen.
5. Charakterkonten, minorUnits EUR, unveränderliche Buchungsbelege, eindeutige Request-IDs. Händlerdaten serverseitig pflegbar. Kauf/Verkauf in einer Transaktion einschließlich Bestand und Itemzugang; echte SQL-Fehler-/Parallel-/Retrytests.
6. Charakterangebote mit explizitem beidseitigem Einverständnis, reservierten Mengen, Revisionen und Statusübergängen. Übertragung nur in einer Transaktion; private Eigenschaften/Medien gesondert prüfen.
7. Legacy-Inventar/Finanzprofile nur nach eindeutiger Zuordnung migrieren; Mehrdeutiges zur Prüfung listen. Isolierte Datenkopie, wiederholbare Migration, Vorher/Nachher-Invarianten, Rollbackfolge.
8. Normale UI-Einstiege, getrennte SL-/Spielerkonten, alte Daten, schmale Ansichten, 500 Bilder/Katalogperformance, Fehler-/Parallelfälle prüfen. Lokale Vorschau und Review; Release separat konkret vorbereiten.

## Zusammenarbeit

Claude Code CLI 2.1.325 gefunden, `auth status` meldete loggedIn:false. Die laufende Claude Desktop Code-App ist dagegen angemeldet (Pro) und zeigt eine neue Sitzung. Deshalb echten App-Zugang nutzen. Separater bereinigter Arbeitsbereich: `C:/Users/Stenz/Documents/ChroniPlay-Claude/inventory-catalog-2026-11-18`; Vertrag in BRIEF.md, ausschließlich bereinigte Mechanikreferenzen. Claude soll >=520 Items, Bildmanifest und >=8 Händlerentwürfe liefern. Erst tatsächliche Ausgabe als erledigt verbuchen.

## Offene Entscheidungen (andere Arbeit läuft weiter)

- Gewichte geben physische Information; bestehende Slotkapazität bleibt bis zu einer bewussten Regelentscheidung gültig. Keine neuen Körperkraft-Traglastmali.
- Alte `weightKg`-Felder nicht automatisch als Stück-/Gesamtgewicht umdeuten. Neues `unitWeightGrams` hat eindeutige Stückbasis.
- Neue Waffen-/Rüstungswerte, Taschenkapazitäten, Preise, Händleraufschläge und Ressourcen-Einkommensformel bleiben Entwürfe bis Abgleich/Entscheidung.
- Gefallen/Schulden sind keine automatisch mit Euro verrechnete Währung.

## Fortschritt (nur geprüfte Mengen)

| Bereich | Stand |
|---|---|
| Code | Bestandsabgleich abgeschlossen; Implementierung folgt |
| Regeln | Bestehende Slotregel identifiziert; Kampf-/Economy-Vorschläge offen |
| Vollständige Katalogitems | 0 / mindestens 500 |
| Fertige geprüfte Einzelassets | 0 / mindestens 500 |
| Händler | 2 bestehende feste UI-Profile; neue Pflege offen |
| Migration | Nicht ausgeführt; Vorbereitung offen |
| Ende-zu-Ende-Abnahme | Offen |

Fortschritt und Tests im weiteren Verlauf hier oder in verlinkten Prüfberichten aktualisieren. Produktion wurde nicht verändert.
