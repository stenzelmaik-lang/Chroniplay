# Übergabe 29.11.2026: Slimmen, Bugfixes, fehlende Tests

- **Auftraggeber:** Pano
- **Ausgeführt von:** Claude Code
- **Branch:** `claude/slim-bugfix-2026-11-29`
- **Basis:** `main` @ `fc7b340` (Release-Nachweis 2.8.2)
- **Zwei Runden:**
  - **Runde 1:** Auftrag Phasen 0–3.
  - **Runde 2:** Pano: „Punkt 1 bis 7 abarbeiten“, also die offenen Baustellen aus Runde 1.
  - **Runde 3:** Pano: „weiter mit deinen Punkten 1 bis 7“, also die offenen Punkte nach Runde 2. Siehe Abschnitt „Runde 3“ am Ende.

## Commits

| Commit | Runde | Inhalt |
| --- | --- | --- |
| `0271178` | 1 | Phase 1: Würfeltest plattformunabhängig, ungenutzte Variablen, leere catch-Blöcke begründet |
| `1aa89d2` | 1 | Phase 2: 29 ungenutzte Module entfernt, Fehlerabbildung der Routen zusammengeführt, Schutztest |
| `9c558c8` | 1 | Phase 3: alle Testdateien in `pnpm test`, Testzahlen in `docs/PROJECT_STATUS.md` |
| `455958c` | 1 | Phase 2b: weitere 29 nie importierte shadcn-Bausteine und `hooks/use-mobile.ts` entfernt |
| `152436b`, `cfe72d8` | 1 | Übergabe und Ergänzungen |
| `66a035d` | 2 | 11 ungenutzte npm-Pakete entfernt, beide Lockfiles konsistent |
| `e12c463` | 2 | Prototyp `spieltisch-2` archiviert, CI lintet das ganze Repo |
| `9bba0a1` | 2 | Rollen-Matrix für Spieler-Routen, Storyboard-Teile ausgelagert, Altlasten aufgeräumt |
| `3a28ee6` | 2 | Übergabe aktualisiert |
| `5529859` | 3 | Lint ohne Warnungen, `table-materials` geklärt |
| (folgende) | 3 | Ungenutzte Exporte entfernt, Weltansicht-Beschriftungen ausgelagert, Skill-Vorschlag, Übergabe |

## Ergebnis in Zahlen

Die Endstand-Zahlen nach Runde 3 stehen im Abschnitt „Runde 3“. Diese Tabelle zeigt den Stand nach Runde 2.

Gemessen wurde versionierter Quellcode ohne Tests: `app`, `server`, `domain`, `components`, `lib`, `hooks`, `prototypes`, `db` und `middleware.ts`, jeweils `.ts`, `.tsx`, `.js`, `.mjs` und `.css`.

| Messgröße | vorher (`fc7b340`) | nach Runde 1 | Endstand | Ersparnis gesamt |
| --- | --- | --- | --- | --- |
| Dateien | 758 | 700 | 682 | −76 (−10,0 %) |
| Zeilen | 69.024 | 62.330 | 61.477 | −7.547 (−10,9 %) |
| Bytes | 5.438.218 | 5.229.526 | 5.116.031 | −322.187 (−5,9 %) |
| `components/ui` | 61 Dateien | 8 | 8 | −53 |
| npm-Abhängigkeiten (`dependencies`) | 31 | 31 | 20 | −11 |

- Die Lockfiles sind zusätzlich um 1.334 Zeilen kürzer geworden (`package-lock.json` und `pnpm-lock.yaml`).
- Gesamtdiff gegenüber `fc7b340` vor dieser Übergabe: 130 Dateien, 518 Zeilen hinzugefügt, 9.370 Zeilen entfernt.
- Die Aufteilung von `storyboard.tsx` ist nicht als Ersparnis gezählt. Sie verschiebt nur Code (+13 Zeilen für Importe und Exporte).

**Einordnung:** Die entfernten Dateien waren nie im ausgelieferten JavaScript-Bundle, weil niemand sie importiert hat. Das Repo und die Installation sind kleiner, das JS-Bundle für Spieler bleibt gleich. Das CSS schrumpft minimal, weil vier tote Regeln wegfallen und Tailwind weniger Dateien durchsucht. Das wurde nicht gemessen.

---

# Runde 1

Dieser Teil beschreibt den Stand nach Runde 1. Einzelne Aussagen hat Runde 2 überholt, zum Beispiel zum Prototyp, zu den Lint-Fehlern, zur Testzahl und zu den Rollentests. Maßgeblich sind die Abschnitte zu Runde 2 und die Abnahme am Ende.

## Phase 0: Baseline (vor jeder Änderung)

| Prüfung | Ergebnis |
| --- | --- |
| Installation | `npm ci` gegen `package-lock.json`. pnpm ist auf diesem Rechner nicht installiert. |
| `npm run typecheck` | 0 Fehler |
| `eslint .` (wie `pnpm run lint`) | 31 Probleme: 12 Fehler, 19 Warnungen |
| Alle Tests: `node --experimental-strip-types --test $(find tests prototypes -name '*.test.mjs')` | 141 Dateien, 952 Tests, 952 bestanden |
| `tsc --noUnusedLocals --noUnusedParameters` | 7 Stellen |
| `npm run build` | läuft durch |

**Abweichungen vom Befund-Check im Auftrag:**
- Es sind 141 Testdateien, nicht 135.
- Nicht in `pnpm test` waren 33 Dateien, nicht 24.
- Der Würfeltest `shared-dice.test.mjs` bestand hier, weil der Rechner Windows nutzt. Der Fehler zeigt sich nur unter Linux oder macOS.
- Der Workflow heißt `.github/workflows/ci.yml`. Eine `project-ci.yml` gibt es nicht.
- `server/access.ts:97` enthält in diesem Stand keinen leeren catch-Block. Die Zeilenangabe im Auftrag ist veraltet.

