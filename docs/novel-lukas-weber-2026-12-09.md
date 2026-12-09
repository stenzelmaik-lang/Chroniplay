# Visual Novel „Die Jagd nach Lukas Weber“ – Übergabe (09.12.2026, Run 1 + Paket 05)

Branch `claude/project-thread-jfo7b2`, Basis `07a571c` (2.9.3). **Nicht live, kein Deploy, keine Migration.**

## Umfang
Intro „Die Saat des Zweifels“ (I01–I03) und Kapitel 1 „Der Ruf des Richters“ (K01–K11) bis Elara das Foto umdreht und die Spielerin ihr erstes Vorhaben wählt. Quellen: 11 SPIELSKRIPT Regiefassung 04, 10 SPIELLOGIK, 13 BILDREGIE 04, 12 BILDMANIFEST.tsv.

## Bausteine
- `domain/novel/types.ts`, `domain/novel/engine.ts`: settingunabhängige Novel-Engine. Jeder Schritt hat eine Adresse; Aktionen mit veralteter Adresse ändern nichts (Doppelklick-Schutz). Würfe einmal pro Adresse gespeichert, beim Laden nicht neu gewürfelt. EP, Karten und Zustandswerte über ein Ledger je Spielstand nur einmal. Würfel über `domain/w10.ts` und `quest-engine.poolFor`, Schaden/Heilung über `applyVitals` (alle unverändert).
- `domain/novel/lukas-weber/`: drei Heldinnen mit Novel-Startwerten (`heroes.ts`), Skript (`script.ts`, ergänzte Zeilen mit `// ERGÄNZT`).
- `prototypes/lukas-weber-novel/`: Vorschau als Vite-Middleware. Skript, Würfel und Spielstände bleiben serverseitig; Bilder werden aus dem lokalen Ordner per SHA256 gegen das Manifest geprüft. Lukas-Steckbrief liefert 404, bis der Reveal im Spielstand erreicht ist.
- Hauptkampagne, Spielstände, Nachtgeschäfte: unberührt. Keine D1-Tabelle, keine Route im Worker.

## Start
```
pnpm install
LUKAS_NOVEL_ASSETS="<Ordner mit den Bildern>" pnpm run preview:lukas-weber   # http://127.0.0.1:5200
```
Ohne Variable wird der PC-Ordner `C:\Users\Stenz\Desktop\ChroniPlay Projekt\...` erwartet. Spielstände: `.local-test/lukas-weber-novel/saves/` (gitignored). `LUKAS_NOVEL_TESTWUERFEL=2,3` erzwingt Würfel nur für Prüfläufe.

## Prüfungen (beobachtet)
- `pnpm run test:novel`: 10/10 bestanden (auch in `pnpm test` eingetragen).
- `pnpm run typecheck`: sauber. ESLint auf neue Dateien: 0 Fehler, 0 Warnungen.
- Browser-Rundgang `tests/novel-lukas-weber-browser.mjs` Blöcke 1–3 (Desktop 1440×900, Handy 390×844, Tastatur, reduzierte Bewegung) ohne Befund; Block 2 zusätzlich mit festen Fehlwürfen.

## Prüfgrenzen
Kein echtes Mobilgerät (nur Emulation), kein Bildschirmleser. Bilder lagen nur im Container (nicht im Repo, Repo ist öffentlich).

## Abweichungen / offen
- Novel-Startwerte (V20-Erschaffung, 13. Gen.) sind Vorschlag, gegen Hausregeln prüfen. Lupe bei Elisa, Auspex 1 bei Romy als Novel-Start.
- Ergänzte Überschriften/Erzählzeilen (im Code markiert). Vorladungstext nur als Stichworte.
- Keine Tonspur. Speicherung nur lokal (JSON).

## Paket 05 (Commit a802ffb ff.)
Quelle: `15 Diorama und Spielvorschau` (REGIE-DIORAMA-05.md, SZENENASSETS-05.json, BILDMANIFEST-05.tsv, Musterbühne nur als Vorlage für Platzierung/Klickwege/Effekte). Texte bleiben aus Regiefassung 04, keine Musterdialoge, keine Musterwerte.
- Diorama mit fünf Ebenen (`stage.layers`: mid, props, front; `cast[].place`): Hardenberg sitzt hinter dem Schreibtisch mit Gast im Schatten, Nele hinter der Theke mit Telefon, Konstantin sitzt (Hand/Blick zur Tür erst an der Reaktion), Rhino hinter der Türkante, Schäfer hebt/legt Schlüssel, Silas zeigt und kniet nach der Grundspur neben der Spur, Elara sitzt hinter dem Tisch (Sichtkante = zugeschnittene Hintergrundplatte).
- Nahaufnahmen an den vorgesehenen Stellen (Glas, Glas+Karte, drei Briefe, Umschlag, Musik, Bandagen, Telefon, Schlüssel, Lichtkante); Hocker/Staub als eigene Nahbilder.
- Klickbar in der Szene und gleichwertig als Knopf: Schlüsselbund (K07), Hocker und Staubspur (K08), Foto (K11). Das Foto wird erst durch die Handlung „Foto umdrehen“ freigegeben (vorher liefert der Server 404).
- Schwerpunkt je Heldin (2 zur Wahl, im Bogen): wirkt als V20-Spezialisierung (Zehnen doppelt, `evaluateV20` aus w10-core) bei Detailwurf bzw. Ausweichen; fest, sobald ein Wurf ihn genutzt hat.
- Pause-Menü (P/Esc): Weiterspielen, Notizbuch, Inventar, Bogen, Spielstände, reduzierte Bewegung, Startbildschirm. Inventar als eigenes Fenster (I).
- Effekte (Enthüllung, Belohnung, Notizbuch, Untersuchen) als kurze Einblendung plus Vorlesetext; bei reduzierter Bewegung ohne Animation.
- Server prüft jetzt beide Manifeste: 137/137 Bilder ok.

### Prüfungen Paket 05
- `pnpm run test:novel`: 14/14 (neu: Foto erst beim Umdrehen, Silas-Pose nach Grundspur, Schwerpunkt-Regel und Sperre, Schlüssel-Hotspot).
- Typecheck sauber, ESLint 0/0 auf den Novel-Dateien.
- Browser-Rundgang Blöcke 1–3 (Zufallswürfel) und Block 2 mit festen Fehlwürfen: „Keine Befunde“ (inkl. Gesichter-frei-Prüfung auf Desktop, 390 und 320 px).

### Abweichungen Paket 05
- Schwerpunkt-Optionen stammen aus der Musterbühne; welche Probe sie betreffen (Detailwurf/Ausweichen) und die Wirkung als V20-Spezialisierung sind mein Vorschlag. Menschenkenntnis/Selbstbeherrschung beim Ausweichen ist erzählerisch dünn.
- `pose-elara-foto-verdeckt` nicht genutzt, weil das Foto sonst doppelt läge (Pose + anklickbares Objekt). `detail-foto-verdeckt`, `detail-schluessel-blau` und weitere Kandidaten ebenfalls ungenutzt.
- Musterbühnen-Schlüsselwahl „blauen Schlüssel ansehen“ nicht übernommen (nicht in Fassung 04); Schlüsselbund-Klick = „Einen Schlüssel nehmen“.
- 05-Bilder sind klein (528×297 bis 816×459); als Vollbild-Nahaufnahme sichtbar weich.
- Alte Spielstände aus Run 1 passen nicht mehr zu den Skriptadressen; die Liste zeigt sie als „älterer Skriptstand“.
