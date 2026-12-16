# Novel-Engine und private Vorschau (09.12.2026)

Branch `claude/project-thread-jfo7b2`, Draft-PR 172. Nicht live, kein Deploy, keine Migration.

## Was im Repo liegt
- `domain/novel/engine.ts`, `domain/novel/types.ts`: Ablauf einer Visual Novel (Schrittadressen mit Schutz vor veralteten Klicks, einmalige Wirkungen über ein Hauptbuch, Spieleransicht über `project()`).
  - Gesperrte Bilder (`gatedAssets`, `gateAlias`) werden erst ausgeliefert, wenn ihre Enthüllung erreicht ist.
  - Neu in dieser Runde: Kapitelzeile, Entscheidungen mit Zeitlimit und Ersatzwahl, Hinweis „wird sich merken“, Liste der eigenen Entscheidungen am Kapitelende, Enthüllung mit Hotspot und Plakat (`poster`), freie Transformation und weiche Maske für Ebenen.
- `domain/novel/demo/demo-novel.ts`: neutrale Teststory ohne Kampagneninhalt.
- `tests/novel-engine.test.mjs`: 7 Tests gegen die Demo (`pnpm run test:novel`).
- `prototypes/novel-vorschau/`: Vite-Vorschau im Telltale-Stil (Kamera, Untertitel, Entscheidungen, Akte, Pausenmenü, Endkarte, Handy-Layout).

## Was nicht im Repo liegt
Geschichten, Dialoge, Enthüllungen und Bilder. Das Repo ist öffentlich. Die Vorschau lädt die Geschichte zur Laufzeit aus einem privaten Ordner:
- `NOVEL_SCRIPT`: Pfad zu einer `novel.ts`, die `NOVEL` (Typ `NovelDef`) exportiert.
- `NOVEL_DIR`: Ordner mit den Bildern und Manifesten. Die Vorschau prüft jedes Bild per SHA256 gegen die Manifeste aus der Novel-Definition.
- Ohne beides startet die neutrale Demo.

## Start
```
pnpm install
pnpm run preview:novel            # http://127.0.0.1:5200, NOVEL_PORT ändert den Port
NOVEL_TESTWUERFEL=2,3 pnpm run preview:novel   # feste Würfel für Prüfungen
```
Spielstände liegen lokal unter `.local-test/novel-vorschau/<novel-id>/` (gitignored). Den Ordner nicht löschen, solange der Server läuft. Eine geänderte Geschichte braucht einen Neustart des Servers. Sie verschiebt Schrittadressen, also sind alte Spielstände danach unbrauchbar.

## Offene Punkte
- Schwerpunkt (Zehnen zählen doppelt) ist ein Vorschauwert und noch nicht gegen die Hausregeln geprüft.
- Kein Ton, kein Server-Speicher, keine Einbindung in den Spielbereich.