## Phase 1: Bugs und Fehler

1. **`prototypes/spieltisch-2/shared-dice.test.mjs`:** Die Prüfung nutzt jetzt `root+sep` (`node:path`) statt fest `root+'\\'`.
   - Der Test bleibt gleich streng und läuft jetzt auch unter Linux und macOS.
   - Grenze: Unter Linux nicht selbst beobachtet, weil nur Windows verfügbar war.
2. **Ungenutzte Variablen** (alle 7 Stellen aus `--noUnusedLocals`), jetzt 0:
   - `React`-Import in beiden `dice-effect.tsx`. Beide Builds nutzen die automatische JSX-Laufzeit (`jsx: react-jsx` bzw. `jsx: 'automatic'` in `prototypes/spieltisch-2/server.mjs`), der Import war also überflüssig.
   - `MousePointer2` und `DicePresentation` in `prototypes/spieltisch-2/main.tsx`.
   - `server/location-cms-service.ts`: `playerPayloadFromNode(db, actor, row)` wird zu `playerPayloadFromNode(row)`.
     - Die Funktion bereinigt nur Felder für die Spieleransicht.
     - Die Rollenprüfung findet bei beiden Aufrufern in derselben Datei vorher statt: `locationDraftBaseline` (Zeile 203) und `createLocationDraft` (Zeile 222) rufen zuerst `requireCmsEditor(actor)` auf.
     - Das ist keine fehlende Prüfung, sondern ein toter Parameter.
   - `server/w10-preview.ts`: `const { room } = await stageRoom(...)` wird zu `await stageRoom(...)`.
     - Der Aufruf bleibt erhalten, denn er prüft, dass der Abend existiert, offen ist und für den Akteur sichtbar ist.
     - Kommentar ergänzt.
3. **Leere catch-Blöcke:** Alle 8 haben jetzt einen Kommentar mit Grund. Kein Verhaltenswechsel.
   - `server/access.ts`: Leeren des ungelesenen Bodys, der ursprüngliche Fehler wird danach beantwortet.
   - Zwei JSON-Parser in `app/api/locations/*`.
   - `app/api/members`: beschädigte Präferenzen.
   - Drei `localStorage`/`sessionStorage`-Zugriffe als reine Komfortfunktion.
   - WebMCP-Registrierung in `use-navigation.ts`.
4. **Zugriffsschicht:** Alle schreibenden Routen in `app/api/` geprüft (POST, PUT, PATCH, DELETE; 96 Routen insgesamt).
   - **`sameOrigin`:** Jede schreibende Route ruft es auf. Ausnahme ist `auth/register`, das bewusst deaktiviert ist.
   - **Routen ohne `actor()`** prüfen über `account(req)` und `accountRoles` im Service:
     - `auth/*`, `profile`
     - `alpha/access`: `campaignManager` bzw. `platform_admin`
     - `alpha/campaign-roles`: nur `platform_admin`
   - **Routen ohne erkennbare Rollenprüfung in der Route** prüfen im Service:
     - `gmOnly`: `live-vitals` (Gruppenaktionen Nacht und Willenskraft), `display-assets`, `live-stage`, `profile/style-reviews`
     - `requireCmsPublisher` bzw. `requireCmsEditor`: `cms/*`, `locations/milestone`, `cms/location-website`
     - `sl()` bzw. `requireSL`: `relationships`, `content-blocks`
     - Eigentümer- oder SL-Bindung: `inventory/*`
     - `previewCharacter`: `w10-preview`
     - `ownedActiveCharacter`: `character-selection`
     - `feedback`: Anlegen nur für aktive Mitglieder, Bearbeiten nur mit `gmOnly`
     - `live-voice`: `gated(a)`, Rolle aus `a.gm`
     - `spielpause/watch`: an den laufenden Abend und das eigene Konto gebunden
   - **Umfang:** Für jede Route, die in der Route selbst keine Rollenprüfung zeigt, wurde der Einstieg des aufgerufenen Service gelesen. Routen mit `gmOnly`/`requireCms*` direkt in der Route wurden nur dort geprüft.
   - **Ergebnis:** Kein Rechtefehler gefunden, deshalb kein Fix. Offener Punkt zu `table-materials` siehe unten.
7. **Spieler-Routen und Geheimnistests:** Jede der 75 lesenden Routen (GET) wird in mindestens einer Datei unter `tests/` mit ihrem Pfad genannt, Unit-, Integrations- oder Browsertest.
   - Ob jede davon ausdrücklich Geheimnisse, private Charaktere und SL-Inhalte ausschließt, wurde **nicht** einzeln geprüft.
   - Breit abgedeckt sind zum Beispiel `npc-redacted`, `character-access`, `public-world`, `location-*`, `live-stage`, `live-table`, `records` und `files`.
   - Diese Routen haben keine Rollenprüfung in der Route und werden nur in genau einer Testdatei genannt:
     - `character-gallery`, `display-assets`, `feedback`
     - `inventory/material`, `inventory/media`
     - `live-deliveries/asset`, `live-figures`, `live-voice`
     - `locations/milestone`, `profile/avatar`, `profile/style-reviews`

     Sie sind die ersten Kandidaten, um gezielt einen Spieler- und Nicht-angemeldet-Test zu ergänzen (siehe offene Punkte).
