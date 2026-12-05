# Übergabe: Plattform-Öffnung Phase 1 – SL-Anfrage und Betreiber-Dashboard

Stand 05.12.2026 · Claude · Branch `claude/project-thread-s4fim5` · Basis `main` @ ce1c1c0 · Plan: `docs/plattform-oeffnung-plan.md`

## Was neu ist

- **Profil → Konto & Anzeige → „Spielleitung werden“** (`app/profil/gm-access-ui.tsx`): Spieler fragt SL-Zugang an (optionale Nachricht ≤ 1.000 Zeichen), sieht den Stand, kann zurückziehen, sieht bei Ablehnung die Begründung. Braucht nur ein Konto, keine Kampagne.
- **Betreiber-Dashboard `/admin`** (`app/admin/`), eigenes Layout im ChroniPlay-Stil, nur für das Betreiberkonto (siehe Sicherheit), sonst 404 (nicht angemeldet → `/anmelden`):
  - Übersicht: gerade online, registrierte Konten, Warteliste, Kampagnen; Diagramme „Neue Konten“ und „Anmeldungen“ (30 Tage); „Wartet auf dich“; Server-Kurzstand.
  - Nutzer & Wachstum: aktiv heute/Woche/Monat, neu in 30 Tagen, Beteiligung (bestätigt, in Kampagne, gesperrt), Spielabende.
  - Warteliste & Anfragen: SL-Anfragen, Kampagnenzugänge offen, Einladungen offen, Feedback offen.
  - Server & Traffic: D1-Größe, Dateien in R2; mit Cloudflare-Analytics zusätzlich Anfragen/Fehler pro Stunde (24 h), CPU-Zeit (p50/p99), Anfragen pro Tag (7 Tage), D1-Lese/Schreibzugriffe, R2-Speicher. Ohne Token: Einrichtungsschritte.
  - Sicherheit: gebremste Anmeldeversuche, Sicherheitsereignisse 24 h nach Art, Schutzmaßnahmen.
  - Diagramme ohne neue Abhängigkeit (`app/admin/charts.tsx`, SVG, Hover-Tooltip, Tabellenansicht).
  - SL-Anfragen: freigeben, ablehnen (Begründung Pflicht), Verlauf, freigegebene SL widerrufen (Begründung Pflicht; bestehende Kampagnen bleiben).
  - Konten: Suche, Kampagne zuordnen (Spieler oder SL, Begründung), Rolle Spieler↔SL (bestehende Route `/api/alpha/campaign-roles`), Zugang pausieren/wiederherstellen. Eigenes Konto geschützt. Keine E-Mail-Adressen.
  - Kampagnen: Karten mit Zahl der SL/Spieler/pausierten, Link zu Einladungslinks.
  - Link „Betreiber-Dashboard“ im Profil nur für das Betreiberkonto (`profile().operator`).
- **API:** `POST/DELETE /api/admin/unlock` (Passwort-Freigabe / sperren), `GET /api/admin/metrics`, `GET/POST /api/gm-access` (eigener Stand, `request`, `withdraw`), `GET/POST /api/admin/gm-access` (`approve`, `reject`, `revoke`), `POST /api/admin/memberships` (`assign`, `set_status`).
- **Server:** `server/gm-access.ts` (inkl. `canCreateCampaigns()` für Phase 4), Eingaben in `domain/gm-access.ts`.
- **Migration `0021_gm_access_requests.sql`** (nur `CREATE TABLE`/`CREATE INDEX`): `gm_access_requests` (eine offene Anfrage je Mitglied per partiellem Unique-Index), `platform_entitlements` (`campaign_creator`, aktiv/widerrufen, versioniert), `admin_elevations` (Passwort-Freigabe je Sitzung).

## Sicherheit

