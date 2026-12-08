# ChroniPlay – Chronik von Kleve

ChroniPlay verbindet Vorbereitung, Live-Regie und Spieltisch für Pen-&-Paper-Runden. Langfristig sollen Spielleitungen und Spieler darauf eigene Welten, Kampagnen und Geschichten bauen. Die geschlossene Alpha läuft mit der bestehenden Spielrunde von „Chronik von Kleve“. [ChroniPlay öffnen](https://chroniplay.cc/)

## Stand

| | |
|---|---|
| **Version live** | **2.8.14**, seit 06.12.2026 (Gegnerkatalog mit Bildern auf Zuflucht V2; Live-Stand ist Branch `claude/release-2.8.14-zuflucht`, nicht main). Nachweis: `docs/releases/2026-12-06-v2.8.14-gegnerkatalog.md` |
| **Letzter Git-Tag** | [`v2.5.6`](https://github.com/stenzelmaik-lang/Chroniplay/tree/v2.5.6). Ab 2.5.7 sind die Live-Stände nur über den Worker-Tag (`v2.8.14-2b61835` usw.) und den Release-Nachweis belegt. Git-Tags setzt nur der Eigentümer |
| **Meilenstein** | Auf GitHub ist noch „Alpha 2.5“ offen. Die Versionen 2.6 bis 2.8 wurden ohne eigenen Meilenstein gezählt (siehe [`docs/VERSIONIERUNG.md`](docs/VERSIONIERUNG.md)) |
| **Was sich geändert hat** | [`CHANGELOG.md`](CHANGELOG.md) |
| **Versionen und Branches** | [`docs/VERSIONIERUNG.md`](docs/VERSIONIERUNG.md): `A.M.N` = Alpha-Generation . Meilenstein . Live-Gang |
| **Automatische Prüfungen** | [`docs/CI.md`](docs/CI.md) |
| **Release-Nachweise** | [`docs/releases/`](docs/releases/) |

## Funktionen der Alpha

- **Vorbereitung im Storyboard.** Die Spielleitung plant auf drei Ebenen: Chronik mit Arbeitsebene (nächster Abend, Handlungsstränge, zuletzt bearbeitet), Bücher mit Buch-Akte und Titelbild, Spielabende mit Szenenkarten, Kurzinfo und Handlungsnetz. Handlungsstränge haben eine eigene Seite mit Steckbrief und Fäden. Archiv und EP-Abrechnung liegen auf der Chronik-Ebene.
- **Live-Regie.** Die Spielleitung führt durch Szenen, liest Erzählung und Dialoge, spielt Material und Visionen aus und sieht im Tischblick die laufenden Freigaben. Szene 00 begrüßt die Runde am Tisch. Schnellzugriffe steuern Musik und Effekte, Zustandskarten zeigen die Werte der Runde.
- **Spieltisch.** Gemeinsame Bühne mit W10-Würfeln, Whiteboard und Karte, Voice nur mit Sprache. Spieler öffnen Figuren- und Spielerprofile und nutzen freigegebene Medien. Für zuverlässige Bildschirmübertragung über das Internet ist ein Relay erforderlich.
- **Command Center.** Spielabende, Szenen, Material und Standardfiguren. In der Orte-Werkstatt pflegt die SL Hauptorte, Bereiche, Räume, Erkenntnisse, Meilensteine und Ortsaktionen.
- **Spielwelt und Wissen.** Schauplätze sind ein reiner Spielerbereich mit Ortszustand und Erkenntnis-Karten. NPC-Akten haben getrennte Spieler- und SL-Ansichten. Der Codex bietet einen Reader und Volltextsuche für freigegebene Inhalte.
- **Öffentliche Welt.** Gäste sehen unter `/kampagne/welt` nur, was die SL zentral freigegeben hat und die Gruppe bereits kennt. Die Seite ist nur lesend.
- **Profil und Gemeinschaft.** Spielerprofil mit Avatar, Feedback und Fehlermeldungen an die SL, EP- und Engagement-System, Spielpause mit Rubikwürfel und die öffentliche Spielbox.

Die Anwendung nutzt React 19 und Vinext auf Cloudflare Workers mit D1 und privatem R2-Speicher. ChroniPlay-Konten und serverseitige Rollen steuern den Zugriff; Spieler- und SL-Wissen werden serverseitig getrennt.

## Dokumentation

- [Release-Nachweise](docs/releases/) mit Inhalt, Prüfungen und Rückfallweg je Live-Gang
- [Übergaben](docs/): Dateien `UEBERGABE-*.md` und `*-claude-handover.md`, die neueste ist [`UEBERGABE-2026-11-29-slim-bugfix.md`](docs/UEBERGABE-2026-11-29-slim-bugfix.md)
- [Projektstatus und Testumfang](docs/PROJECT_STATUS.md)
- [Gestaltung: ChroniPlay-Way](docs/design/CHRONIPLAY-WAY.md) und [Glossar](docs/design/GLOSSAR.md)
- [Öffentliche Welt](docs/oeffentliche-welt-schaufenster-2026-11-28.md)
- [Ortsdossier-System](docs/ortsdossier-system.md)

## Entwicklung und Prüfungen

Vorausgesetzt sind Node.js ab 22.13 (die CI nutzt 22.16) und pnpm 11.25.0 (siehe `packageManager` in `package.json`).

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm test
node --experimental-strip-types --test tests/*.test.mjs
pnpm run build
pnpm run test:integration:run
```

Letzter dokumentierter Stand (Release 2.8.8): 943 Unit-Tests, Lint ohne Fehler und Warnungen, TypeScript ohne Fehler, 2.833 Integrationsprüfungen plus 46 Rollenprüfungen.

`pnpm-lock.yaml` und `package-lock.json` liegen beide im Repo und müssen zu `package.json` passen; die CI prüft beide. Die lokalen Integrationstests verwenden eigene D1- und R2-Bestände mit synthetischen Konten. Private Importbestände, Sicherungen und Zugangsdaten bleiben außerhalb des Repositorys. Live-Veröffentlichungen erfordern eine gesonderte Freigabe des Eigentümers.