5. **Rohfehler an Spieler:** `failure()` gibt nur `HttpError`-Texte weiter. Alles andere wird geloggt und mit einer allgemeinen 503-Meldung beantwortet. `conflictError()` im Orts-CMS gibt ebenfalls nur feste Texte zurück. Kein Leck gefunden.
6. **ESLint-Fehler:** Alle 12 stehen in `prototypes/spieltisch-2/` (`dice-effect.tsx`, `main.tsx`, `sticky-note.tsx`, `use-shared-dice.ts`).
   - Keine Produktdatei importiert aus `prototypes/spieltisch-2`.
   - Einstufung: **Prototyp, nicht produktiv.** Nicht umgebaut, deshalb bleibt die Fehlerzahl bei 12.

## Phase 2: Slimmen

1. **Ungenutzte Module, 58 Dateien entfernt:** Import-Analyse über alle versionierten Code-, Test-, Skript- und Konfigurationsdateien, wiederholt bis keine weitere Datei verwaist war.
   - `components/ui`: 53 vom shadcn-Starter kopierte Bausteine, die nie importiert wurden. Darunter sind `sidebar` (passt zur Regel „kein Seitenmenü“), `card`, `table`, `tabs`, `form`, `command`, `drawer`, `combobox`, `calendar`, `chart` und `carousel`.
     - Übrig bleiben die 8 genutzten Bausteine: `alert-dialog`, `button`, `dialog`, `empty`, `popover`, `select`, `skeleton`, `sonner`.
   - `hooks/use-mobile.ts`: wurde nur von `sidebar` genutzt. Die ESLint-Ausnahme dafür ist gestrichen.
   - `app/profil/logout-button.tsx`, `app/spielbereich/modules/character-live-vitals.tsx`, `app/spielbereich/modules/spieltisch/prepared-whisper-releases.tsx` und `app/spielbereich/modules/world-map.tsx`: nirgends importiert.
     - Der Test `tests/world-map.test.mjs` nutzt `world-map-contract.ts`, und das bleibt erhalten.
   - In `domain/` und `server/` wurde kein einziges unimportiertes Modul gefunden.
2. **Gemeinsamer Fehlerhelfer:** `server/access.ts` hat jetzt `httpFrom(e, ...Fehlerklassen)` und `failureWith(...Fehlerklassen)`.
   - Er ersetzt sechs Kopien derselben Abbildung „Service-Fehler → HttpError“: `content-blocks`, `entities/npc`, `relationships`, `codex` (2×), `mvp` und `character-engine` (4×).
   - Die Antworten bleiben gleich, denn Status und Text werden unverändert übernommen.
   - Neu: `tests/route-error-mapping.test.mjs`. Er schlägt an, sobald eine Route wieder eine eigene Kopie enthält, und sichert ab, dass keine Stacktraces oder Rohtexte in Antworten gelangen. Gegen den alten Stand geprüft: Das alte Muster wird erkannt.
3. **Doppelte `dice-effect.tsx`:** nicht entfernt.
   - Die Prototyp-Kopie wird von `prototypes/spieltisch-2/main.tsx` importiert.
   - Der Prototyp ist eigenständig, mit eigener `package.json`, `server.mjs` und `Start-Spieltisch-2.cmd`.
   - Sie zu entfernen hieße, den Prototyp zu entfernen. Das ist eine Entscheidung für Pano (siehe offene Punkte).
4. **Große Dateien:** nicht aufgeteilt.
   - Betroffen sind `storyboard.tsx` (1003 Zeilen), `story-workspace.tsx` (988), `world-experience.tsx` (715) und `app/spielbereich/workspace.tsx` (608).
   - Ein Teilen spart keine Zeilen und birgt ohne Browserprüfung Risiko. Es gab keinen klar abtrennbaren, getesteten Teil.
5. **Performance:** keine Änderung, weil es keinen gemessenen Befund gab.

## Phase 3: Fehlendes ergänzt

1. **`pnpm test` führt jetzt alle 142 Testdateien aus.** Vorher waren es 108.
   - Ergänzt wurden die 33 bisher fehlenden Dateien und der neue Test:
     - `npc-*`, `codex*`, `location-*`, `live-*`, `relationships`, `appointments`, `content-blocks`, `m1-*`, `dashboard-*`
     - `file-list`, `player-gallery`, `preparation-catalog`, `scene-tool-drawer`, `w10-c1-ordinary`
     - 5 Prototyp-Würfeltests
   - Vorher einzeln ausgeführt: alle grün, es musste nichts gelöscht oder abgeschwächt werden.
   - Da die CI im Schritt „Basis · Tests“ `pnpm test` aufruft, laufen sie ab diesem PR automatisch mit. `ci.yml` wurde nicht geändert.
2. **`docs/PROJECT_STATUS.md`:** neuer Abschnitt „Testumfang“ mit frisch gezählten Werten. Historische Angaben sind unverändert.
3. **Neue Rollen-Tests:** keine nötig. Siehe Phase 1, Punkt 4: Es wurde kein Rechtefehler gefunden und keine neue Route angelegt.

---

# Runde 2: Punkte 1 bis 7

## 1. Erster CI-Lauf unter Linux, Node 22 und pnpm

- Der Branch wird gepusht und ein PR geöffnet, damit die CI läuft. Pano hat das mit „Punkt 1 bis 7 abarbeiten“ beauftragt.
- Ergebnis des CI-Laufs: siehe PR. Hier wird es nicht vorweggenommen.

## 2. 11 ungenutzte npm-Pakete entfernt (`66a035d`)

- **Entfernte Pakete:**
  - `@base-ui/react`, `@hookform/resolvers`, `@shadcn/react`, `cmdk`, `date-fns`
  - `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-hook-form`, `recharts`, `vaul`
