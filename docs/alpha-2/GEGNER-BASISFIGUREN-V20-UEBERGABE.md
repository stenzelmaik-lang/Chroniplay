# Gegner-Basisfiguren nach V20 (Katalog „v20-1“)

Stand: 05.12.2026 · Branch `claude/project-thread-9mhspl` · Basis `972ad72` (main) · Auftrag: Pano im Projekt-Thread „Gegner-Basisfiguren ausbauen“

## Was sich ändert

- **Katalog von 30 auf 65 Figuren**, in **10 Gruppen** statt 5: Sicherheit & Ordnung, Zivilisten, Kriminelle & Banden, **Jäger & Ermittler**, Tiere, **Schwärme & Meuten**, **Ghule & Diener**, **Vampire**, **Erscheinungen & Geister**, **Werwesen & Fremdes**. Die alte Gruppe „Übernatürliche“ ist auf Ghule und Vampire aufgeteilt.
- **35 neue Gegner**, je Gruppe von leicht bis extrem: u. a. Kultanhänger, okkulter Gelehrter, Bundesagent, SEK-Beamter, Inquisitor, Glaubensstreiter; Fledermaus, Hauskatze, Giftschlange, Wildschwein, Bär; Insekten-, Ratten-, Fledermausschwarm, Wolfsrudel; Ghul-Kampfhund, Revenant, Kriegsghul; Frisch Erschaffener, Anarchen-Schläger, Verborgener Späher, Assassine, Sabbat-Templer, Ahn; Ruheloser Toter, Poltergeist, Besessener, Hassgeist, Alte Seele; Feenwesen, Kultmagier, Gefallener, junger Werwolf, Werwolf-Veteran, uralter Gestaltwandler.
- **Gefahr der Basisfigur** (1–5 Punkte, leicht bis extrem) steht hinter jedem Namen; in jeder Gruppe ist nach Gefahr sortiert. Die bisherigen fünf Stufen bleiben und machen die gewählte Figur zusätzlich leichter oder schwerer.
- **Vorschau vor dem Hinzufügen** (Vorbereitung und Live-Regie): Gefahr, Wesen, Gesundheitsstufen, Aufsaugen, Initiative, Willenskraft, Blut bzw. Leidenschaft/Gnosis/Quintessenz/Glamour/Glaube, Kräfte, Schnellaktionen mit Pool und Schaden, Sonderregeln, Quelle.
- **V20-Regeln, die bisher fehlten:**
  - eigene **Gesundheitsleiste je Wesen** (Ratte 3 Stufen + Tod, Bär 10, Wolf 6, Schwärme ohne Wundabzug bis „Zerstreut“); der Server prüft die Länge der jeweiligen Leiste statt fest 7.
  - **Schaden je Schnellaktion** (Waffentabelle V20 S. 280, Tierangriffe aus dem Bestiarium), Potenz als automatische Erfolge.
  - **Aufsaugen je Wesen** (Sterbliche nur Wucht, Vampire auch tödlich, Seelenstärke gegen schweren Schaden, Werwesen alles, Geister/Schwärme gar nicht) und **Rüstung** mit Geschick-Abzug.
  - **Initiative** (Geschick + Geistesschärfe, Schwärme fester Wert).
  - **Feste Pools** für Schwarmschaden, Wahren Glauben, Willenskraft-Kräfte und Werwolf-Kriegsgestalt.

## V20-Prüfung (Ergebnis)

Geprüft gegen das V20-Grundregelwerk (englische Ausgabe, im lokalen Projektordner „10 - Regeln und Spielhilfen“). Übernommen wurden nur Zahlen; alle Beschreibungen sind eigene Texte. Jede Figur trägt `check` (`v20`, `v20-ableitung`, `v20-massstab`) und `basis` (Seitenangabe).

Korrigiert gegenüber „entwurf-1“:
- **Tiere** auf die Bestiariumswerte (S. 388–391): Haushund, Wachhund, Wolf, Ratte, Rabe, Großes Raubtier (jetzt Tiger-Werte) hatten zu hohe oder falsche Werte (z. B. Wolf Willenskraft 5 → 3, Ratte Widerstand 1 → 3, Wachhund Körperkraft 3 → 4).
- **Ghule**: Blutvorrat 5/6/8 → 2/2/3 (V20 S. 498–500: Ghule fassen 2 Punkte, mehr erst mit Jahrhunderten). Potenz 1 ergänzt.
- **Vampire**: Blutvorrat nach Generationstabelle S. 270 bestätigt (13. Gen 10, 11. Gen 12), Disziplinen ergänzt.
- **Erfahrener Schläger** an den V20-Vollstrecker (S. 377) angelehnt.
- Alltagsfiguren (Sicherheit, Zivilisten, Kriminelle) sind eigene Figuren; ihre Werte liegen in den V20-Spannen und blieben weitgehend gleich.

**Befund außerhalb dieses Auftrags (nicht geändert):** `domain/character-vitals.ts` führt für die 7. Generation 5 Blutpunkte pro Runde, V20 S. 270 nennt 4. Betrifft Charakterbögen; gesondert entscheiden.

