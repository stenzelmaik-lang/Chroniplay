# Plattform-Öffnung: Anmeldung, SL-Freigabe, Kampagnen-Sandbox

Stand 05.12.2026 · Claude · Basis `main` @ ce1c1c0 (2.8.10 live, 2.8.11 mit #154 im Rollout)

Ziel des Eigentümers: ChroniPlay für viele Spielleitungen öffnen.

1. Anmeldung mit Google und manuell (E-Mail/Passwort). Neue Konten sind Spieler.
2. Im Profil fragt ein Spieler SL-Zugang beim Betreiber an.
3. Admin-Bereich: Betreiber sieht Konten und Anfragen, gibt SL-Zugang frei oder lehnt ab.
4. Freigegebene SL bauen eigene Kampagnen, lose von „Chronik von Kleve“ gelöst. Kleve läuft mit allen Daten, Konten und Medien unverändert weiter.

## 1. Ist-Stand (geprüft im Code)

**Gut vorbereitet, wird weiterverwendet**

- Konten: `auth_users`, `auth_identities` (Provider-Check erlaubt bereits `local`, `google`, `discord`), `auth_sessions` (HttpOnly-Cookie, SHA-256 des Tokens), Rate-Limits, `auth_security_events`, PBKDF2 mit 600k Runden (`server/password-hash.ts`).
- Rollen: `platform_roles` (nur `platform_admin`), `campaign_memberships` (Kampagne × Mitglied, Rollen `campaign_owner`, `campaign_gm`, `campaign_editor`, `player`, Status `pending/active/blocked`, Versionsfeld), Audit `role_audit_events` (unveränderlich).
- `server/role-resolver.ts` trennt Plattform- und Kampagnenrolle sauber; Plattformadmin bekommt keine Kampagnenrechte geschenkt.
- Einladungen und Passwort-Wiederherstellung über persönliche Links (`server/alpha-access.ts`), bereits je Kampagne.
- Admin-Ansätze: `/zugang/benutzer` (Konten, Rollenwechsel Spieler↔SL), `/zugang/verwaltung` (Einladungen, Sperren, Wiederherstellung).
- Fast alle Inhaltstabellen tragen `campaign_id` (records, files, entities, knowledge, relationships, world_events, location_*, played_sessions, xp_*, engagement_*, favor_*, feedback, spielpause). Settings-Schlüssel sind überwiegend mit der Kampagne präfixiert.

**Fest verdrahtet / Hürden**

| Stelle | Befund | Folge |
|---|---|---|
| `server/access.ts` `actor()` | setzt immer `KLEVE_CAMPAIGN_ID` | Alle ~86 Routen arbeiten nur in Kleve. Das ist zugleich der eine Hebel für Mandantentrennung. |
| `app/api/auth/register` | absichtlich 404 (geschlossene Alpha) | Keine Selbstregistrierung. |
| `currentUser()`/Login | verlangt `auth_member_links` und `email_verified_at` | Jedes neue Konto braucht ein Mitglied und eine bestätigte Adresse. |
| `members.campaign_id` | NOT NULL, Standard Kleve | Ein Mitglied hat eine „Heimatkampagne“; Mitgliedschaften in weiteren Kampagnen laufen schon über `campaign_memberships`. |
| `platform_roles` | CHECK erlaubt nur `platform_admin` | Neue Plattformrechte brauchen eine eigene Tabelle (SQLite-CHECK nicht additiv änderbar). |
| `reauthenticate()` | Adminaktionen verlangen das Passwort | Reine Google-Konten können keine Adminaktionen bestätigen. Admin behält ein Passwort. |
| `codex_sections` | ohne `campaign_id` | Regelbücher dürfen nie in fremden Kampagnen erscheinen (Rechte). Muss vor Phase 3 auf Kleve begrenzt werden. |
| `domain/clan-config.ts`, Charakterbogen | V20-Clans nur für Kleve | Neue Kampagnen sind settingneutral; Bogenvorlagen später. |
| Öffentliche Welt `/kampagne/welt`, `/api/public-world` | fest Kleve | Bleibt bewusst das Schaufenster; kein Handlungsbedarf. |
| Oberfläche | an 4 Stellen `campaignId === 'chronik-von-kleve'` für Namen | Kampagnenname künftig aus der Datenbank. |

## 2. Architektur

### Identität

- **Konto** (`auth_users`) = Mensch, mit beliebig vielen **Identitäten** (`local`, `google`).
- **Mitglied** (`members`) = Spielerperson; ein Konto ↔ ein Mitglied (bestehende, unveränderliche Verknüpfung). Bestehende Kleve-Konten bleiben exakt so.
- Neue Konten erhalten ein Mitglied mit Heimatkampagne `plattform` (Systemeintrag ohne Inhalte, Annahme A1) und **keine** Kampagnenmitgliedschaft. Ohne aktive Mitgliedschaft liefert `actor()` 403; Profil und Anfrage laufen über `account()`, das keine Kampagne braucht.

### Rechte (serverseitig, drei Ebenen)

1. Plattform: `platform_admin` (bestehend) und neu `campaign_creator` in eigener Tabelle `platform_entitlements` (Freigabe, Widerruf, wer, wann, Version).
2. Kampagne: `campaign_memberships` wie bisher. Wer eine Kampagne anlegt, wird `campaign_owner`.
3. Inhalt: bestehende Sichtbarkeiten (`private`/`group`/`sl`) und Projektionen, unverändert.

### Aktive Kampagne und Mandantentrennung

- `actor()` liest die gewählte Kampagne aus einem Cookie `chroniplay_campaign`, prüft serverseitig eine **aktive Mitgliedschaft** und fällt sonst auf Kleve (wenn Mitglied) bzw. die erste aktive Mitgliedschaft zurück. Für heutige Kleve-Konten ändert sich nichts.
- Weil alle Routen über `actor()` gehen, erben sie die Trennung. Vor Phase 3 werden alle Abfragen ohne `campaign_id`-Filter geprüft (Stichprobe: 34 Zeilen ohne Filter in derselben Zeile, meist mehrzeilige Abfragen mit Filter) und R2-Schlüssel, Settings-Schlüssel und Codex abgesichert.
- Neue Integrationstests mit **zwei Kampagnen**: SL von B sieht nichts von A, Spieler von A nichts von B, gefälschte Kampagnen-IDs im Cookie greifen nicht.

### Anmeldung

- **Manuell:** `/api/auth/register` (E-Mail, Name, Passwort ≥ 12). Konto ist erst nach Bestätigungslink aktiv (`email_verified_at`). Versand: siehe offene Entscheidung E1. Gleiche Antwort für vorhandene Adressen (keine Konto-Enumeration), Rate-Limit, optional Cloudflare Turnstile (kostenlos) gegen Bots.
- **Google:** OpenID Connect, Authorization-Code-Flow mit PKCE, `state` und `nonce` in kurzlebigem HttpOnly-Cookie; Code-Tausch serverseitig mit Client-Secret (Worker-Secret, nie im Repo); geprüft werden `iss`, `aud`, `exp`, `nonce`, `email_verified`. Keine neue Abhängigkeit.
- **Verknüpfung:** Gibt es schon ein Konto mit derselben Adresse, wird Google **nicht automatisch** verknüpft (Schutz der bestehenden Kleve-Konten). Man meldet sich mit Passwort an und verbindet Google im Profil (Annahme A2).

### SL-Freigabe und Admin

- Tabelle `gm_access_requests` (eine offene Anfrage je Konto, Nachricht, Status `pending/approved/rejected/withdrawn`, Entscheidung mit Begründung, Version).
- Freigabe schreibt atomar Anfrage + `platform_entitlements` + Sicherheitsereignis. Widerruf möglich; bestehende Kampagnen bleiben dann erhalten, nur neue Anlagen sind gesperrt.
- Eigenes Betreiber-Dashboard `/admin` (Wunsch des Eigentümers: neues Dashboard, nicht in bestehende Seiten eingehängt): Übersicht, Nutzer & Wachstum, Warteliste & Anfragen, Konten (Kampagne zuordnen, Rolle Spieler↔SL, Zugang pausieren), Kampagnen, Server & Traffic (Cloudflare-Analytics optional), Sicherheit. Zugang nur für das Betreiberkonto: `platform_admin` + `OPERATOR_ACCOUNT_IDS` + Passwort-Freigabe je Sitzung.
- SL-Einladungen: Einladungslinks je Kampagne gibt es bereits (`/zugang/verwaltung`, für neue Konten). Versand per E-Mail kommt mit Phase 2 (Cloudflare Email Service), Einladung bestehender Konten mit Phase 4.

### Kampagnen-Sandbox

- `campaigns` additiv erweitert: `kind` (`legacy`/`sandbox`/`system`), `owner_member_id`, `status` (`active`/`archived`), `description`, `updated_at`.
- `POST /api/campaigns` nur mit `campaign_creator`; legt Kampagne + Owner-Mitgliedschaft atomar an. Grenze je SL (Vorschlag 3) gegen Kosten und Missbrauch.
- Kampagnenwahl im Profil und in der Kopfzeile. Spieler kommen über die bestehenden Einladungslinks hinein; neu: Einladung auch für **bestehende Konten** (heute 409).
- Neue Kampagnen starten leer und settingneutral; keine V20-Clans, kein Kleve-Codex.

### Kosten

Keine neuen Dienste außer E-Mail (E1). D1/R2-Wachstum begrenzt über Kampagnen-Limit; später Speicherkontingent je Kampagne.

## 3. Phasen (je ein kleiner PR)

| Phase | Inhalt | Migration | Abhängig von |
|---|---|---|---|
| **1** ✔ PR | SL-Zugang anfragen (Profil) + eigenes Betreiber-Dashboard `/admin` (Übersicht, SL-Anfragen, Konten mit Kampagnenzuordnung/Pause, Kampagnen, Kennzahlen, Diagramme, Server & Traffic, Sicherheit; Betreiber-Schloss), Tabellen `gm_access_requests`, `platform_entitlements`, `admin_elevations` | 0021 additiv | – |
| **2** ✔ lokal | Offene Registrierung manuell + E-Mail-Bestätigung; Google-Login; Google im Profil verbinden; Systemkampagne `plattform` | 0022 additiv | E1, Google-Zugangsdaten (Nutzer) |
| **3** | Aktive Kampagne in `actor()`, Mandanten-Audit, Codex auf Kleve begrenzen, Zwei-Kampagnen-Tests | evtl. 0023 | 1 |
| **4** | Kampagne anlegen/archivieren, Kampagnenwahl, Einladung bestehender Konten, Limit | 0023/0024 additiv | 3 |

Jede Migration: nur `CREATE TABLE`/`ADD COLUMN`/`CREATE INDEX`, kein Umbau bestehender Tabellen; Rückfall = Worker-Vorversion, die neuen Tabellen stören alten Code nicht. Test zuerst auf isolierter lokaler D1.

## 4. Offene Entscheidungen und Annahmen

- **E1 entschieden (05.12.):** Cloudflare Email Service. Workers Paid ist vorhanden (3.000 Mails/Monat inklusive, danach 0,35 $/1.000; Versand ist Beta).
- **E2 Google Cloud Console** (nur der Eigentümer): Projekt anlegen, OAuth-Zustimmungsbildschirm (extern, App-Name ChroniPlay, Datenschutz-/Impressum-Links, Bereiche `openid email profile`), OAuth-Client „Webanwendung“ mit Weiterleitungs-URI `https://chroniplay.cc/api/auth/google/callback` (lokal `http://localhost:<port>/api/auth/google/callback`). Client-ID und -Secret als Worker-Secrets `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` hinterlegen (`wrangler secret put`), nie im Chat oder Repo.
- **A1** Neue Konten bekommen die Systemkampagne `plattform` als Heimat (wegen `members.campaign_id NOT NULL`).
- **A2** Keine automatische Google-Verknüpfung bestehender Konten.
- **A3** Kampagnen-Limit 3 je SL.
- **Datenschutz:** Datenschutzerklärung um Google-Anmeldung und E-Mail-Versand ergänzen, bevor Phase 2 live geht.
