# Übergabe: Plattform-Öffnung Phase 2 – Registrierung, Mail und Google-Login

Stand 05.12.2026 · Claude · gestapelt auf PR #156 (Phase 1, Basis 344502e) · Plan: `docs/plattform-oeffnung-plan.md`

## Was neu ist

- **Registrierung** `/registrieren` → Mail mit Link `/registrieren/bestaetigen#<token>` (24 h, einmalig) → Konto. Neue Konten sind reine Spieler: Heimat-Kampagne `plattform` (Marker, keine Rechte, in allen Kampagnenlisten ausgeblendet), keine Kampagnenmitgliedschaft, keine Plattformrolle, kein SL-Recht. Anmeldung danach ausdrücklich per Passwort.
- **Passwort vergessen** `/passwort-vergessen` → Mail mit Link `#<token>` (30 Min., einmalig) → neues Passwort, alle Sitzungen beendet, Bestätigungsmail. Der bisherige Weg über Admin-Links bleibt.
- **Einladung per Mail**: In `/zugang/verwaltung` Häkchen „Einladung direkt per E-Mail senden“ (SL der Kampagne oder Admin). Link bleibt zusätzlich einmalig sichtbar.
- **Google-Login** (OpenID Connect, Code-Flow mit PKCE, state, nonce, nur `openid email profile`): Knopf auf `/anmelden`; im Profil „Mit Google verbinden“ (nur mit aktuellem Passwort) und „Trennen“ (mit Passwort).
  - Bekanntes Google-Konto → Sitzung. Unbekannt und Registrierung offen → neues Spielerkonto ohne Passwort. Unbekannt, aber E-Mail existiert → **keine** automatische Verknüpfung (Hinweis „im Profil verbinden“). Registrierung zu → kein Konto.
  - ID-Token kommt direkt vom Token-Endpunkt (TLS); geprüft werden Aussteller, Zielgruppe, Ablauf, nonce und bestätigte E-Mail.
- **Betreiber-Dashboard**: Kennzahl „Registrierungen unbestätigt“ unter Warteliste.
- **Datenschutzerklärung**: Abschnitte zu Registrierung, E-Mail-Versand und Google erscheinen nur, wenn die Funktion eingeschaltet ist.
- **Migration `0022_auth_email_tokens.sql`** (nur `CREATE TABLE`/`CREATE INDEX`). Google braucht keine Migration (`auth_identities` erlaubt `google` schon).

## Schalter (alles fail-closed)

| Funktion | Voraussetzung |
|---|---|
| Mailversand | Build mit `CVK_EMAIL_SENDER=<adresse>@chroniplay.cc` → Binding `EMAIL` (nur diese Absenderadresse), Vars `MAIL_FROM`, `PUBLIC_ORIGIN`. Domain muss in Cloudflare Email Service eingerichtet sein. |
| Passwort vergessen, Einladungsmail | Mailversand |
| Registrierung (Formular und Google-Neukonten) | Mailversand **und** Worker-Variable `REGISTRATION_OPEN=1` |
| Google-Login | Worker-Secrets `GOOGLE_CLIENT_ID` und `GOOGLE_CLIENT_SECRET` |

Ohne diese Einstellungen verhält sich die Seite wie bisher (geschlossene Alpha).

## Sicherheit und Datenschutz

- Tokens nur im URL-Fragment, gespeichert nur als SHA-256. Unbestätigte Registrierungen werden nach Ablauf gelöscht; nach Bestätigung werden Passwort-Hash und Name aus dem Token-Eintrag überschrieben.
- Keine Kontenaufzählung: Registrierung und „Passwort vergessen“ antworten immer gleich; bei bekannter Adresse geht nur ein Hinweis an die Adresse selbst. Passwort-Hash wird auf jedem Weg berechnet.
- Drosselung: je Adresse/IP 5 Anfragen in 15 Minuten; höchstens 3 Mails je Zieladresse und Stunde. Google-Rückläufe mit Fehlern ebenso gedrosselt.
- Google-Flusscookie: HttpOnly, SameSite=Lax, Pfad `/api/auth/google`, 10 Minuten; ein Verbindungsfluss ist an das startende Konto gebunden.
- Alle Ereignisse in `auth_security_events` (`registration.verified`, `password.reset_requested`, `password.reset_by_mail`, `invitation.mailed`, `google.login/linked/unlinked/registered`).
- Lokale Testhilfen sind doppelt verriegelt: Mail-Postfach `/api/test/outbox` und Google-Attrappe nur bei `AUTH_ACCESS_ENVIRONMENT=local-test` und Loopback-Adresse.

## Prüfungen (beobachtet, lokal, synthetische Konten)

- `pnpm run typecheck` ok, `pnpm run lint` 0/0, `pnpm test` 982/982 (neu `tests/registration.test.mjs`, 7 Tests).
- `pnpm run test:integration:run`: 3.054 Prüfungen bestanden (neu `tests/registration-integration.mjs`: geschlossene Registrierung, Bestätigung, Rechte neuer Konten, Passwort per Mail, Einladungsmail, 29 Google-Prüfungen gegen eine lokale Attrappe `tests/fixtures/fake-google.mjs`).
- `pnpm run test:registration-open` gegen `scripts/test-local.mjs --access-alpha --registration-open --google-fake` (Port 8795): 23 Prüfungen bestanden (offene Registrierung Ende-zu-Ende, Drosselung, Google-Neukonto).
- Sichtprüfung per Playwright (Desktop, Mobil 390 px).

## Prüfgrenzen

- Kein echter Mailversand und kein echtes Google getestet. Für einen echten Google-Test lokal muss im Google-Client zusätzlich `http://localhost:8795/api/auth/google/callback` als Rücksprungadresse eingetragen sein; Client-ID und Secret nur auf dem Rechner des Eigentümers als lokale Umgebungsvariablen, nie im Repo oder Chat.
- Google-Client steht auf „Test“: nur eingetragene Testkonten können sich anmelden, bis der Eigentümer ihn veröffentlicht.

## Vor dem Livegang (nur mit Freigabe)

1. PR #156 zuerst. Danach Migration 0022 auf Produktions-D1.
2. Domain `chroniplay.cc` in Cloudflare Email Service einrichten (SPF/DKIM), Build mit `CVK_EMAIL_SENDER`.
3. `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` per `wrangler secret put` (Eigentümer).
4. `REGISTRATION_OPEN=1` erst, wenn die offene Registrierung gewollt ist.

## Nicht getan

Kein Merge, kein Deployment, keine Migration auf Produktion, keine Secrets angefasst.