- **`package-lock.json`:** per `npm uninstall`.
- **`pnpm-lock.yaml`:** per `pnpm@11.25.0 install --lockfile-only`. pnpm lief über `npx`, in genau der Version aus `packageManager`.
- **Kontrolle:** Beide Lockfiles wurden in einer sauberen Kopie geprüft. `pnpm install --frozen-lockfile --lockfile-only` und `npm ci --dry-run` liefen jeweils fehlerfrei durch, die Lieferketten-Prüfung von pnpm ebenfalls.
- Danach liefen typecheck, build und `npm test` (955/955) grün.

## 3. Prototyp `prototypes/spieltisch-2` archiviert (`e12c463`)

- **Befund:** Das Produkt importierte nichts aus dem Prototyp. Seine Dateien waren ältere, inzwischen abweichende Kopien der Produktdateien.
- **Übernommen nach `tests/`:**
  - `w10-rules.test.mjs`, prüft `domain/w10.ts`.
  - `dice-geometry.test.mjs` und `dice-physics.test.mjs`, jetzt gegen die **Produkt**-Dateien in `app/spielbereich/modules/spieltisch/` umgestellt. 13/13 grün. Das Produkt hatte dafür bisher keine eigenen Tests.
- **Entfallen:** der übrige Prototyp-Code samt den Tests `shared-dice`, `stage` und `sticky-notes`.
  - Diese 26 Tests prüften nur die prototypeigene Serverlogik, die es im Produkt so nicht gibt.
  - Daher sinkt die Testzahl von 955 auf 929.
- **Abnahmenotizen:** liegen jetzt unter `docs/archiv/prototyp-spieltisch-2/`, mit einer README, die alles erklärt.
- **Folge:** Alle 12 ESLint-Fehler des Repos sind weg.

## 4. CI lintet das ganze Repo (`e12c463`)

- **`ci.yml`:** „Basis · ESLint (ganzes Repo)“ ruft jetzt `pnpm run lint` auf statt die Dateiliste mit rund 60 Einträgen. Neue Fehler werden damit überall rot, Warnungen nicht.
- **Windows-Job entfernt.** Er prüfte nur den Prototyp-Würfeltest auf Windows-Pfade. `main` hat laut GitHub-API keine Pflichtprüfungen, ein fehlender Job blockiert also keinen Merge.
- **Pfad angepasst:** Der Schritt „W10-Kern“ zeigt jetzt auf `tests/w10-rules.test.mjs`.
- **`docs/CI.md`** ist nachgezogen: eine Prüfung, Lint ganz, neue Tests ins Skript `test`.
- Die YAML-Struktur wurde mit `js-yaml` geprüft: ein Job, alle Schritte vorhanden.

## 5. Geheimnistests für die elf Spieler-Routen (`9bba0a1`)

**Korrektur zu Runde 1:** Die meisten dieser Routen hatten schon gründliche Tests für Spieler, SL und Gast in eigenen Integrationsdateien:
- `character-profile-integration`, `feedback-integration`, `live-figures-integration`, `live-voice-integration`
- `live-deliveries-integration`, `milestone-integration`, `account-access-integration`, `inventory-integration`, `material-3-integration`

Meine Liste in Runde 1 hatte nur gezählt, in wie vielen Dateien eine Route vorkommt.

**Echte Lücken waren:**
- Gast-Prüfungen für `display-assets` (GET, POST, DELETE), `profile/style-reviews` (GET, PATCH) und `inventory/material`
- Spieler-Prüfungen für das Schreiben in `display-assets`

**Neu: `tests/role-matrix-integration.mjs`** mit 33 Prüfungen für alle elf Routen, eingehängt in `tests/integration.mjs` (CI: „Server · Projekt-Integration“):
- **Gast:** Lesen und Schreiben ergeben 401.
- **Spieler:** SL-Werkzeuge ergeben 403.
- **SL:** behält den Zugriff (200).

**Erster Lauf:** Eine Prüfung schlug fehl, weil die Matrix nach `account-access-integration` lief. Dieser Test widerruft absichtlich alle Sitzungen von Spieler `a` (dort Zeile 137), deshalb kam 401 statt 403. Die Matrix läuft jetzt direkt nach dem Feedback-Test.

**Zweiter Lauf:** **2.788 Integrationsprüfungen bestanden**, alle 33 `ROLES` grün. Es wurde kein neuer Rechtefehler gefunden.

## 6. Große Dateien (`9bba0a1`)

**`storyboard.tsx`:** 1003 → 905 Zeilen. Die eigenständigen Darstellungsteile wandern nach `storyboard-parts.tsx`:
- `BoardPanel`, `EditableTitle`, `TitleArea`, `ProgressBar`, `EveningShelf`, `IdeaTray`, `statusTone`

Der Code ist unverändert, kein Test liest diese Teile aus dem Quelltext.

**Browserprüfung** im lokalen Storyboard-Demo, synthetische SL `command-gm`, Port 8866:
- Buchansicht mit Abend-Regalen, Fortschrittsleiste (`2/2 spielbereit`, `1/4 spielbereit · 1 In Ausarbeitung · 2 Idee`) und Ideenablage.
- Abendtitel als wachsendes Textfeld (`TitleArea`, Höhe 41 px).
- Szene → Überblick → `BoardPanel` mit Typ, Vorbereitungsstatus „Automatisch · Spielbereit“ und aufklappbaren weiteren Angaben.
- Priorität auf „hoch“ gesetzt: gespeichert, Zusammenfassung „1 ausgefüllt“. Danach zurückgesetzt und per API als leer bestätigt.
- Handybreite 375 px: kein waagerechter Überlauf.
- Keine Konsolenfehler.

Der lokale Demo-Store `.local-test/storyboard` und die temporären Test-Datenbanken dieser Läufe sind danach gelöscht.

