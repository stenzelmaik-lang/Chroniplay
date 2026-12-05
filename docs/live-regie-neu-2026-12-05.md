# Live-Regie 3.0 – drei Zonen, Live-Streifen, neues Aussehen (05.12.2026)

**Branch:** `claude/live-regie-neu-1796484746` · **Basis:** `main` @ `ce1c1c0` (nach PR #154)
**Auftrag:** Rückmeldung des Eigentümers vom 05.12.: Die Live-Regie ist „total Chaos, komplett unsortiert, nicht richtig durchdacht“. Sie soll grundlegend überarbeitet werden, „nicht ordnen, auch neu gestalten“. CP-002 „Danach“ gehört dazu.
**Entscheidung des Eigentümers:** Konzept A, also drei Zonen und ein Live-Streifen (Entscheidungskarte vom 05.12., 15:38 UTC).
**Ist-Analyse und Konzept:** Claude Doc „Live-Regie: Ist-Analyse und Konzept“ (30 Ansichten fotografiert, 12 Fehler, Klickwege).

## Was sich ändert

### Aufbau

| Vorher | Jetzt |
|---|---|
| 7 Gruppen in einer linken Leiste, insgesamt 30–33 Reiter, nach Datenart sortiert | **Links: Ablauf des Abends.** Die Abendfolge als Zeitleiste mit Starten, Überspringen, spontaner Szene und Festhalten. Ein Klick auf einen Titel zeigt die Szene nur zum Lesen, an den Tisch geht dabei nichts. Darunter steht, wer am Tisch ist. |
| Lesetext und Werkzeug teilen sich eine Fläche, ein Werkzeug schiebt den Text in eine Schublade | **Mitte: Szene lesen.** Es gibt 6 Abschnitte: Erzählung, Atmosphäre, Dialoge, Interaktionen, Geheimnisse & Notizen (mit Folgen und SL-Notizen), Orte & Meilensteine. Der Text bleibt immer stehen. |
| Material an 6+ Stellen, Pager an 3, Effekte an 2 | **Rechts: Ausspielen.** Die Gruppen folgen dem Moment im Spiel: Für diese Szene, Material (ein Regal mit Filter für alle Arten), NPCs, Pager, Stimmung, Proben, Spieler. |
| Live-Zustand verteilt auf Kopf, Fußzeile und die Gruppe „Tischblick“ | **Oben: Live-Streifen „Am Tisch“.** Er zeigt freigegebene Erzählung, Musik, Effekte, Objekte und Pager. Jedes Element hat seinen eigenen Knopf zum Zurücknehmen. |
| Schnellleiste unten (Material, Effekte, Pager) | Entfällt, weil das Ausspielen immer offen ist. |
| Layout-Menü (Kacheln verschieben, ausblenden, breit) | Entfällt. Die feste Ordnung ist der Sinn des Umbaus. |

Fenstergrößen:
- **Ab 1360 px:** alle drei Zonen nebeneinander.
- **900–1359 px:** Text und Ausspielen nebeneinander. Der Ablauf klappt von links ein (Knopf „Abend“ oder Alt A).
- **Unter 900 px:** ein Bereich nach dem anderen, umgeschaltet über „Abend · Szene · Ausspielen“.

Tastenkürzel:
- Alt 1 öffnet „Für diese Szene“.
- Alt M, N, P, S, W und C öffnen Material, NPCs, Pager, Stimmung, Proben und Spieler.
- Alt F schaltet den Lesefokus ein und aus.
- Alt A klappt den Ablauf ein und aus.
- Esc schließt Hilfe, Ablauf oder Fokus.

### CP-002 „Danach“
- **Dialoge:** Jede NPC der Szene steht mit ihrem Hinweis direkt im Dialogtext. Dort lässt sie sich mit „Auftreten lassen“ oder „Abtreten“ steuern. „Werte, Würfel, Empfänger“ öffnet die NPC-Karte rechts.
- **„Für diese Szene“:** führt Vorbereitetes, Auftritte und Stimmung auf. Liest die SL gerade die Atmosphäre, stehen die Stimmungen oben. Ein Klick springt zum Werkzeug.
- **Spontaner Pager:** liegt in der Gruppe Pager unter dem vorbereiteten. Visionen und Briefe stehen im Material-Regal.
- **Spieler:** Spieler und Zustände sind in einer Gruppe zusammengefasst.

### Aussehen „Regiepult“
- Die drei Zonen und der Streifen sind abgesetzte Tafeln auf dunklem Grund. Der Lesebereich ist ein ruhiges Blatt mit Serifenschrift.
- Die Abendfolge ist eine Zeitleiste mit Knoten. Die laufende Szene leuchtet gold, gespielte sind grün, übersprungene durchgestrichen.
- **Glut-Signal (Orange):** markiert alles, was die Spieler gerade sehen oder hören. Das gilt im Live-Streifen, an Werkzeugkarten („Für alle sichtbar“) und an aktiven Effekten. Gold bleibt den Hauptaktionen vorbehalten.
- Alle Werkzeugkarten im Ausspielbereich nutzen eine gemeinsame Kartensprache (Rahmen, Statusplakette, Haupt- und Nebenaktion).
- Der Szenentitel steht nur noch einmal, im Kopf des Lesebereichs. Vorher stand er drei- bis viermal da.

### Behobene Fehler aus der Ist-Analyse
- **F1:** Das kaputte „A“-Kästchen kam von einer doppelten CSS-Klasse `.presence`. Der Block heißt jetzt `.atTable`.
- **F2:** Die leeren Flächen sind weg, weil die Zonen sich den Platz teilen.
- **F4:** Unklare Symbolknöpfe im Bereichskopf sind entfernt.
- **F5:** Der Titel erscheint nicht mehr doppelt.
- **F7:** Der Ablauf steht dauerhaft links.
- **F8:** Ein einziger Live-Ort, der Streifen.
- **F9:** Das Material ist ein Regal.
- **F10:** NPCs stehen am Dialog.
- **F11:** Die Schnellleiste ist weg.
- **F12:** Text und Werkzeug stehen nebeneinander.
- **F3:** „Alle beenden“ ist unverändert ein Knopf. Die Effekte sind jetzt große Kacheln, die Verwechslung mit dem Kontrollkästchen „Überblenden“ ist dadurch geringer.

### Unverändert
- Alle Freigaben, Empfänger, Stage-Kommandos, Rechte und Projektionen. Es ändert sich nur die Oberfläche.
- Keine Migration, keine neue Route, keine neue Abhängigkeit.
- Die Schublade „Regie“ am Spieltisch (`regie.tsx`) und der Spielertisch bleiben optisch wie bisher.

## Dateien
- `domain/regie-studio.ts`: Lesebereiche, Ausspielgruppen, Zuordnung alter Bereichs-IDs (`notes`, `consequences`, `milestones`, `table`, `evening`, alte Kacheltitel).
- `app/spielbereich/modules/spieltisch/regie-studio.tsx` und `.module.css`: neues Gerüst und Aussehen.
- `regie-window.tsx` und `.module.css`: Live-Streifen, zusammengelegte Lesebereiche, NPCs am Dialog, Kartensprache.
- `regie-evening.tsx` und `.module.css`: Zeitleiste, Szene lesen per Titel.
- `regie-tiles.tsx`: nur noch `Block`. Der Layout-Speicher entfällt, alte Einträge im localStorage werden ignoriert.
- Tests: neu `tests/regie-studio.test.mjs`, angepasst die Browser-Tests regie-studio, regie-zweitfenster, regie-guide, regie-workshop, ultio-pager, ultio-pager-fixes, ambiente, ge-02.

## Prüfungen (lokal, isolierte Instanzen, synthetische Konten SL, Spieler A und Spieler B)
- `pnpm run typecheck`: 0 Fehler.
- `pnpm run lint`: 0 Fehler, 0 Warnungen.
- `pnpm test`: 973 von 973 bestanden (inklusive 3 neue).
- `pnpm run build`: erfolgreich.
- Browser-Tests (Chromium, headless), alle bestanden:
  - `regie-studio-browser` mit 14 Abläufen. Dazu gehören die echte Freigabe nur an A, Effekt und Pager am Tisch, Zurücknehmen aus dem Live-Streifen, Lesestelle nach dem Neuladen, die Breiten 1024, 834, 390 und 320 px ohne Seitenüberlauf, Spieler ohne Regie und ohne SL-Inhalte sowie keine JavaScript-Fehler.
  - `regie-zweitfenster-browser`
  - `regie-guide-browser`
  - `regie-workshop-browser`
  - `ultio-pager-browser`
  - `ultio-pager-fixes-browser`
  - `ambiente-browser`
  - `ge-02-browser`
- Sichtprüfung per Screenshot bei 1600, 1200 und 390 px.

## Prüfgrenzen und Offenes
- **Rot, ohne Bezug zur Regie:** `live-deliveries-browser` (bricht im Command-Center-Editor ab) und `zustandswerte-runde-browser` (bricht im Spieler-Kopfmenü ab). Die Gegenprobe auf `main` @ `ce1c1c0` schlägt an denselben Stellen fehl. Beide Fehler bestanden also schon vorher.
- **Veraltet:** `live-regie-layout-browser` prüft das alte Kachel-Layout von vor PR #151 (Verschieben, Größe ziehen, Modal). Der Test lief schon vorher nicht mehr gegen main und wurde nicht angepasst.
- **Schon auf main rot:** material-3-browser, live-befund-browser, regie-material-access-browser, regie-nachbesserung-browser (laut früherer Übergabe). Nicht erneut geprüft.
- **Geprüft wurde nicht:** echtes Mobilgerät, echtes SL-Konto, Microsoft Edge (lokal nur Chromium).
- **Testdaten:** Wiederholte Läufe mit einem bestehenden Testbestand können fehlschlagen. Vor einem Wiederholungslauf `.local-test/<fixture>` löschen (synthetisch, lokal).
- **Folge-PR:** Die Schublade „Regie“ am Spieltisch an das neue Aussehen angleichen.

## Ausdrücklich nicht getan
Kein Push auf `main`, kein Merge, kein Tag, kein Deployment, keine Produktionsdaten berührt.
