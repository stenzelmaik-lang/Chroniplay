# Vorschlag: aktualisierter Skill `chroniplay-arbeitsregeln` (Stand 05.12.2026)

Der Skill liegt nur in der Claude-App, nicht in diesem Repo. Eine lokale Änderung am Skill-Cache würde beim nächsten Abgleich überschrieben. Damit die Änderung bleibt, ersetzt Pano den Text in der Skill-Verwaltung durch den Block unten (oder speichert den Vorschlag direkt aus dem Claude-Thread).

**Geändert gegenüber dem Skill in der App (Stand 01.11.2026):**
- Repo heißt `stenzelmaik-lang/Chroniplay` (vorher `chronik-von-kleve`); der Worker heißt weiterhin `chronik-von-kleve`.
- Versionen `A.M.N` nach `docs/VERSIONIERUNG.md`, Live-Stand im README; keine Pre-Alpha-Marken mehr.
- Workflow `ci.yml` statt `project-ci.yml`, CI lintet das ganze Repo, `pnpm test` führt alle Unit-Tests aus.
- Testzahlen frisch aus dem Release-Nachweis 2.8.8.
- Release-Ablauf und Rückfall wie in `docs/releases/` beschrieben.
- Zusammenarbeit mit ChatGPT und D.I.T.O. ergänzt.

**Geändert gegenüber dem Vorschlag vom 29.11.2026:** Repo-Name, Testzahlen, Versionierung, Release-Ablauf, D.I.T.O., Storyboard als einzige Vorbereitung.

---