**Bewusst nicht aufgeteilt:** `story-workspace.tsx` (988), `world-experience.tsx` (715) und `workspace.tsx` (608).
- Sie bestehen jeweils fast vollständig aus *einer* großen Komponente mit gemeinsamem Zustand.
- Eine Aufteilung hieße, Zustand und Effekte in neue Hooks zu zerlegen, also einen echten Umbau.
- Er spart nichts und ist nur mit gezielten Browser-Abläufen pro Bereich sicher. Siehe offene Punkte.

## 7. Kleinkram (`9bba0a1`)

- **`app/globals.css`:** vier `[data-sidebar]`-Regeln entfernt. Sie griffen seit dem Entfernen von `sidebar.tsx` ins Leere. `tests/design-tokens.test.mjs` ist grün.
- **Altlasten im Hauptordner** nach `docs/archiv/hauptordner/` verschoben, mit README:
  - `PHASE2A-LOCAL-HANDOVER.md`, `PHASE2A-CHANGED-FILES.txt`, `CLOUDFLARE_PR_PREVIEW_ISOLATION_REVIEW.md`
  - Den einen Verweis darauf in `docs/w10-hybrid/GE-01C-LIVE-ALPHA-KONZEPT.md` habe ich angepasst.
- **`Start-*.cmd`/`.ps1` bleiben.** Es sind Doppelklick-Starter, alle zeigen auf gültige Flags von `scripts/test-local.mjs`.
- **`table-materials`:** nicht geändert. Das ist eine fachliche Frage an Pano (siehe offene Punkte).
- **Zwei überflüssige `eslint-disable`-Zeilen** in `protected-image-gallery.tsx` und `table-material-library.tsx` entfernt.

---

## Abnahme mit beobachtetem Ergebnis (Endstand `9bba0a1`)

| Prüfung | vorher (`fc7b340`) | Endstand |
| --- | --- | --- |
| `npm run typecheck` | 0 Fehler | 0 Fehler |
| `tsc --noUnusedLocals` | 7 | 0 |
| Alle Unit-Tests (`find tests prototypes -name '*.test.mjs'`) | 141 Dateien, 952/952 | 139 Dateien, 929/929 |
| `npm test` | 108 Dateien | 139 Dateien (alle), 929/929 |
| `npm run lint` (ganzes Repo) | 12 Fehler, 19 Warnungen | **0 Fehler**, 9 Warnungen |
| `npm run build` | läuft durch | läuft durch |
| Integration `npm run test:integration` | nicht ausgeführt | **2.788 Prüfungen bestanden** |
| Lockfiles | – | `pnpm --frozen-lockfile` und `npm ci` in sauberer Kopie fehlerfrei |

**Zu den Tests:**
- +3 aus `route-error-mapping`.
- −26, weil die prototypeigenen Tests mit dem Prototyp entfallen sind.
- Die beiden umgestellten Würfeltests (13) prüfen jetzt Produktcode.

**Zu den Lint-Warnungen:** Die 9 übrigen Warnungen stehen in Testdateien, meist bewusstes Weglassen von Feldern beim Destrukturieren.

## Prüfgrenzen

- **Rechner:** lokal nur Windows mit Node 26.13.1. Die CI nutzt Linux und Node 22.16. Das Ergebnis des PR-Laufs ist die eigentliche Probe dafür.
- **Statische Vorprüfung** der in Runde 1 ergänzten Tests:
  - Importgraph nur mit deklarierten Paketen.
  - Pfade mit exakter Groß- und Kleinschreibung.
  - Kein Windows-Sonderfall.
  - `node:sqlite` läuft bereits in der CI.
- **Installation lokal:** `npm ci`. pnpm lief nur über `npx` für die Lockfile-Erzeugung und -Prüfung.
- **Browserprüfung:** nur für den Storyboard-Teil, im eingebauten Browser, Desktop und 375-px-Emulation. Kein echtes Mobilgerät.
- **Nicht im Browser geprüft:** die übrigen Bereiche. Die entfernten Dateien waren nie importiert, typecheck, build und Integration bestätigen das.
- **Zugriffsprüfung:** Code-Review plus Integrationsmatrix, kein Penetrationstest.

## Offene Punkte

1. **`table-materials`** (POST und DELETE): keine SL-Prüfung, aber streng an den Eigentümer gebunden. Spieler können sich eigene private Vorbereitungen anlegen. Ist das gewollt?
2. **`story-workspace.tsx`, `world-experience.tsx`, `workspace.tsx`:** nur als eigener Auftrag aufteilen, mit Browser-Ablauf je Bereich.
3. **9 Lint-Warnungen in Testdateien.** Sie lassen sich bei Gelegenheit bereinigen.
4. **Skill `chroniplay-arbeitsregeln`** nennt noch `project-ci.yml`, „66/34 Testdateien“ und „die CI lintet nur ausgewählte Dateien“. Das sollte nachgezogen werden. Der Skill liegt außerhalb dieses Repos.
5. **Ungenutzte Exporte** in genutzten Modulen wurden nicht systematisch untersucht. Dafür bräuchte es ein Werkzeug wie `knip`, also eine neue Abhängigkeit.
6. **Temporäre Test-Datenbanken:** In `%TEMP%` liegen 107 ältere Ordner `cvk-phase-c-tests-*` aus früheren Läufen vor dem 29.11. Sie sind nicht aus dieser Sitzung und deshalb nicht angefasst.

## Ausdrücklich nicht getan

- Kein Tag, kein Deploy (`wrangler`), keine Migration, keine Remote-D1-Befehle.
- Keine Daten-, Konten-, Medien- oder Freigabeänderung.
- `recovery/`, `drizzle/` und `db/schema.ts` sind unverändert.
- Keine neue Abhängigkeit, nur Entfernungen.
- Kein Push auf `main`. Gepusht wird nur der eigene Branch für den PR.

---

# Runde 3: offene Punkte nach Runde 2

