# Übergabe: Registrierung als Bewerbung zum Mitwirken

Stand 05.12.2026 · Claude · Basis `main` 2bae29e (Phase 2, live als 2.8.13 mit Migration 0022) · Plan: `docs/plattform-oeffnung-plan.md`, Phase 2: `docs/plattform-oeffnung-phase-2.md`

## Auftrag (Eigentümer)

Die Registrierung gilt vorerst nur für Menschen, die ChroniPlay ehrenamtlich und ohne Bezahlung mitentwickeln wollen. Sie begründen, was sie mitbringen und was sie einbringen möchten, und planen im Discord mit. pan0ram meldet sich danach und lädt zum Gespräch im Discord ein. Die Registrierung darf auf der Landingpage eingebaut und gestaltet werden.

## Was neu ist

- **Landingpage**: neuer Bereich „Mitwirken“ (Navigation `#mitwirken`, vor der Community) mit drei Schritten und den Knöpfen „Jetzt bewerben“ und „Discord beitreten“. Ist die Registrierung zu, steht dort nur „Im Discord melden“. Der zweite Hero-Knopf heißt für Gäste „Mitwirken“. FAQ „Kann ich mich schon registrieren?“ hat eine eigene Antwort für den offenen Fall.
- **`/registrieren` ist eine Bewerbung**: zusätzlich Pflichtfelder „Was bringst du mit?“ und „Was möchtest du ins Projekt einbringen?“ (je 20–1.000 Zeichen), „Dein Discord-Name“ (2–32 Zeichen, Buchstaben, Ziffern, `_`, `.`), Häkchen „ehrenamtlich, nicht bezahlt“ und „plane im Discord mit“. Bestätigungsmail und Erfolgsseite verweisen auf den Discord (#website-entwicklung).
- **Google legt keine Konten mehr an**. Unbekannte Google-Konten landen bei `/anmelden?google=signup` („erst über Mitwirken bewerben, Google danach im Profil verbinden“). Bestehende Konten melden sich wie bisher mit Google an.
- **Betreiber-Dashboard → Warteliste & Anfragen**: Kennzahl „Bewerbungen neu“, Liste „Bewerbungen zum Mitwirken“ mit Begründung, Discord-Name, Datum und den Knöpfen „Zum Gespräch eingeladen“, „Absagen“, „Zurück auf neu“. Der Zähler in der Navigation zählt neue Bewerbungen mit. Keine E-Mail-Adressen in der Liste.
- **API** `GET/POST /api/admin/contributors` nur für den Betreiber (platform_admin + `OPERATOR_ACCOUNT_IDS` + Passwort-Freigabe), POST mit Herkunftsprüfung, Versionsprüfung (409) und Audit `contributor.status_changed`.
- **Datenschutzerklärung**: Abschnitt „Bewerbung zum Mitwirken“ (sichtbar nur, wenn die Registrierung offen ist).
- **Migration `0023_contributor_applications.sql`**: neue Tabelle `contributor_profiles` mit Index, dazu drei nullbare Spalten in `auth_email_tokens`. Nur `CREATE TABLE`, `CREATE INDEX` und `ALTER TABLE … ADD`; 0022 bleibt unverändert.

## Datenschutz

- Begründung und Discord-Name liegen bis zur Bestätigung im Token-Eintrag und werden danach dort gelöscht (wie Passwort-Hash und Name). Unbestätigte Einträge verfallen nach 24 Stunden.
- Die Bewerbung sieht nur der Betreiber. Sie wird mit dem Konto gelöscht (Fremdschlüssel mit Kaskade).

## Prüfungen (beobachtet, lokal, synthetische Konten)

- `pnpm run lint` 0/0, `pnpm run typecheck` ok, `pnpm test` 987/987.
- `pnpm run test:integration:run` (Port 8861): 3.020 Prüfungen bestanden, darunter 12 neue CONTRIB-Prüfungen (anonym 404, gesperrter Betreiber 403, entsperrt Liste ohne E-Mail, fremde Herkunft 403, unbekannter Status 400, Einladung 200, veraltete Version 409, Audit).
- `pnpm run test:registration-open` gegen `scripts/test-local.mjs --access-alpha --registration-open --google-fake` (Port 8795): 27 Prüfungen bestanden (Pflichtfelder, Discord-Link in der Mail, Google ohne Kontoanlage).
- Sichtprüfung per Playwright: Landingpage Desktop und 390 px, Bewerbungsformular, Dashboard-Liste.

## Prüfgrenzen

- Kein echter Mailversand, kein echtes Google, kein echtes Discord.

## Vor dem Livegang (nur mit Freigabe)

1. Migration 0023 auf Produktions-D1 **vor** dem Deploy anwenden (sonst scheitert das Dashboard beim Laden der Bewerbungen).
2. Registrierung bleibt aus, bis Mailversand (`CVK_EMAIL_SENDER`) und `REGISTRATION_OPEN=1` gesetzt sind.

## Nicht getan

Kein Merge, kein Deployment, keine Migration auf Produktion, keine Secrets angefasst.
