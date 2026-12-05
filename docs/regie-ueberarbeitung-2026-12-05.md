# Regie-Überarbeitung: was ankommt, was fehlte, was am Spieltisch landet (Übergabe 05.12.2026)

- **Auftraggeber:** Pano („Regie komplett überarbeiten, stark prüfen, was ankommt und was fehlt, nachbessern; was am Spieltisch ankommt, muss fehlerfrei funktionieren“)
- **Ausgeführt von:** Claude Code
- **Branch:** `claude/project-thread-da3xbc`
- **Basis:** `main` @ `76f4323` (Release-Nachweis 2.8.9)
- **Nicht getan:** kein Merge, kein Deployment, keine Migration, keine Produktionsdaten. Alles lokal mit synthetischen Konten.

## Quellen und Grenzen der Bestandsaufnahme

- Gelesen: 00_Grundregeln, 00_Grundregeln_Claude, Skill `chroniplay-arbeitsregeln`, `docs/szene-2-konzept.md`, `docs/szene-2-etappe-1` bis `-6`, `docs/szene-2-werkbank.md`, `docs/storyboard-2-ueberarbeitung.md`, `docs/UEBERGABE-2026-11-29-slim-bugfix.md`, Code der Regie (`server/live-stage.ts`, `app/spielbereich/modules/spieltisch/regie*.tsx`, `stage-client.ts`, `live-commands.ts`).
- PR #148 (D.I.T.O.) enthält nur das technische Signal `docs/planabgleich-signal.md`, keine Befunde.
- **Befunde von D.I.T.O./ChatGPT zur Regie habe ich weder im Repo noch im Drive (00_AKTUELL, Skills & Aufgaben) noch im lokalen Projektordner gefunden.** Die Bugliste unten stammt aus eigener Prüfung. Liefert Pano die D.I.T.O.-Liste nach, wird sie damit abgeglichen.

## Bestand: was die Regie vorher bekam

Die Regie liest pro Szene ein SL-Lesemodell (`stageRegie` in `server/live-stage.ts`, nur SL). Vorher enthielt es nur die **klassischen Spiegelfelder** der Szene:

| Kommt aus | In der Regie vorher | Fehlte |
|---|---|---|
| Erzählung | `narration` (Spiegel aller Vorlesetexte) | **Abschnitte** mit Titel und **Regiehinweis je Abschnitt** (nur SL); Stimmungswechsel je Abschnitt |
| Überblick | – | Ausgangslage, Zweck, Voraussetzungen, Einstiege, Grundton, Ende |
| Atmosphäre | `backdropFileId` (Bild der Grundstimmung), YouTube der Grundstimmung | **benannte Stimmungen** (weitere Bilder, Musik, Effekte); Effekte der Grundstimmung beim Szenenstart |
| Beteiligte (NSC) | NSC-Karte: Titel, `content.text`, `gmBody`, Hinweise aus Bausteinen | **Rolle in der Szene** (warum da, will, weiß, verschweigt, reagiert, greift ein, verlässt), Auftritt (sofort/später/vielleicht), **Dialoghilfen**, Zusatz für die Spielerkarte |
| NSC-Akte (Kommandozentrum) | nur `content.text` und `gmBody` | **Kurzprofil, Geheimnisse, Agenda, Spielweise** (Inhaltsblöcke), Eckdaten (Rolle, Haltung, Zugehörigkeit …), `summary` |
| Schauplätze | Ort, Zustand vor Ort (Orte 4b) | **Szenennotiz zum Ort**, „in dieser Szene freischaltbar“ |
| Material | Material 3.0 mit Datei, Asset, Effekt | **Verwendung**: wie es ins Spiel kommt (offen, Untersuchung, Übergabe durch NSC), Bedingung, Zielgruppe, einsteckbar |
| Erkenntnisse, Interaktionskarten, Ereignisse, Proben ohne Würfel | als Text in „Geheimnisse“, „Interaktionen“, „Folgen“ | (unverändert, siehe offene Punkte) |

## Bugliste (eigene Prüfung) und Status