PR #130 (Runde 1 und 2, Stand `3a28ee6`) wurde am 29.11.2026 um 19:08 per Squash als `33cdcc4` in `main` übernommen. Runde 3 liegt deshalb auf dem neuen Branch `claude/slim-bugfix-runde-3`, der auf `33cdcc4` aufsetzt und dieselben drei Commits übernimmt.

## 1. Erster CI-Lauf: grün
PR #130, Lauf für `3a28ee6`: **alle Schritte erfolgreich**. Damit ist unter Linux, Node 22.16 und pnpm beobachtet:
- gesperrte Installation mit pnpm
- TypeScript
- ESLint über das ganze Repo
- `pnpm test`
- W10-Kern, C1-Proben, Tagebuch-Brücke
- Build
- npm-Lockfile
- W10-Integration
- Projekt-Integration
- Browser-Rundgang SL (Desktop, Handy, Vorbereitungsführung)

## 2. `table-materials`: gewollt, keine Änderung
Die Route ist die Spielerfunktion „Deine Spielabendvorbereitung“: Archiv → Reiter „Vorbereitung“ (`player-archive.tsx`). Spieler bereiten dort Briefe, Dokumente und Bilder vor und legen sie erst am Tisch auf. Die Bindung an den Eigentümer ist also richtig, eine SL-Prüfung wäre falsch.

## 3. Große Dateien
- **`world-experience.tsx`:** 715 → 698 Zeilen. Die reinen Beschriftungshelfer (`discoveryLabel`, `noteKindIcon`, `noteKindIcons`, `noteKindLabel`, `stateLabel`) liegen jetzt in `world-experience-labels.ts`, inhaltlich unverändert. Fünf Icon-Importe sind dadurch in `world-experience.tsx` überflüssig geworden.
  - Browserprüfung in der lokalen Area-Demo als Spieler und als SL: Weltansicht, Bereiche und Wissensstand („Bekannt“), keine Konsolenfehler, kein Überlauf.
  - **Grenze:** Die Demo-Daten enthalten keine bekannten Erkenntnisse, deshalb wurden die Erkenntnis-Karten selbst nicht sichtbar geprüft. Abgesichert ist das nur durch TypeScript und die Quelltext-Tests (`location-area-rich-text`, `world-map`: 34/34).
- **`story-workspace.tsx` (988) und `workspace.tsx` (608): bewusst nicht aufgeteilt.**
  - `workspace.tsx` ist schon eine reine Verteilerkomponente, die alle Bereiche aus Modulen einbindet.
  - `story-workspace.tsx` ist eine einzige Komponente, deren Teile über gemeinsamen Zustand verbunden sind. Eine Aufteilung wäre ein Umbau ohne Einsparung.
  - **Vorschlag:** `story-workspace.tsx` ist die „Klassische Vorbereitungsansicht“, die neben dem Storyboard weiterlebt. Statt sie aufzuteilen, sollte entschieden werden, ob sie abgelöst werden kann. Das ist eine Produktentscheidung.

## 4. Lint ohne Warnungen (`5529859`)
- Ungenutzte Variablen in drei Testdateien entfernt. Keine Prüfung wurde geändert.
- `eslint.config.mjs`: `no-unused-vars` mit `ignoreRestSiblings`, weil `({feld, ...rest})` bewusst Felder weglässt.
- Ergebnis: `pnpm run lint` meldet **0 Fehler und 0 Warnungen**.

## 5. Skill `chroniplay-arbeitsregeln`
- Der Skill liegt nur im Plugin-Cache der Claude-App. Es gibt keine Quelle im Repo oder auf dem Rechner, eine lokale Änderung würde überschrieben.
- Die aktualisierte Fassung steht in `docs/vorschlag-skill-chroniplay-arbeitsregeln.md`. Pano muss sie in der Plugin-Verwaltung einspielen.

## 6. Ungenutzte Exporte entfernt
- **Werkzeug:** eigenes Analyse-Skript auf Basis des vorhandenen TypeScript-Compilers, keine neue Abhängigkeit. Es findet Exporte, deren Name in keiner anderen versionierten Datei vorkommt, auch nicht in Tests, Skripten, CSS oder Konfiguration.
- **Entfernt:** 34 tote Deklarationen sowie alles, was danach nur noch von ihnen benutzt wurde, schrittweise mit `tsc --noUnusedLocals` bis zum Fixpunkt.
  - Größere Stücke:
    - `LegacyCharacterFields`, `ListEditor`, `ClanDisciplineEditor`, `healthLevels`, `projectionToCharacterBody` (`character.tsx`)
    - `RegieTiles` und `Tile` (alte Kachel-Regie, `regie-tiles.tsx`)
    - `CassettePlayer` (`media-objects.tsx`)
    - `quickActions` (`vitals.tsx`)
    - `validateCredentials` (`server/platform-auth.ts`, Registrierung ist deaktiviert)
  - Dazu ungenutzte Typen und Konstanten in `domain/`.
- **`app/spielbereich/modules/dashboard-scene.tsx` entfernt:** Die Komponente war nirgends eingebunden.
  - Der einzige Test darauf prüfte, dass die Szenen aus der Spielerprojektion kommen. Diese Schutzprüfung zeigt jetzt auf den lebenden Nachfolger `command-player-session.tsx`: `/api/session-scenes` ja, `/api/command-center` nein.
  - Die zwei Detailprüfungen zur toten Komponente (`run.status`, `result.key`) entfallen mit ihr.
- **Nicht entfernt:**
  - Seitenkomponenten (`export default`).
  - Die Tabellen in `db/schema.ts`: Schema, keine Änderung ohne Rücksprache.
  - Rund 300 Exporte, die nur innerhalb ihrer eigenen Datei genutzt werden. Hier wäre nur das Wort `export` überflüssig, das spart nichts.

