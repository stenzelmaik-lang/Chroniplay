# Archiv: Prototyp Spieltisch 2 (`prototypes/spieltisch-2`)

Archiviert am 29.11.2026 auf Branch `claude/slim-bugfix-2026-11-29`. Das sind die früheren Abnahmenotizen des Prototyps. Den Code findest du in der Git-Historie, zum Beispiel mit `git show fc7b340:prototypes/spieltisch-2/server.mjs`.

## Warum archiviert

- Der Spieltisch läuft längst im Produkt unter `app/spielbereich/modules/spieltisch/`, `domain/live-stage.ts` und `server/live-commands.ts`.
- Keine Produktdatei hat aus dem Prototyp importiert. Seine Dateien waren ältere, inzwischen abweichende Kopien.
- Alle 12 ESLint-Fehler des Repos stammten aus diesem Prototyp.

## Was übernommen wurde

| früher | jetzt | prüft |
| --- | --- | --- |
| `prototypes/spieltisch-2/w10-rules.test.mjs` | `tests/w10-rules.test.mjs` | `domain/w10.ts` (unverändert) |
| `prototypes/spieltisch-2/dice-geometry.test.mjs` | `tests/dice-geometry.test.mjs` | jetzt die **Produkt**-Datei `app/spielbereich/modules/spieltisch/dice-geometry.mjs` statt der Prototyp-Kopie |
| `prototypes/spieltisch-2/dice-physics.test.mjs` | `tests/dice-physics.test.mjs` | jetzt die **Produkt**-Dateien `dice-physics.mjs` und `dice-geometry.mjs` |

## Was mit dem Prototyp entfiel

Diese Tests prüften nur die eigene Serverlogik des Prototyps (`shared-dice.mjs`, `stage-state.mjs`, `stage-storage.mjs`), die es im Produkt so nicht gibt:

- `shared-dice.test.mjs`
- `stage.test.mjs`
- `sticky-notes.test.mjs`

Die Produktlogik prüfen weiterhin unter anderem `tests/live-stage.test.mjs`, `tests/ge-01c-check-lifecycle.test.mjs` und `tests/sticky-note-color.test.mjs`.