| # | Befund | Folge am Tisch | Status |
|---|---|---|---|
| B1 | **„Übernehmen“ in der Werkbank ließ Inhalte aus der Regie verschwinden.** `takeOverPerson`, `takeOverDialogue` und `takeOverPlace` verschieben Texte aus klassischen Bausteinen in `cast` und `places`. Die Regie las nur die Bausteine. | NSC-Hinweise, Dialognotizen und Ortsnotizen waren nach dem Übernehmen in der Regie weg. | **behoben** (Regie liest `cast`/`places`), Regressionstest |
| B2 | **Regiehinweise je Erzählabschnitt kamen nie an.** Der Erzählspiegel enthält bewusst nur die Vorlesetexte. | SL hatte ihre Regieanweisungen am Abend nicht. | **behoben** |
| B3 | **Bilder benannter Stimmungen wurden als Bühnenbild abgelehnt** (400 „Das Bühnenbild kommt immer aus der laufenden Szene“), weil nur das Szenenbild und Hintergrund-Materialien erlaubt waren. | Keine andere Stimmung als die Grundstimmung ließ sich zeigen. | **behoben** (Stimmungsbilder der laufenden Szene erlaubt; fremde Bilder bleiben abgelehnt) |
| B4 | **Erzählung freigeben scheiterte nach einer Szenenänderung am Abend** mit 409 „Szene verändert oder archiviert“. Die Szenenliste mit den Versionen wird nur einmal pro Abend geladen. | Freigabe ging erst nach Neuladen der Seite. | **behoben**: Regie-Fenster schickt die Version der angezeigten Regie; bei 409 einmal mit frischer Szenenliste wiederholen; Regie-Fenster lädt die Szenenliste beim Zurückkehren (Fokus) neu |
| B5 | **Regie im Schuber (Spieltisch) lud eine Szene nie neu.** Einmal geladen, blieb sie für den Abend im Speicher. | Änderungen aus der Vorbereitung unsichtbar; vorbereitete Visionen/Briefe scheiterten mit „Die Vorbereitung wurde geändert. Lade die Regie neu.“ | **behoben**: neu laden beim Zurückkehren (wie das Regie-Fenster) |
| B6 | **Effekte der Grundstimmung starteten beim Szenenstart nicht** (nur Bild und Musik werden gespiegelt). | Szenenstimmung unvollständig. | **behoben** für Szenen mit benannten Stimmungen. **Annahme:** Szenen *ohne* Stimmungen behalten die laufenden Effekte wie bisher |
| B8 | **„Erzählung zurückziehen“ stand im Regie-Fenster auch bei einer Szene, deren Erzählung gar nicht freigegeben war**, und zog dann die Erzählung einer anderen Szene zurück. | Versehentliches Zurückziehen. | **behoben**: Knopf nur bei der freigegebenen Szene |
| B7 | **NSC-Akten aus dem Kommandozentrum kamen fast leer an** (nur `content.text`). | Kurzprofil, Geheimnisse, Agenda, Spielweise fehlten in der Regie. | **behoben** |

Geprüft ohne Befund: Rollentrennung des Regie-Kontexts (Spieler 403, nicht angemeldet 401), Spieler-Snapshots ohne SL-Texte, gezielte Freigaben (Medien, Pager, NSC, Erzählung), veraltete Bühnenbefehle (409 statt Überschreiben), Erzählfreigabe enthält nur Titel, Vorlesetext und Szenenbild.

## Was sich ändert

**Server, nur SL** (`server/live-stage.ts`, `stageRegie`): Das Lesemodell enthält zusätzlich `overview`, `passages` (mit `direction`), `moods` (Bild nur bei vorhandener Bilddatei), je NSC `cast`, `facts`, `blocks` und eine bessere Kurzbeschreibung, je Ort `note`/`unlockable`, je Material `use`. Die Logik liegt rein und getestet in `domain/regie-workshop.ts`.

**Bühnenbefehle:** keine neuen. „Stimmung aktivieren“ besteht aus vorhandenen SL-Befehlen in fester Reihenfolge: `backdrop` (falls Bild), `effects` (immer, eine Stimmung ist die ganze Atmosphäre), `youtubeList` (falls Musik). Nicht laufende Szene: Regie-Fenster startet sie zuerst, der Schuber verweist auf „Szene starten“.

**Regie-Fenster** (`regie-window.tsx`): Erzählung als Abschnitte mit abgesetztem Regiehinweis („Regie · nur SL“) und Knopf „Stimmung … starten“; Überblick über der Erzählung; neue Kachel „Stimmungen“ (Gruppe Stimmung); NSC-Karten mit Akte (Eckdaten, Kurzprofil, SL-Blöcke) und Rolle; Dialoge mit Dialoghilfen der Beteiligten; Hintergrundwahl bietet Stimmungsbilder an; Orte mit Szenennotiz; Material mit Verwendung.

**Regie im Schuber** (`regie.tsx`): dieselben Inhalte in den Reitern Erzählung, Atmosphäre und Dialoge; Neuladen beim Zurückkehren.