- **Drei Schlösser vor `/admin`** (`server/operator.ts`): aktive Rolle `platform_admin` **und** Konto-ID in der Worker-Variable `OPERATOR_ACCOUNT_IDS` (leer = niemand, fail-closed) **und** Passwort-Bestätigung je Sitzung (30 Min., an die Sitzung gebunden, rate-limitiert, jederzeit sperrbar, protokolliert als `operator.unlocked`). Wer die ersten beiden nicht erfüllt, bekommt 404 (auch ein anderer Plattformadmin); gesperrt gibt die API 403.
- Kennzahlen nur zusammengefasst: keine E-Mail-Adressen, IP-Adressen oder Spielinhalte. Cloudflare-Token nur als Worker-Secret, wird nie ausgegeben; Abruf mit Zeitlimit und 5-Minuten-Cache.
- Alle Rechte serverseitig. Jede Admin-Schreibaktion prüft das aktive Admin-Recht **in derselben Batch-Anweisung** erneut (entzogener Admin kann nichts mehr abschließen).
- Versionsfelder gegen gleichzeitige Änderungen (409). Jede Änderung in `auth_security_events` (`gm_access.*`, `campaign_membership.assigned/status_changed`).
- Die SL-Freigabe gibt **keine** Kampagnenrechte (geprüft: freigegebener Spieler bekommt in Kleve weiter 403 auf SL-Werkzeuge).
- Zuordnung nur als Spieler oder SL; `campaign_owner`/`campaign_editor` werden hier nie vergeben oder geändert.

## Prüfungen (beobachtet, lokal, isolierte D1)

- `pnpm run typecheck` ok, `pnpm run lint` 0 Fehler/0 Warnungen.
- `pnpm test`: 975/975 (neu `tests/gm-access.test.mjs`, 5 Tests inkl. Migration auf SQLite).
- `pnpm run test:integration:run`: 2.947 Prüfungen bestanden (neu `tests/gm-access-integration.mjs`: nicht angemeldet/Spieler/SL/Admin, nicht gelisteter Admin 404, gesperrt 403, falsches Passwort 401, fremde Herkunft 403, Kennzahlen ohne E-Mails, Sperren, Anfrage, Doppelanfrage, Ablehnen, Zurückziehen, Freigeben, Widerrufen, Zuordnen, Pausieren, Audit, Dashboard-Seite).
- Sichtprüfung per Playwright (Desktop 1360 px, Mobil 390 px) mit synthetischen Konten.

## Prüfgrenzen und offene Punkte

- Kein echtes Konto, keine Produktion. Dass das Konto des Eigentümers in Produktion `platform_admin` hat, ist nicht geprüft (vor Livegang per Remote-D1-Abfrage nach Freigabe prüfen).
- **Vor dem Livegang (nur mit Freigabe):** `OPERATOR_ACCOUNT_IDS` als Worker-Variable auf die `auth_users.id` des Eigentümerkontos setzen (in Produktion nachschlagen). Ohne sie ist `/admin` für alle 404.
- Optional für Server & Traffic: der Eigentümer legt ein Cloudflare-API-Token nur mit „Account Analytics: Read“ an und setzt `wrangler secret put CF_ANALYTICS_TOKEN` sowie `CF_ACCOUNT_ID` (ggf. `CF_WORKER_NAME`). Gegen echte Cloudflare-Daten nicht geprüft.
- Vor dem Deployment muss `drizzle/0021_gm_access_requests.sql` auf die Produktions-D1 (nur mit Freigabe). Rückfall: Worker-Vorversion; die neuen Tabellen stören alten Code nicht.
- Kampagnenzuordnung wirkt im Spielbereich erst ab Phase 3, denn `actor()` arbeitet noch nur in Kleve. Für Kleve wirkt sie sofort.
- Noch keine Benachrichtigung bei neuer Anfrage oder Entscheidung (kommt mit E-Mail-Versand, Phase 2).

## Nicht getan

Kein Merge, kein Deployment, keine Migration auf Produktion, keine Änderung an Produktionsdaten.