## Verträglichkeit

- Alle 30 bisherigen IDs bleiben gültig (vorbereitete Szenen, gespeicherte Gegnervorlagen, Bildverknüpfungen).
- Bereits eingesetzte Live-Figuren behalten ihren Werte-Schnappschuss; fehlt darin die neue Gesundheitsleiste, gilt die menschliche (7 Stufen).
- Gespeicherte Gegnervorlagen rechnen Pools, Schaden, Aufsaugen und Initiative aus ihren eigenen Werten neu.
- Keine Migration, keine neue Route, keine neue Abhängigkeit.

## Prüfungen

- `pnpm run typecheck`: ohne Fehler.
- `pnpm run lint`: 0 Fehler, 0 Warnungen.
- `pnpm test`: 992/992 (neu in `tests/standard-figures.test.mjs`: Katalog 65/10/325, Sortierung nach Gefahr, alte IDs, V20-Stichproben Wolf/Bär/Rudel/Generation/Ghulblut/Waffen, Aufsaugen, eigene Gesundheitsleisten).
- `pnpm run build`: erfolgreich.
- Integration (`test:integration:run`, isolierte lokale D1): vollständiger Lauf grün, 3068 PASS-Zeilen, 0 FAIL, Exit 0 (einschließlich Rollen-Matrix). Darin neu: Gesundheit wird gegen die eigene Leiste geprüft (Ratte 4 Felder). Die Prüfung „FIGURES statblock … marked as draft“ erwartete den alten Status `entwurf` und prüft jetzt `v20`, Gesundheitsleiste und Aufsaugen.
- Sichtprüfung: Vorschau-Komponente isoliert im Browser gerendert (Vampir, Tier, Geist, Werwolf), keine Laufzeitfehler. Nicht geprüft: echtes Gerät, Live-Regie mit echter Sitzung.

## Offen

- Bilder: Anfrage an D.I.T.O. liegt lokal als `2da15a56d710-r1.plan.md` im Planabgleich-Ordner (Bilderwunsch-Liste mit allen 65 Figuren).
- Werte über 5 (Ahn der 7. Generation, Werwolf-Kriegsgestalt) sind bewusst nicht als Attribute abgebildet; Kriegsgestalt-Angriffe sind als feste Pools eingerechnet, für einen Ahn mit 6er-Werten eine eigene Vorlage anlegen.
- Nicht getan: kein Push auf `main`, kein Deployment, keine Produktionsdaten.

## Hausregel: Blut pro Runde der 7. Generation

ChroniPlay erlaubt der 7. Generation bewusst 5 Blutpunkte pro Runde (`domain/character-vitals.ts`, eingeführt mit W10-Hybrid C1/E05-A, Live-Nachweis zu #63). Das V20-Grundregelwerk nennt 4. Die Abweichung ist eine Hausregel und bleibt so; Blutvorrat (20) und individuelle Overrides sind unverändert. Dieser PR ändert daran nichts.

## Bilder der Gegnerfiguren (06.12.2026)

Je Figuren-ID zwei Bilder im privaten Mediensystem der Kampagne (R2 + Tabelle `files`, Sichtbarkeit „SL-intern“, Galeriebereich „Gegnerfiguren“, Schlüssel `users/<SL>/figuren/<id>`). Die Zuordnung nutzt die bestehende Liste `standard-figure-assets:<Kampagne>` in `settings` (keine Migration):

- **Halbkörper** (Rolle `portrait`): nur für die SL, als Vorschau in Vorbereitung (Szene → Beteiligte → Namenlose Figuren) und Regie (Auswahl und Figurenkarte).
- **Ganzkörper** (Rolle `fullbody`, Kennzeichen `catalog`): Tischbild. Eine eingesetzte Figur ohne eigenes Bild nutzt es; Spieler sehen es erst, wenn die SL die Figur mit „Auftreten lassen“ an den Tisch spielt. „Abtreten“ nimmt Figur und Bild wieder weg.
- Bestehende Zuordnungen bleiben: Ein in der Vorbereitung oder Regie gewähltes eigenes Bild hat Vorrang. Bilder, die die SL früher nur „für diese Figurenart gemerkt“ hat, werden nicht automatisch Tischbild.
- Einspielen: Galerie → Gegnerfiguren → „Halbkörper“ bzw. „Ganzkörper“, mehrere Dateien auf einmal, Dateiname = Figuren-ID (z. B. `animal_wolf.webp`). Nur SL (`POST /api/figure-images`, Spieler 403, nicht angemeldet 401). Das gleiche Bild noch einmal ändert nichts; ein neues ersetzt die Verknüpfung, die alte Datei bleibt in der Galerie.
- Die Bilddateien selbst liegen nicht im Repository.

Prüfungen: `tests/standard-figure-images.test.mjs`, Abschnitt „FIGURE IMAGES“ in `tests/live-figures-integration.mjs`, Rollen-Matrix, Browser-Abnahme `tests/gegnerbilder-browser.mjs` (Fixture `--regie`, Port 8923; echte Bilder mit `CVK_FIGURE_IMAGES=<privater Ordner>`, sonst synthetische PNGs).
