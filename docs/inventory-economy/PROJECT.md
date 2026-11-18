# Inventar, Ausrüstung, Taschen, Handel und Economy

Stand 2026-11-18. Projekt läuft; kein Gesamtabschluss und keine Live-Freigabe.

## Ziel und Ausgangspunkt

Mindestens 500 unterschiedliche vollständige Items UND 500 passende geprüfte Einzelassets. Charakterinventar, Charakterbogen, Spieltisch, Taschen, Charakterhandel, Händlerpflege, serverseitige Konten und Buchungsbelege gehören gemeinsam zum Umfang. Bestandserhalt, Rollen-/Medienschutz, mobile Bedienung und echte Würfelengine sind Abnahmekriterien.

Basis: frisch geholtes origin/main `689579c68e8e2149b6bbfc458d6b8fed4c4ec497`. Eigener Worktree `chroniplay-inventory`, Branch `codex/inventory-economy`. Keine AGENTS.md in übergeordneten Ordnern oder im Repository gefunden. Fremde Checkouts bleiben erhalten.

## Bestandsabgleich

- `domain/inventory.ts`, `domain/inventory-rules.ts`: zehn Kategorien; Körperplätze, Status, Mengen; bestätigte Slotprofile 4/8/12/20 pro Eintrag. `weightKg` ist optionale Information ohne eindeutige Mengenbasis. Keine echten Behälterbeziehungen.
- `server/inventory.ts`, `server/inventory-write.ts`: charakterbezogene Eigentumsprüfung, private Projektionen, CAS über Trageprofil, D1-Batch mit Mutations-ID, Archivierung und eigene Medien. Diese Schutzmechanismen weiterverwenden.
- `app/spielbereich/modules/inventory/`: Körperdarstellung, Kacheln, Editor, Details. Bereits in normalen Spielbereich und Spieltisch integriert.
- Ausgangsbefund `merchant.tsx`: zwei feste Frontend-Sortimente, Clientpreise und getrennte Geld-/Warenanfragen. Im isolierten Branch inzwischen durch serverseitige Angebote und gemeinsame Kaufbuchung ersetzt.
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
| Code | Verschachtelte Taschen, explizite Grammgewichte, Katalogsuche, Konten, atomarer Händlerkauf und SL-Pflege implementiert; Abnahme läuft |
| Regeln | Bestehende Slotregel identifiziert; Kampf-/Economy-Vorschläge offen |
| Katalogdefinitionen | 570 strukturell vollständige Entwürfe; 527 eigenständige Verwendungsarten nach Claudes transparenter Gruppierung; redaktionelle Spielregelabnahme offen |
| Fertige Einzelassets | 70 Einzelmotive für 62 / mindestens 500 eigenständige Objektarten tatsächlich importiert, Kennungen/Dateien/Hashes/Provenienz geprüft; Ursprungsteam hat Motive visuell geprüft |
| Händler | 10 Entwurfsvorlagen; neue SL-Profil-, Preis- und Bestandsverwaltung. Keine automatische Freigabe |
| Migration | Additive 0019 lokal synthetisch geprüft, wiederholbar. Keine automatische Übernahme alter Salden; Produktionsmigration nicht ausgeführt |
| Ende-zu-Ende-Abnahme | Offen |

Fortschritt und Tests im weiteren Verlauf hier oder in verlinkten Prüfberichten aktualisieren. Produktion wurde nicht verändert.

## Konkreter Arbeitsstand nach Claude-Korrekturen

Claude: Katalog `858d332`, unabhängiger Audit `24d823b`, Korrekturen `63b06d6`. Eingefrorene IDs/Bildmotive beibehalten. Quellcode, Validatoren und Sidecar gemeinsam importiert, `validate.mjs` und `validate-enrichment.mjs` ohne Fehler. 505 handelbare, 63 narrative und 2 Zahlungsmittelvorlagen; 45 ungeprüfte Waffenprofile. Entwürfe werden nicht automatisch zu aktiven Kampfregeln.

Einzeltests zuletzt 619/619; Typprüfung, geänderte-Dateien-Lint und Produktionsbuild lokal erfolgreich. Neue D1-Transaktionstests prüfen Käufe, SL-Profil/Bestand/Kontobuchung, späte Fehler, ignorierte Writes, Wiederholungen und konkurrierende Stände. Vollständige HTTP-Suite: 2339 Prüfungen erfolgreich; zusätzliche Rollen-/Rollbackgrundlage: 46 erfolgreich, Prozess Exit 0. Beleg in `outputs/commerce-integration.log`.

Katalog-Nutzeranlage bleibt eine freie Autorenvorlage, kein Wertnachweis und kein Guthaben. Ein künftiger Rückkauf darf deshalb **nie allein** aus frei editierbarer `catalogItemId`, Menge oder Spielerbeschreibung Geld erzeugen. Dafür sind serverseitige Herkunft und freigegebene Verkaufspreise erforderlich. Charakterhandel benötigt beidseitiges Einverständnis, Reservierungen und einen eigenen gemeinsamen Abschluss.

Noch offen: Bilder für mindestens 438 weitere eigenständige Objektarten; endgültige Bild-/Katalogabnahme; Rückkauf; Charakterhandel/Reservierungen; konkrete Itemaktionen an der vorhandenen Würfelengine; beschädigte Legacy-Taschen gezielt reparieren; kontrollierte Altfinanz-Zuordnung; vollständiger Migration-/Rollback-Probelauf; aktuelle Desktop-/Mobile-Abnahme; Produktionsfreigabe.

Bilddienst hat zwei Motive (`item.klappmesser-einhand`, `item.pistole-kompakt-9mm`) mit `moderation_blocked` abgelehnt. Keine Bilder dafür vorhanden, keine Umgehungsversuche oder Fertigzählung. Andere Motive werden separat weiterproduziert. Die 70 Bilder enthalten den Referenzrucksack genau einmal.

## Sichtbare Abnahme dieses Zwischenstands

CUA im echten lokalen Browser: normaler Spielereinstieg über Zuflucht → Inventar; Katalog öffnen/suchen, fertige Rucksack-Freisteller, Blutkonserve mit ausdrücklich nicht geregelten Blutpunkten. Desktop 1440×900 und Handy 390×844 geprüft; Inventar/Katalog/SL-Verwaltung ohne horizontales Überlaufen. Die SL-Route hatte zunächst noch einen alten Bereichsfilter; korrigiert und tatsächlich neu geladen. Händler & Konten ist jetzt eine normale Verwaltungskachel.

Getrennte synthetische Anmeldung als SL und Spieler A: Händlerprofil aus Vorlage angelegt, Beschreibung/SL-Notiz gespeichert, Angebot Kuriertasche 15 EUR mit Bestand 3 freigegeben, 100 EUR mit öffentlicher Begründung gutgeschrieben. Danach als Spieler A für 15 EUR gekauft: Konto 85 EUR, Bestand 2, reale Kuriertasche mit Katalogbild im persönlichen Lager. Keine echten Eurozahlungen. Screenshots in outputs (Desktop, Handy, Händlerverwaltung, Kaufbeleg und gekaufte Tasche); kein Produktivzugriff.

Kompatibilität: Alte Clients dürfen unbefüllte eigene Einzelgegenstände weiterhin ohne neues Grammfeld anlegen. Die Masse bleibt unbekannt, keine Umdeutung von weightKg. Neue Behälter, Inhalte und Katalogkopien benötigen Gramm. Die normale aktuelle Oberfläche erfasst das Stückgewicht ausdrücklich.