## 7. Alte Temp-Testdatenbanken gelöscht
- 107 Ordner `%TEMP%\cvk-phase-c-tests-*` aus früheren Integrationsläufen gelöscht. Sie enthielten nur lokale Miniflare-Speicher und `wrangler.log`.
- Die Speicher der Läufe dieser Runde sind ebenfalls entfernt.

## Abnahme Runde 3 (beobachtet)

| Prüfung | Ergebnis |
| --- | --- |
| `npm run typecheck`, `tsc --noUnusedLocals` | 0 |
| `npm run lint` | 0 Fehler, 0 Warnungen |
| `npm test` | 139 Dateien, 929/929 |
| `npm run test:integration` (inkl. Build) | Build grün; die Integration brach lokal zweimal mit `ECONNRESET` zum lokalen Worker ab (nach ~2.010 bzw. 456 Prüfungen, an verschiedenen Stellen, keine fehlgeschlagene Prüfung, kein Absturzhinweis im Protokoll; parallel liefen Codex und zwei Playwright-Server). Maßgeblich ist der CI-Lauf auf PR #130 für diesen Stand. |
| CI PR #130 (Stand `3a28ee6`) | alle Schritte grün |

## Zahlen Endstand Runde 3

Quellcode ohne Tests, gleiche Messung wie oben.

| Messgröße | vorher (`fc7b340`) | Endstand | Ersparnis |
| --- | --- | --- | --- |
| Dateien | 758 | 682 | −76 (−10,0 %) |
| Zeilen | 69.024 | 61.257 | −7.767 (−11,3 %) |
| Bytes | 5.438.218 | 5.089.630 | −348.588 (−6,4 %) |
| npm-Abhängigkeiten | 31 | 20 | −11 |

Die Lockfiles sind zusätzlich um 1.334 Zeilen kürzer. Das JS-Bundle für Spieler bleibt praktisch gleich, weil der entfernte Code nicht eingebunden war.

## Offen nach Runde 3

1. **Klassische Vorbereitungsansicht** (`story-workspace.tsx`): ablösen oder behalten? Produktentscheidung.
2. **Skill-Fassung** in der Plugin-Verwaltung einspielen: `docs/vorschlag-skill-chroniplay-arbeitsregeln.md`.
3. **Erkenntnis-Karten** der Weltansicht mit Demo-Daten sichtbar prüfen. Optional, denn der Code ist unverändert verschoben.
4. **Rund 23 Doku-Verweise** auf den archivierten Pfad `prototypes/spieltisch-2`. Nur kosmetisch, in historischen Übergaben.

---

# Runde 4: klassische Vorbereitungsansicht abgelöst

Auftrag Pano: „Ja, ablösen“.

