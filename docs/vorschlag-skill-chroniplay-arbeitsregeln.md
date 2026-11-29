# Vorschlag: aktualisierter Skill `chroniplay-arbeitsregeln` (Stand 29.11.2026)

Der Skill liegt nur als Plugin in der Claude-App (Organisations-Plugin), nicht in diesem Repo. Eine lokale Änderung am Plugin-Cache würde beim nächsten Abgleich überschrieben. Damit die Änderung bleibt, ersetzt Pano den Text in der Plugin-Verwaltung durch den Block unten.

**Geändert gegenüber dem bisherigen Stand (01.11.2026):**
- Workflow `ci.yml` statt `project-ci.yml`.
- CI lintet das ganze Repo.
- `pnpm test` führt alle Unit-Tests aus.
- Testzahlen frisch gezählt.
- Prototyp `spieltisch-2` ist archiviert.
- pnpm wird lokal über `npx` genutzt.

---

```markdown
---
name: chroniplay-arbeitsregeln
description: Arbeitsregeln für das Repo chronik-von-kleve (ChroniPlay): Stack, Befehle, Prüfungen, Übergaben, Datenschutz, Produktionsgrenzen. Nutzen bei jeder Code-, Doku- oder Datenbankänderung im Projekt.
---

# ChroniPlay – Arbeitsregeln

**Stand der Angaben:** 29.11.2026 (nach PR „Slimmen, Bugfixes, fehlende Tests“). Bei Abweichung gelten `package.json`, `README.md`, `docs/PROJECT_STATUS.md`, `docs/CI.md` und `.github/workflows/ci.yml`.

## Was das Projekt ist
ChroniPlay – Chronik von Kleve: Web-Anwendung für eine bestehende Vampire-Spielrunde (SL-Werkzeuge, NPC-Akten, Orte, Codex, Spieltisch mit Whiteboard und Würfeln, Charakterbögen, Postfach). Geschlossene Alpha. Versionen und Release-Nachweise stehen in `docs/` (`docs/VERSIONIERUNG.md`). Live auf chroniplay.cc als Cloudflare Worker `chronik-von-kleve`; veröffentlicht wird nur von Hand nach Freigabe.

## Stack
- React 19 mit Vinext (Next-kompatibel auf Vite) auf Cloudflare Workers. D1 (`DB`), R2 (`BUCKET`).
- Drizzle ORM: Schema `db/schema.ts`, Migrationen `drizzle/`. Tailwind 4, shadcn/Radix (`components/ui`, nur die tatsächlich genutzten Bausteine). TypeScript 5.9.
- Node ab 22.13 (CI: 22.16), pnpm 11.25.0.
- **Zwei Lockfiles:** CI installiert mit `pnpm install --frozen-lockfile` und prüft `package-lock.json` mit `npm ci`. Bei Abhängigkeitsänderungen beide aktualisieren (`npm install`/`npm uninstall` und `pnpm install --lockfile-only`). Ist pnpm lokal nicht installiert: `npx pnpm@11.25.0 …`. Neue Abhängigkeiten nur nach Absprache.

## Ordner
`app/` Routen und Oberflächen, `domain/` Regeln ohne Oberfläche, `server/` Zugriff, Dienste, Projektionen, `db/`, `tests/`, `scripts/`, `prototypes/` (nur noch kleine Entwürfe; `spieltisch-2` ist archiviert unter `docs/archiv/`), `docs/`, `recovery/` (historische Importe, nicht ändern), `vendor/`.

## Befehle und Prüfungen
- `pnpm run typecheck`, `pnpm run lint` (ganzes Repo, Ziel 0 Fehler und 0 Warnungen), `pnpm test`, `pnpm run build`.
- `pnpm test` führt **alle** Unit-Testdateien `tests/*.test.mjs` und `prototypes/**/*.test.mjs` aus (Stand 29.11.2026: 139 Dateien, 929 Tests). Neue Testdateien in das Skript `test` eintragen.
- `pnpm run test:integration` baut und prüft den isolierten lokalen HTTP-Ablauf (`tests/integration.mjs`, Stand: 2.788 Prüfungen, darunter die Rollen-Matrix `tests/role-matrix-integration.mjs`). Lokal mit eigenem Port: `CVK_TEST_PORT=88xx`.
- Browser-Prüfskripte: `tests/*-browser.mjs` (Playwright, in der CI der SL-Rundgang). Lokale Demos über `demo:*` und `scripts/test-local.mjs`.
- CI (`.github/workflows/ci.yml`, eine Prüfung „ChroniPlay · Prüfung“): Basis immer (Installation, TypeScript, ESLint ganzes Repo, `pnpm test`, W10, Build); Server-Integration, Browser-Rundgang und npm-Lockfile nur bei Änderungen im jeweiligen Bereich. Details `docs/CI.md`.
- Gemeldete Zahlen vorher selbst neu zählen. Schlägt ein Test fehl, Befund melden, nie stillschweigend ändern oder löschen.

## Daten und Sicherheit
- Rollen und Zugriff werden serverseitig geprüft. Spieler- und SL-Ansichten sind getrennte Projektionen. Geheimnisse, private Charaktere und SL-Inhalte dürfen nie an Spieler-Routen gelangen. Zu jeder neuen Route Tests für Spieler, SL und nicht angemeldet (Integration; die Rollen-Matrix ergänzen).
- Service-Fehler in Routen über `failureWith(...)`/`httpFrom(...)` aus `server/access.ts` abbilden; keine Rohfehler an Spieler.
- Lokale Tests nutzen eigene D1-/R2-Bestände und synthetische Konten. Von der KI angelegte Testdaten (z. B. `.local-test/…`) nach Gebrauch löschen.
- Nicht ins Repo: private Importbestände, Sicherungen, Zugangsdaten, Release-Protokolle, Originale der Regelbücher.
- Produktionsänderungen (Deployment, Migration auf Produktion, Datenänderung, `wrangler deploy`, Remote-D1) nur mit ausdrücklicher Freigabe des Besitzers. Keine Pushes auf `main`, keine Tags ohne Auftrag.
- Bestehende Inhalte und Freigaben nicht automatisch ändern. Schemaänderungen über `pnpm run db:generate`, bestehende Migrationen nicht bearbeiten.

## Zusammenarbeit und Übergaben
- Codex: Branches `codex/<thema>`; Claude Code: `claude/<thema>`. Pro Auftrag ein Branch, kein Umschreiben bestehender Commits.
- Vor der Arbeit Übergabe und Doku des Bereichs lesen und mit dem Code abgleichen.
- Nach der Arbeit Übergabe in `docs/`: Branch, Basis-Commit, Änderungen, Prüfungen mit beobachtetem Ergebnis, Prüfgrenzen, offene Punkte, ausdrücklich nicht Getanes.
- Ein Release-Nachweis nennt Live-Codecommit, Worker-Version, Deployment-ID, Zeitpunkt und ob eine Migration lief.

## Aussagen
Nie „fertig“, „live“ oder „abgenommen“ ohne Nachweis. Prüfgrenzen offen nennen (z. B. kein echtes Mobilgerät). Nicht belegte Fakten nicht raten.
```
