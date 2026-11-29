# Übergabe 29.11.2026: Slimmen, Bugfixes, fehlende Tests

- **Auftraggeber:** Pano
- **Ausgeführt von:** Claude Code
- **Branch:** `claude/slim-bugfix-2026-11-29` (lokal, nicht gepusht)
- **Basis:** `main` @ `fc7b340` (Release-Nachweis 2.8.2)

## Commits

| Commit | Inhalt |
| --- | --- |
| `0271178` | Phase 1: Würfeltest plattformunabhängig, ungenutzte Variablen, leere catch-Blöcke begründet |
| `1aa89d2` | Phase 2: 29 ungenutzte Module entfernt, Fehlerabbildung der Routen zusammengeführt, Schutztest |
| `9c558c8` | Phase 3: alle 142 Testdateien in `pnpm test`, Testzahlen in `docs/PROJECT_STATUS.md` |
| `455958c` | Phase 2b: weitere 29 nie importierte shadcn-Bausteine und `hooks/use-mobile.ts` entfernt |
| (dieser) | Übergabe |

## Ergebnis in Zahlen

Gemessen wurde versionierter Quellcode ohne Tests: `app`, `server`, `domain`, `components`, `lib`, `hooks`, `prototypes`, `db` und `middleware.ts`, jeweils `.ts`, `.tsx`, `.js`, `.mjs` und `.css`.

| Messgröße | vorher (`fc7b340`) | nachher | Ersparnis |
| --- | --- | --- | --- |
| Dateien | 758 | 700 | −58 (−7,7 %) |
| Zeilen | 69.024 | 62.330 | −6.694 (−9,7 %) |
| Bytes | 5.438.218 | 5.229.526 | −208.692 (−3,8 %) |
| `components/ui` | 61 Dateien | 8 Dateien | −53 |

Gesamtdiff gegenüber `fc7b340` ohne diese Übergabe: 81 Dateien, 83 Zeilen hinzugefügt, 6.741 Zeilen entfernt.

**Einordnung:** Die entfernten Dateien wurden nirgends importiert und waren deshalb nie im ausgelieferten JavaScript-Bundle. Das Repo ist kleiner und übersichtlicher, das JS-Bundle bleibt unverändert. Das CSS kann minimal schrumpfen, weil Tailwind die entfernten Dateien nicht mehr nach Klassen durchsucht. Das wurde nicht gemessen. Es wurde keine Datei nur aufgeteilt und dann als Ersparnis gezählt.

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

## Abnahme mit beobachtetem Ergebnis (Stand `455958c`)

| Prüfung | vorher | nachher |
| --- | --- | --- |
| `npm run typecheck` | 0 Fehler | 0 Fehler |
| `tsc --noUnusedLocals --noUnusedParameters` | 7 | 0 |
| Alle Tests (`find tests prototypes -name '*.test.mjs'`) | 141 Dateien, 952/952 | 142 Dateien, 955/955 |
| `npm test` | 108 Dateien | 142 Dateien, 955/955 |
| ESLint gesamt | 12 Fehler, 19 Warnungen | 12 Fehler (alle Prototyp), 16 Warnungen |
| `npm run build` | läuft durch | läuft durch |

Die drei zusätzlichen Tests stammen aus `tests/route-error-mapping.test.mjs`. Drei Warnungen sind weg (`MousePointer2`, `DicePresentation`, `room`), per Diff der ESLint-Ausgabe bestätigt.

## Prüfgrenzen

- Nur Windows, Node 26.13.1. Die CI und `engines` nutzen Node 22.13 bzw. 22.16. Ein Node 22 war lokal nicht vorhanden. Der erste CI-Lauf dieses PRs ist also der erste Lauf der 34 ergänzten Testdateien unter Node 22 und Linux.
  - Zur Risikominderung statisch geprüft:
    - **Importgraph:** Der Importgraph der 34 Dateien (116 Module) nutzt nur deklarierte Pakete (`three`, `@dimforge/rapier3d-compat`, `zod`, `parse5`). Das ist wichtig für pnpm, das keine undeklarierten Pakete auflöst.
    - **Groß- und Kleinschreibung:** Alle relativen Pfade stimmen exakt mit `git ls-files` überein, also kein Problem unter Linux.
    - **Plattform:** Kein `'\\'`, `win32` oder `process.platform` in den Testdateien.
    - **`node:sqlite`:** Läuft bereits mit `foundation.test.mjs` und `account-access.test.mjs` in der CI auf Node 22.16.
