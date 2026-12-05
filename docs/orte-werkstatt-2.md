# Orte-Werkstatt 2: flache Gliederung, Löschen mit Rückgängig, Umsortieren

**Branch:** `claude/orte-werkstatt-2` (Basis `d964c86`). Kein Merge, kein Tag, kein Deployment, keine Migration, keine Produktionsdaten.

## Ausgangslage (Befund im Code)
- Löschen, Verschieben, Umbenennen und Archivieren gab es serverseitig schon (`/api/cms/location-structure`), in der Oberfläche aber drei Klappmenüs tief: „Weitere Einstellungen“ → „Archiv, Papierkorb & Struktur“.
- Die Reihenfolge von Bereichen, Räumen und Erkenntnissen ließ sich gar nicht ändern.
- Das Verzeichnis war ein auf- und zuklappbarer Baum, neue Einträge kamen über ein weiteres Klappmenü („Eintrag anlegen“).

## Was neu ist
- **Gliederung statt Baum** (`app/spielbereich/modules/location-outline.tsx`, `.module.css`): Hauptort als Titel mit Zählern („6 Bereiche · 4 Räume · 2 Erkenntnisse“), darunter die Übersichtskarte des Hauptorts, die Gliederung mit Nummern (1, 1.1, 1.2, 2 …) und die Erkenntnisse mit ihrer Zugehörigkeit („bei Wartebereich“). Nichts ist mehr zugeklappt.
- **Pro Zeile** (bei Hover oder Fokus, auf Touch-Geräten immer): ↑ und ↓, Menü mit Umbenennen (F2), Raum hinzufügen, Erkenntnis hinzufügen, Verschieben nach …, In den Papierkorb (Entf). Tastatur: Alt+↑/↓ sortiert.
- **Ziehen und Ablegen:** auf gleichrangige Einträge = umsortieren, auf einen passenden Elternteil (Raum auf Bereich) = dorthin verschieben. Goldene Linie oder gestrichelter Rahmen zeigen das Ziel.
- **Löschen mit Rückgängig:** Eintrag samt Untereinträgen geht in den vorhandenen, wiederherstellbaren Papierkorb. Eine Meldung bietet 12 Sekunden „Rückgängig“. Unten in der Leiste gibt es „Papierkorb & Archiv“ mit „Zurückholen“, auch für Hauptorte.
- **Anlegen direkt in der Gliederung:** „Bereich hinzufügen“ am Ende der Gliederung, „Raum hinzufügen“ unter dem Bereich, Erkenntnisse beim gewählten Eintrag. Es wird die bestehende Anlage-API benutzt; erster Entwurf bleibt unveröffentlicht.
- **Pfad über dem Editor:** „Nachtarchiv › Galerie“ statt „Eingebettet im bestehenden Ortsverzeichnis“, die Stufen sind anklickbar.

## Server
- Neue Aktion `reorder` in `/api/cms/location-structure` (`{entityId, expectedRevision, action:'reorder', beforeId|null, reason}`, strikt geprüft). `server/location-structure.ts → reorderLocationNode`:
  - nur Veröffentlichende (`requireCmsPublisher`), nur aktive Einträge, nur gleiche Ebene und gleicher Elternteil (Hauptorte untereinander ebenfalls).
  - schreibt dichte Positionen 0..n-1 nur für geänderte Geschwister, Revision +1, Protokoll als `world_events` `location.structure.changed` mit Vorher/Nachher.
  - Konfliktschutz: alle Geschwister-Revisionen bilden das Compare-and-swap-Gate; ein paralleler Schreibvorgang ergibt 409 und schreibt nichts. Die Reihenfolge ist relativ („vor X“), deshalb bleibt eine Anfrage aus einem älteren Blick auf die anderen Geschwister eindeutig. Eine veraltete Revision des verschobenen Eintrags selbst wird abgelehnt.
- Reine Regeln in `domain/location-outline.ts` (Gliederung, Nummern, Umsortieren, Ablageziele).
- **Keine Schemaänderung, keine Migration.** Bestehende IDs, Texte, Revisionen, Freigaben, Medien bleiben unverändert. Die Spieleransicht folgt der neuen Reihenfolge, weil sie schon nach `position` sortiert.

## Annahmen (bitte prüfen)
- „Umbenennen“ ändert wie bisher den Namen in der Gliederung. Der freigegebene Spielertext ändert sich erst mit einer neuen freigegebenen Fassung. Die Meldung sagt das.
- „Papierkorb & Archiv anzeigen“ im Editor-Baum entfällt; inaktive Einträge holt man über den Papierkorb unten zurück. Die alte Strukturbox unter „Weitere Einstellungen“ (Export, Verschieben in einen anderen Hauptort, Archivieren) bleibt unverändert.
- Löschen fragt nicht vorher, weil es nichts endgültig löscht und sofort rückgängig gemacht werden kann.

## Prüfungen (beobachtet)
- `npm test`: 951 von 951 bestanden. `node --experimental-strip-types --test tests/*.test.mjs`: 942 von 942.
- Neu: `tests/location-outline.test.mjs` (8 Tests, in `npm test` eingetragen). Angepasst: `tests/location-creation.test.mjs` (alter Test prüfte Texte des entfernten Klappmenüs).
- `npm run lint`, `tsc --noEmit`, `npm run build`: ohne Befund.
- Neu: `tests/location-outline-integration.mjs`, 34 Prüfungen gegen die echte API (Rollen, falsche Ebene, unbekannte Felder, dichte Positionen, Konflikt, Räume, Verschieben plus Platzieren, Löschen und Rückgängig samt Reihenfolge, Hauptorte). Alle 34 bestanden, nur isolierte lokale Testdatenbank.
- **Befund, nicht von dieser Änderung:** Der Gesamtlauf `test:integration:run` bricht schon auf `main` (d964c86) nach 1666 Prüfungen im Engagement-Teil ab („fetch failed“, lokaler Worker beendet die Verbindung in `engagement-integration.mjs:80`). Die Ortstests liegen dahinter. Für den Nachweis wurde die neue Prüfung lokal vorübergehend vor den Engagement-Teil gehängt (nicht committet): 1700 Prüfungen bis zum selben Abbruch.
- Browser (Playwright/Chromium, lokale Demo `--location-areas`, 1440 px und 390 px): Umsortieren per Knopf, Löschen und Rückgängig, Papierkorb, Umbenennen per F2, Raum anlegen, kein waagerechtes Scrollen, keine Konsolenfehler. Ziehen mit der Maus hat einmal funktioniert, ist im Headless-Browser aber unzuverlässig; mit echten DragEvents belegt.

- Nachtrag: Mit dem Keep-Alive-Fix aus PR #153 (lokal übernommen, hier nicht committet) läuft der volle Integrationslauf durch: 2914 Prüfungen bestanden, Exit 0, darunter alle 34 neuen OUTLINE-Prüfungen.

## Prüfgrenzen und offen
- Kein Klicktest durch den Besitzer, kein echtes Mobilgerät, kein Safari.
- Ziehen auf Touch-Geräten gibt es nicht (dort ↑/↓ und „Verschieben nach …“).
- Verschieben in einen anderen Hauptort weiterhin nur über die alte Strukturbox.
- Der Engagement-Abbruch im Integrationslauf ist in PR #153 behoben.