```markdown
---
name: chroniplay-arbeitsregeln
description: Arbeitsregeln für das Repo stenzelmaik-lang/Chroniplay (ChroniPlay): Stack, Befehle, Prüfungen, Versionen, Übergaben, Datenschutz, Produktionsgrenzen. Nutzen bei jeder Code-, Doku- oder Datenbankänderung im Projekt.
---

# ChroniPlay – Arbeitsregeln

**Stand der Angaben:** 05.12.2026, Live-Version 2.8.9. Bei Abweichung gelten `package.json`, `README.md` (Statusblock), `CHANGELOG.md`, `docs/VERSIONIERUNG.md`, `docs/CI.md` und `.github/workflows/ci.yml`.

## Was das Projekt ist
ChroniPlay (chroniplay.cc): browserbasierte Pen-and-Paper-Plattform. Geschlossene Alpha mit der Runde „Chronik von Kleve“ (Vampire, V20). Ziel: Plattform, auf der andere eigene Welten, Kampagnen und Geschichten bauen. Engine und Regeln bleiben settingunabhängig. Bereiche: Storyboard (einzige Vorbereitung: Chronik, Bücher, Spielabende, Szenen, Handlungsstränge), Live-Regie, Spieltisch (W10, Whiteboard, Karte, Voice), Command Center mit Orte-Werkstatt, Schauplätze, NPC-Akten, Codex, öffentliche Welt, Profil, EP-System, Spielpause.

## Stack
- React 19 mit Vinext (Next-kompatibel auf Vite) auf Cloudflare Workers, Worker `chronik-von-kleve`. D1 (`DB`), privates R2 (`BUCKET`).
- Drizzle ORM: Schema `db/schema.ts`, Migrationen `drizzle/`. Tailwind 4, shadcn (`components/ui`, nur genutzte Bausteine). TypeScript 5.9.
- Node ab 22.13 (CI: 22.16), pnpm 11.25.0. Ist pnpm lokal nicht installiert: `npx pnpm@11.25.0 …`.
- **Zwei Lockfiles:** CI installiert mit `pnpm install --frozen-lockfile` und prüft `package-lock.json` mit `npm ci`. Bei Abhängigkeits- oder Versionsänderungen beide aktualisieren. Neue Abhängigkeiten nur nach Absprache.

## Ordner
`app/` Routen und Oberflächen, `domain/` Regeln ohne Oberfläche, `server/` Zugriff, Dienste, Projektionen, `db/`, `drizzle/`, `tests/`, `scripts/`, `prototypes/` (kleine Entwürfe), `docs/` (Übergaben, Release-Nachweise in `docs/releases/`, Gestaltung in `docs/design/`), `recovery/` (historische Importe, nicht ändern), `vendor/`.

## Befehle und Prüfungen
- `pnpm run typecheck`, `pnpm run lint` (ganzes Repo, Ziel 0 Fehler und 0 Warnungen), `pnpm test`, `pnpm run build`, `pnpm run test:integration:run`.
- `pnpm test` führt alle Unit-Testdateien aus (Stand Release 2.8.8: 943 Tests). Neue Testdateien in das Skript `test` eintragen.
- Integration: isolierter lokaler HTTP-Ablauf (Stand 2.8.8: 2.833 Prüfungen plus 46 Rollenprüfungen, Rollen-Matrix `tests/role-matrix-integration.mjs`). Eigener Port: `CVK_TEST_PORT=88xx`.
- Browser-Prüfskripte `tests/*-browser.mjs` (Playwright; in der CI der SL-Rundgang Storyboard).
- CI (`ci.yml`, Prüfung „ChroniPlay · Prüfung“): Basis immer; Server-Integration, Browser und npm-Lockfile nur bei Änderungen im jeweiligen Bereich; Doku-PRs ohne Prüfung.
- Zahlen vor dem Zitieren selbst neu zählen. Schlägt ein Test fehl, Befund melden, nie stillschweigend ändern oder löschen.

## Daten und Sicherheit
- Rollen und Zugriff serverseitig. Spieler- und SL-Ansichten sind getrennte Projektionen. Geheimnisse, private Charaktere und SL-Inhalte dürfen nie an Spieler- oder öffentliche Routen gelangen. Zu jeder neuen Route Tests für Spieler, SL und nicht angemeldet; die Rollen-Matrix ergänzen.
- Service-Fehler in Routen über `failureWith(...)`/`httpFrom(...)` aus `server/access.ts`; keine Rohfehler an Spieler.
- Lokale Tests nur mit eigenen D1-/R2-Beständen und synthetischen Konten; selbst angelegte Testdaten danach löschen.
- Nicht ins Repo: private Importbestände, Sicherungen, Zugangsdaten, Originale der Regelbücher. Das Repo ist öffentlich.
- Bestehende Inhalte und Freigaben nicht automatisch ändern. Schemaänderungen über `pnpm run db:generate`, bestehende Migrationen nicht bearbeiten.

## Versionen und Veröffentlichung
- Version `A.M.N` (`docs/VERSIONIERUNG.md`): A und M zählt der Eigentümer hoch, N steigt bei jedem Live-Gang.
- Produktionsänderungen (Deployment, Migration, Datenänderung, Remote-D1) nur mit ausdrücklicher Freigabe des Eigentümers. Keine Pushes auf `main`, keine Git-Tags ohne Auftrag.
- Nach Freigabe: Build aus sauberem `main`-Checkout, `wrangler versions upload --name chronik-von-kleve --tag vA.M.N-<commit>`, Bindungen mit der Vorversion vergleichen, dann `wrangler versions deploy <id>@100%`.
- Danach Release-Nachweis `docs/releases/JJJJ-MM-TT-vA.M.N-<thema>.md` (Live-Codecommit, Worker-Version, Zeitpunkt, Freigabe, Migration, Prüfungen, Offenes, Rückfall-Befehl), `package.json`/`package-lock.json`-Version, `CHANGELOG.md` und README-Statusblock nachziehen.

## Zusammenarbeit und Übergaben
- Branches: Claude `claude/<thema>`, Codex `codex/<thema>`, ChatGPT `chatgpt/<thema>`, D.I.T.O. `dito/<thema>`. Pro Auftrag ein Branch und ein PR, Squash-Merge, kein Umschreiben fremder Commits.
- Der Draft-PR `dito/planabgleich-signal` ist ein technisches Signal und wird nie gemergt.
- Vor der Arbeit Übergabe und Doku des Bereichs lesen und mit dem Code abgleichen; Übergaben anderer Partner kritisch prüfen.
- Nach der Arbeit Übergabe in `docs/`: Branch, Basis-Commit, Änderungen, Prüfungen mit beobachtetem Ergebnis, Prüfgrenzen, offene Punkte, ausdrücklich nicht Getanes.

## Aussagen
Nie „fertig“, „live“ oder „abgenommen“ ohne Nachweis. Prüfgrenzen offen nennen (z. B. kein echtes SL-Konto, kein echtes Mobilgerät). Nicht belegte Fakten nicht raten.
```