**Spieltisch:** sieht nichts davon außer dem, was die SL ausdrücklich freigibt (Erzählung = nur Vorlesetexte; Stimmung = Bild, Effekte, Musik).

## Dateien

- neu: `domain/regie-workshop.ts`, `app/spielbereich/modules/spieltisch/regie-workshop.tsx`, `regie-workshop.module.css`, `tests/regie-workshop.test.mjs`, `tests/regie-workshop-integration.mjs`, `tests/regie-workshop-browser.mjs`
- geändert: `server/live-stage.ts`, `app/spielbereich/modules/spieltisch/regie-window.tsx`, `regie.tsx`, `regie-locations.tsx` (nur Anzeige der Szenennotiz), `stage-client.ts`, `types.ts`, `app/spielbereich/modules/material/regie-materials.tsx` (Verwendungshinweis), `domain/regie-studio.ts` (Kachel `moods`), `package.json` (Testdatei in `test`, Skript `test:regie-werkbank`)
- **Orte-Datenmodell unverändert** (paralleler Auftrag Orte-Werkstatt). Die Ortsnotiz stammt aus der Szene (`places[].note`), nicht aus dem Ortsmodell.

## Prüfungen (beobachtet, Linux-Container, 05.12.2026)

| Prüfung | Ergebnis |
|---|---|
| `pnpm test` | 952 von 952 bestanden (vorher 943; +9 in `regie-workshop.test.mjs`) |
| `pnpm run lint` | 0 Fehler, 0 Warnungen |
| `pnpm run typecheck` | 0 Fehler |
| `pnpm run build` | läuft durch |
| `tests/regie-workshop-integration.mjs` gegen `--regie` (Port 8871) | ALL PASS (7 Abschnitte: Lesemodell, Spieler/anonym abgewiesen, Szenenstart mit Grundstimmung, Stimmungsbild erlaubt/fremdes Bild und Spieler abgewiesen, Erzählfreigabe ohne SL-Marker, veraltete Version 409 und frische Version 200) |
| `tests/regie-workshop-browser.mjs` (Playwright, 1440 px) | ALL PASS: Abschnitt mit Regiehinweis sichtbar, Klick startet Szene plus Stimmung, NSC-Rolle sichtbar, Spielerseite ohne SL-Texte, keine Seitenfehler |
| Bestehend: `regie-zweitfenster-integration`, `spieltisch-regie-integration`, `regie-zweitfenster-browser` | ALL PASS |
| Volle Integration `test:integration:run` | bricht **auf `main` und auf diesem Branch identisch** ab: `tests/engagement-integration.mjs` Zeile 80 (nach `ageTicket`, direkter `localSql`-Schreibzugriff auf die laufende lokale D1), „fetch failed / other side closed“. Bis dahin dieselben 1.666 PASS-Zeilen wie auf `main`. Nicht Teil dieses Auftrags, an den Bug-Auftrag gemeldet. **Mit dem Keep-Alive-Fix aus PR #153 lokal angewendet (nicht in diesem PR): 2.833 Integrationsprüfungen bestanden, Rollenprüfungen eingeschlossen 2.880 PASS, inklusive `regieLocationIntegration`, Exit 0** |

## Prüfgrenzen

- Kein echtes SL-Konto, keine Produktionsdaten, kein echtes Mobilgerät; Browser nur Chromium headless.
- Der Schuber (Regie im Spieltisch) ist nur per Typprüfung und Code abgesichert, nicht im Browser durchgeklickt; das Regie-Fenster ist der Standardweg.
- Stimmungs-Musik (YouTube) nicht abgespielt (kein Netz im Test), nur der Befehl geprüft.

## Offen / Vorschläge

1. **D.I.T.O.-Befunde abgleichen**, sobald Pano die Liste liefert.
2. **Erkenntnis „als entdeckt markieren“** aus der Regie (Konzept 7.9, `/api/knowledge` existiert, arbeitet aber auf Hinweis-Akten). Braucht eine Entscheidung, ob Erkenntnisse ohne Hinweis-Akte ein eigenes Wissensziel bekommen.
3. **Ereignisse auslösen/verschieben/verwerfen und Timer** aus der Regie (Konzept 7.11); heute nur als Text unter „Folgen“, Festhalten über die Abendfolge.
4. **Interaktionskarten als Karten** mit verknüpften Aktionen statt Text (Konzept 7.7).
5. **Zusatz für die Spielerkarte** (Beteiligte) an Spieler ausspielen: bewusst nicht gebaut, weil es eine neue Freigabe wäre; die Regie zeigt ihn als „noch nicht ausgespielt“.