- Installation mit `npm ci` statt `pnpm install --frozen-lockfile`. Die Lockfiles sind unverändert, da keine Abhängigkeit geändert wurde.
- Keine Browserprüfung, kein Mobilgerät, keine Integrationsläufe (`tests/*-integration.mjs`, `tests/*-browser.mjs`). Die entfernten Dateien waren nie importiert, typecheck und build bestätigen das.
- Prototypen nicht funktional geprüft, nur ihre Unit-Tests.
- Die Zugriffsprüfung ist ein Code-Review der Routen und Service-Einstiege, kein Penetrationstest.

## Offene Punkte und Vorschläge (nicht umgesetzt)

1. **11 npm-Abhängigkeiten werden nirgends mehr importiert:**
   - `@base-ui/react`, `@hookform/resolvers`, `@shadcn/react`, `cmdk`, `date-fns`
   - `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-hook-form`, `recharts`, `vaul`

   Gegengeprüft mit einer Suche nach dem Paketnamen im ganzen Repo, auch CSS, Konfiguration und `components.json` (ohne Lockfiles und Doku): kein Treffer.

   Vorschlag: entfernen, mit beiden Lockfiles. Das ändert die Abhängigkeiten, deshalb nur nach Rücksprache.
2. **Prototyp `prototypes/spieltisch-2`** (34 Dateien): enthält alle 12 ESLint-Fehler und die doppelte `dice-effect.tsx`.
   - Die CI nutzt daraus `w10-rules.test.mjs` und `shared-dice.test.mjs`.
   - Vorschlag: entweder die noch gebrauchten Regeln und Tests nach `domain/` bzw. `tests/` übernehmen und den Prototyp archivieren, oder ihn bewusst behalten und in ESLint ausnehmen.
3. **CI-Vorschlag** (nicht umgesetzt):
   - Durch Phase 3 laufen alle Unit-Tests schon über `pnpm test`.
   - Zusätzlich sinnvoll:
     - `eslint .` ganz statt der Dateiliste, nach Klärung von Punkt 2
     - einen Schritt `tsc --noUnusedLocals --noUnusedParameters`
   - Der Windows-Job für `shared-dice` kann bleiben. Er prüft weiterhin echte Windows-Pfade.
4. **`table-materials`** (POST und DELETE) hat keine SL-Prüfung, ist aber streng an den Eigentümer gebunden (`owner_id = a.id`, `visibility = 'private'`).
   - Ein Spieler kann sich damit eigene private Vorbereitungen anlegen.
   - Es ist kein Datenleck, aber bitte bestätigen, ob das gewollt ist.
5. **Große Dateien:** `storyboard.tsx`, `story-workspace.tsx`, `world-experience.tsx` und `workspace.tsx` nur zusammen mit einer Browserprüfung aufteilen.
6. **Doku-Drift:**
   - Der Skill `chroniplay-arbeitsregeln` nennt `project-ci.yml` und 66/34 Testdateien.
   - Die Wurzel enthält Altlasten: `PHASE2A-*`, `CLOUDFLARE_PR_PREVIEW_ISOLATION_REVIEW.md` und sechs `Start-*.cmd/.ps1`.
   - Vorschlag: aufräumen bzw. nach `docs/` verschieben.
7. **Geheimnistests für Spieler-Routen:** Für die elf in Phase 1, Punkt 7 genannten Routen gezielt Tests für Spieler, SL und nicht angemeldet ergänzen. Danach die übrigen Routen auf ausdrückliche Prüfung der Schwärzung durchgehen.
8. **Toter CSS-Code:** In `app/globals.css` gibt es noch `[data-sidebar]`-Regeln. Seit `sidebar.tsx` entfernt ist, greifen sie ins Leere.
9. **Ungenutzte Exporte** innerhalb genutzter Module wurden nicht systematisch untersucht. Dafür wäre ein Werkzeug wie `knip` nötig, also eine neue Abhängigkeit.

## Ausdrücklich nicht getan

Kein Push, kein Tag, kein Deploy (`wrangler`), keine Migration, keine Remote-D1-Befehle, keine Daten-, Konten-, Medien- oder Freigabeänderung. `recovery/`, `drizzle/`, `db/schema.ts` und beide Lockfiles sind unverändert. Keine neue Abhängigkeit.