**Branch:** `claude/klassische-vorbereitung`, aufgesetzt auf `main` @ `36f5854` (Squash-Merge von #131).
- Entwickelt und getestet wurde auf `claude/klassische-vorbereitung-abloesen` mit der Basis `1bf1f38`.
- `36f5854` hat denselben Dateistand wie `1bf1f38`. Deshalb wurden die vier Commits unverändert übernommen; dass das Ergebnis denselben Dateistand hat wie der getestete Branch, wurde geprüft.
- Der alte Branch auf GitHub kann gelöscht werden.

## Bestandsaufnahme vor dem Löschen

Erfasst wurden alle Aktionen und Felder, die nur die klassische Ansicht (`story-workspace.tsx`) bot. Jede Lücke ist zuerst im Storyboard geschlossen worden (Commit `0361d9b`, die klassische Ansicht war da noch vorhanden):

| nur klassisch | jetzt im Storyboard |
| --- | --- |
| EP-Abrechnung und Engagement-EP | `xp-access.tsx`, Chronik-Ebene, eingeklappt wie bisher |
| Buch: Kurzbeschreibung und sechs Abschnitte (Geschichte, Roter Faden, Geheimnisse, Hinweise, Mögliche Folgen, SL-Notizen) | Buch-Akte `storyboard-book-file.tsx`, Buch-Ebene, eingeklappt. Gleiche Labels, gleiche Speicherform (`cvk-rich-v1`), versionsgeschützt |
| Buch: Originalakten verknüpfen, Stand ändern | Buch-Akte |
| Buch archivieren | Buch-Akte |
| Spielabend archivieren | ⋯-Menü des Abends |
| Archivierte Bücher, Abende und Szenen anzeigen, wiederherstellen, endgültig löschen | Archiv auf der Chronik (`storyboard-archive.tsx`). Löschen nur nach Bestätigung, mit dem bisherigen Wortlaut |
| Zentrale Orte des Abends | Abend-Ebene unter „Für diesen Abend geplant“ |

**Bewusst nicht übernommen:**
- Favorit und Angeheftet sowie Filter und Suche der alten Aktenliste. Die Daten bleiben gespeichert, das Storyboard zeigt sie nicht.
- Der 4-Schritte-Leitfaden für Abende und der 8-Schritte-Leitfaden für Szenen. Das Storyboard hat eine eigene Führung und die Szenen-Werkstatt.

## Entfernt (Commit `1acb482`)

- `story-workspace.tsx` (988 Zeilen) und der Umschalter in `command-center.tsx`. Alte Links mit `?ansicht=klassisch` öffnen das Storyboard.
- Im Storyboard der Menüpunkt „Klassische Ansicht“ und der Link „Klassische Vorbereitungsansicht öffnen“.
- Mit verwaist und entfernt:
  - `preparation-guide.tsx`
  - `SessionOverview`, `SessionList`
  - `sessionGuideSteps`, `sessionStep`, `sceneStep`
  - die CSS-Regeln `.classic` und `.classicScene`
- **Bleiben:**
  - alle Server-APIs
  - `story-workspace.module.css`, weil acht Module sie nutzen
  - `work:story`, `--story-workspace` und `Start-StoryWorkspace.cmd`, weil sie nur eine lokale Umgebung starten
  - „Klassisches Material bearbeiten“ in der Szenen-Werkstatt, denn das führt in den Materialbereich, nicht in die alte Ansicht

## Dabei gefundene und behobene Fehler

Alle drei gab es schon vor dieser Runde.

1. **„Zurück“ während des Ladens der nächsten Szene.** Die Adresse blieb auf Szene B, geöffnet und bearbeitet wurde aber Szene A. Aktionen wie „Aus dem Spielabend nehmen“ trafen dadurch die falsche Szene.
   - Lokal reproduziert: 5 von 5.
   - Behebung: Das Storyboard vergleicht jetzt mit der zuletzt angeforderten Szene und verwirft verspätete Antworten. Danach: 0 von 5.
   - Im Rundgang gibt es dafür eine Schutzprüfung.
2. **Buch-Ebene auf dem Handy.** Die Storyboard-Spalte wuchs auf die Breite des breitesten Inhalts: 417 statt 351 px bei 375 px Bildschirmbreite, Inhalte wurden abgeschnitten. Behebung: `.board{grid-template-columns:minmax(0,1fr)}`.
3. **Handlungsstrang-Kopf.** „Handlungsstränge in diesem Buch“ ragte bei 390 px 22 px über den Rand. Der Kopf bricht jetzt um, und die Spalte bleibt im Kasten.

## Browsertests der CI (Commit `22274d5`)

Die CI-Schritte „Browser · Rundgang SL“ liefen bisher nur über die klassische Ansicht (`story-browser-smoke.mjs`, `preparation-guide-browser.mjs`). Beide sind ersetzt durch **`tests/storyboard-browser-smoke.mjs`**:

- **Ablauf:** Module → EP-Abrechnung → alter Link → neues Buch mit Titel → Buch-Akte (Kurzbeschreibung, Geheimnisse als HTML) → neuer Abend (Titel, Kurzüberblick, Stand, zentrale Orte) → zwei Szenen über die Ideenkarte → Reihenfolge → Szene öffnen und blättern → Zurück/Vor samt Schutzprüfung → Szene aus dem Abend nehmen (Inhalt bleibt, landet in der Ideenablage).
- **Ausspielung:** Die Vorbereitung startet keinen Lauf und gibt nichts frei.
- **Breiten:** 1440 px, CSS-Zoom 125 % und 390 px auf Chronik, Buch, Abend und Szene.
- **Zugriff:** Gäste und Spieler haben keinen Zugriff auf Abend, Szene und Buch, die Spielerprojektion ohne Vorbereitungsinhalte.
- **Archiv:** Abend archivieren → Archiv → Löschen abbrechen → wiederherstellen → erneut archivieren → endgültig löschen.

**Lokal mit Edge gegen `--spieltisch-release`:** zweimal hintereinander bestanden. Playwright 1.58.2 lag dabei in einem Scratch-Ordner, eingebunden über `CVK_PLAYWRIGHT_MODULE`; das Repo ist unverändert.

**Entfallene Prüfungen**, weil sie an der klassischen Ansicht hingen:
- 8-Schritte-Leitfaden mit „Speichern & weiter“, Fehlermeldung bei leerem Titel, Rücksprung „Speichern & zum Spielabend“, Deep-Link `section=` und `returnGuide`.
- Kopfleisten-Dialoge „Wechseln“ und „Aktenaktionen“ samt Fokusrückgabe unter CPU-Drosselung.
- Galerie-Einfügen in die Erzählung, NPC-Auswahl-Dialog im Leitfaden.
- Zustellung einer persönlichen Botschaft über den Visionen-Schritt.
- Textgrenze von 20.000 Zeichen und Konfliktschutz des lokalen Entwurfs im Leitfaden.
- Favorit-Schalter.
- Vollbild-Editor und HTML-Vorschau der alten Szenenmaske.

Für einige dieser Abläufe gibt es eigene Browsertests (`scene-whispers-browser.mjs`, `table-materials-browser.mjs`), die aber nicht in der CI laufen.

## Prüfungen (beobachtet, Stand `22274d5`)

| Prüfung | Ergebnis |
| --- | --- |
| `npm run typecheck`, `tsc --noUnusedLocals` | 0 |
| `npm run lint` | 0 Fehler, 0 Warnungen |
| `npm test` | 929/929 |
| `npm run build` | grün |
| `tests/storyboard-browser-smoke.mjs` (Edge, lokal) | 2× bestanden |
| Browserprüfung von Hand (eingebauter Browser) | EP-Pult, Buch-Akte (Speichern im alten Format, Neuladen), Buch, Abend und Szene archivieren und wiederherstellen, endgültig löschen, zentrale Orte setzen und lösen, Handy 375 px |
| `npm run test:integration` (inkl. Build, allein gelaufen) | 2.788 Integrationsprüfungen + 46 Rollen-/Migrationsprüfungen bestanden, darunter die 33 Prüfungen der Rollen-Matrix |

**Quellcode:** 61.257 → 60.387 Zeilen (−870). Gegenüber `fc7b340` damit insgesamt −8.637 Zeilen (−12,5 %).

## Prüfgrenzen
- Nur Windows mit Edge, kein echtes Mobilgerät. Die 390 px sind Emulation.
- Den CI-Lauf auf Linux mit Chromium ersetzt das nicht.
- Testdaten lagen nur in lokalen synthetischen Speichern. `.local-test/storyboard` und die Temp-Speicher dieser Läufe sind gelöscht.
