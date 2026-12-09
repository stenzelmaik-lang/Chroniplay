# Visual Novel „Die Jagd nach Lukas Weber“ – Übergabe Run 1 (09.12.2026)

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
- Paket 05 (Diorama, Schwerpunkt, Pause, neue Posen) folgt als nächster Schritt auf diesem Branch.
