# Übergabe: Live-Regie als Reaktionspult mit Wechselkarten (05.12.2026)

## Auftrag
Die Live-Regie wird vom Werkzeug-Menü zum **Reaktionspult**. Die Spielleitung soll erzählen, Vorbereitetes ausspielen,
Proben geben, Blut und Schaden ändern, NPCs und Gegner führen, Pager senden und Informationen blitzschnell finden, ohne
sich durch Menüs zu klicken. Alles, was die Szenen-Werkbank vorbereitet (acht goldene Bereiche plus Interaktionen,
Erzählung mit Regiehinweisen, Ausgänge, Notizen), ist in der Regie steuerbar. Der Eigentümer hat die Entwürfe
`6-reaktionspult-voll`, `7a-wechselkarte-erzaehlung` und `7b-wechselkarte-dialoge` freigegeben („Hau das raus, mach das live“).

- Branch: `claude/reaktionspult-1796500`
- Basis: PR #157 (`claude/live-regie-neu-1796484746`, d4f61c4), zusammengeführt mit `origin/main` 5e6dafe (inkl. #156, #158)
- Ersetzt PR #157 (dessen Drei-Zonen-Aufbau und Live-Streifen sind hier enthalten und weitergebaut).

## Aufbau
| Bereich | Inhalt |
|---|---|
| Kopfzeile | Abend-Schublade, Zeitleiste der Szenen, Hauptort, „Szene starten“ / „Läuft am Tisch“, Szenenwahl, Suche („/“), Vorbereitung bearbeiten, Tastenhilfe |
| Live-Streifen | alles, was gerade am Tisch liegt, mit Zurücknehmen (unverändert aus #157) |
| Links: Wechselkarten (Tasten 1–4) | **Erzählung** (Vorlesetext in Buchschrift, Abschnitte mit „Hier lese ich gerade“, Freigabe), **Dialoge** (Figur wählen, Sätze aus `cast.dialogue` als abhakbare Zeilen, Rolle: weiß/verbirgt/reagiert …), **Wenn …** (Interaktionskarten mit Sprüngen zu Material, Probe, Erkenntnis, Ereignis), **Führung** (Geheimnisse, Atmosphäre-Text, Orte & Meilensteine) |
| Mitte: Am Tisch | Spielerkarten (Blut/Willenskraft ±, Schaden/Heilen, Probe, Bogen, Inventar, Pager, Vision), Beteiligte (Auftreten/Abtreten, Dialog, Werte & Würfel, Übergaben), Gegner; darunter Erkenntnisse („entdeckt von“) und Ereignisse (Auslösen/Verschieben/Überspringen/Verwerfen, Timer) |
| Werkzeug-Ebene | öffnet sich über der Mitte (Alt+M/N/P/S/W/C) mit allen bisherigen Werkzeugen und Filtern; Esc schließt |
| Rechts: Ausspielen | Bereit-Liste (Material nach Verwendung, Proben, Visionen & Briefe, Pager mit Empfängerwahl direkt am ▶), Atmosphäre (Stimmungen, Effekte, Musik), Spontan (Pager, Material, Figur, Probe, Bühnenbild, Notiz für den Abend), alle Werkzeuge |

Farbsprache: Gold = auswählen, Glut-Orange = für Spieler sichtbar/live, Schiefer = nur SL. Unter 1360 px zwei Spalten,
unter 900 px eine Zone mit Umschalter Führen/Tisch/Ausspielen.

## Geänderte Dateien
- `domain/regie-studio.ts`: Wechselkarten, Werkzeuggruppen mit Kürzeln, Zielauflösung, Dialogzeilen, Suche (umlautfest).
- `domain/scene-possibilities.ts`: `regiePossibilities` (Erkenntnisse, Interaktionskarten, Ereignisse strukturiert für die Regie).
- `server/live-stage.ts`: Regie-Kontext (nur SL) zusätzlich mit `freeTexts`, `possibilitiesData` und `play` (Buch und Durchlauf der Szene in diesem Abend). Keine neue Route, keine Migration.
- `app/spielbereich/modules/spieltisch/regie-studio.tsx` + `.module.css`: neues Pult-Layout, Tasten, Werkzeug-Ebene.
- `app/spielbereich/modules/spieltisch/regie-pult.tsx` + `.module.css` (neu): Zeitleiste, Ort, Suche, Spieler-/NPC-/Gegnerkarten, Erkenntnisse, Ereignisse, Dialogkarte, Wenn-Karten, Bereit-Liste, Atmosphäre, Spontan.
- `regie-window.tsx` (+ css): verdrahtet alles, Ereignis-/Notiz-Momente über `/api/command-center/moments`, Erkenntnis entdecken über `/api/knowledge` (wenn Hinweisakte verknüpft), Material-Schnellausspielen.
- `regie-workshop.tsx`, `regie-players.tsx`, `delivery-desk.tsx`, `types.ts`: kleine Anker und Lesemarke.
- Tests: `tests/regie-studio.test.mjs` und `tests/regie-studio-browser.mjs` neu geschrieben; Regie-Schritte angepasst in
  ambiente, ge-02, live-deliveries, regie-guide, regie-workshop, regie-zweitfenster, scene-whispers, table-materials,
  ultio-audio, ultio-pager, ultio-pager-fixes, zustandswerte-runde.

Rechte, Freigaben und Datenmodell bleiben unverändert: jede Aktion läuft über die bestehenden SL-Befehle und -Routen.

## Prüfungen (beobachtet, 05.12.2026, Cloud-Container, Chromium)
- `pnpm run typecheck`: grün. `pnpm run lint`: 0 Fehler, 0 Warnungen. `pnpm test`: 980/980. `pnpm run build`: grün.
- Browser gegen isolierte synthetische Instanzen (SL, Spieler A, Spieler B):
  regie-studio 16/16, regie-guide 7/7, regie-workshop 6/6, regie-zweitfenster 17/17, ultio-pager 14/14,
  ultio-pager-fixes 17/17, ambiente 11/11, ge-02 15/15, ultio-audio 12/12, live-deliveries 27/27, zustandswerte-runde 11/11.
- Der Regie-Haupttest prüft u. a.: Material nur an die gewählte Person (A sieht es, B nicht), Pager-Empfängergrenze,
  Ereignis-Protokoll und Timer, „entdeckt von“, Spieler bekommen 403 auf die Momente und sehen weder Regie noch Geheimtext,
  Blut serverseitig geändert, Lesestelle und Karte bleiben nach Neuladen, 1024/834/390/320 px ohne Seitenüberlauf.
- Server-Integration (`test:integration:run`): 2.947 Prüfungen plus 46 Rollenprüfungen grün.

## Grenzen und Offenes
- `scene-whispers-browser` angepasst, aber nicht gelaufen: es gibt kein Skript, das seine Fixture erzeugt.
- `table-materials-browser` scheitert vor dem Regie-Schritt in der Galerie des Command Centers (Bilder laden nicht) – nicht Teil dieser Änderung, nicht auf main gegengeprüft.
- Weiter rot wie auf main: material-3, live-befund, regie-material-access, regie-nachbesserung, live-regie-layout (veraltet).
- Ereignis-Timer nur in der Regie sichtbar (`timerVisible` noch nicht am Spielertisch).
- Erkenntnisse ohne verknüpfte Hinweisakte werden nur als Notiz im Abendprotokoll vermerkt.
- Ereignisse und Erkenntnisse brauchen eine gestartete Szene (Durchlauf im Abend).
- Proben aus der Bereit-Liste öffnen das Proben-Werkzeug, statt sofort auszugeben.
- Materialeinsätze stehen noch nicht als Marken im Vorlesetext; `cardNote` der Beteiligten noch nicht bei Spielern.
- Erzählung freigeben für eine noch nicht laufende Szene startet sie (wie bisher) und beendet dabei laufende Musik.
- Kein echtes SL-Konto, kein echtes Mobilgerät, kein Edge/Safari geprüft.

## Ausdrücklich nicht getan
Kein Push auf main, kein Merge, kein Tag, kein Deployment, keine Produktionsdaten. Der Live-Gang läuft nach Freigabe des
Merges über den bekannten Deploy-Weg (Koordination).
