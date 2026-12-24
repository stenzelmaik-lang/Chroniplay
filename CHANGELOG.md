# Changelog

Was sich auf chroniplay.cc geändert hat, die neueste Version zuerst. Versionsschema `A.M.N` (siehe `docs/VERSIONIERUNG.md`). Technische Nachweise stehen in `docs/releases/`.

## [2.9.4] – 24.12.2026: 3D-Spieltisch und neue Regie
Nachweis: `docs/releases/2026-12-24-v2.9.4-spieltisch-3d-und-regie.md` · Worker `bb1613d5` · keine Migration
- **Spieltisch in 3D** an der bisherigen Stelle (Spielbereich → Sitzung): Figuren der eigenen Charaktere, Material und Zettel liegen auf dem Tisch und lassen sich verschieben, jeder wirft in die eigene Würfelschale.
- **Regie** im neuen Aussehen mit Tischkarte, alle Werkzeuge und Tastenkürzel bleiben.
- Auf jedem Gerät geht es zurück zur bisherigen Ansicht.
- Behoben: unsichtbare Fenster aus Inventar und Notizbuch am Tisch, gesperrte Zettel nach dem Löschen, fehlende spontane Szenen in der Szenenleiste.
- Die Versionen 2.9.0 bis 2.9.3 sind hier noch nicht nachgetragen.

## [2.8.14] – 06.12.2026: Gegnerkatalog mit Bildern
Nachweis: `docs/releases/2026-12-06-v2.8.14-gegnerkatalog.md` · Worker `2ab1e4bb` · keine Migration
- **65 Gegner-Basisfiguren** in 10 Gruppen, Gefahr 1–5, Werte nach V20 geprüft, Vorschau in Vorbereitung und Regie (#164).
- **Bilder je Figur:** Halbkörper nur für die SL, Ganzkörper erst am Tisch, wenn die SL die Figur ausspielt; Galeriebereich „Gegnerfiguren“ (#164).
- Enthält die bereits live gestellte Zuflucht V2 (#163, Worker `c0c7b102`); nicht enthalten: #162.

## [2.8.13] – 05.12.2026: Login Phase 2 (vorbereitet, ausgeschaltet)
Nachweis: `docs/releases/2026-12-05-v2.8.13-login-phase-2.md` · Worker `6fc19bfc` · Migration 0022 (nur neue Tabelle)
- Registrierung, Passwort vergessen per Mail, Einladung per Mail und Google-Login sind eingebaut, bleiben aber aus, bis Mailversand und Google-Schlüssel eingerichtet sind (#159).

## [2.8.12] – 05.12.2026: Reaktionspult und Betreiber-Dashboard
Nachweis: `docs/releases/2026-12-05-v2.8.12-reaktionspult-betreiber.md` · Worker `941790fe` · Migration 0021 (nur neue Tabellen)
- **Live-Regie als Reaktionspult** mit Wechselkarten (#160).
- **SL-Zugang anfragen** im Profil und eigenes **Betreiber-Dashboard** `/admin` (#156). Zugang nur für das Eigentümerkonto.
- Zwei veraltete Browser-Tests an heutige Bedienwege angepasst (#158).

## [2.8.11] – 05.12.2026: Regie-Führung
Nachweis: `docs/releases/2026-12-05-v2.8.11-regie-cp001-cp002.md` · Worker `e8f3013c` · keine Migration
- Rücksprung aus der Regie in Buch, Abend und Szene; Abendstatus im Regie-Kopf; Materialzustände; Pager und Atmosphäre neben der Erzählung (#154).

## [2.8.10] – 05.12.2026: Schnellere öffentliche Seiten, Regie-Werkbank, Orte-Werkstatt 2
Nachweis: `docs/releases/2026-12-05-v2.8.10-oeffentliche-seiten-regie-orte.md` · Worker `5274db34` · keine Migration
- Öffentliche Seiten laden Bilder als WebP (5,6 MB → 0,35 MB), öffentliche Welt nutzt Vorschaubilder (#150).
- Regie: Werkbank-Inhalte kommen an, 8 Fehler behoben (#151).
- Orte-Werkstatt 2: flache Gliederung, Löschen mit Rückgängig, Umsortieren (#152).
- Integrationstests brechen nicht mehr mit „other side closed“ ab (#153).

## [2.8.9] – 01.12.2026: Szenenkarte
Nachweis: `docs/releases/2026-12-01-v2.8.9-szenenkarte.md` (PR #147) · Worker `2dfdfcb8` · keine Migration
- **Neue Szenenkarte im Szenenablauf:** Nummer, Stand, Szenenbild, Spielzeit, Schauplatz, Überblick, Handlungsstränge, acht Inhaltsbereiche mit Haken, NPCs, Material, Priorität und mögliche Folgeszene (#146).
- **Kurzinfo als Fenster** mit allen Übersichtsinfos der Szene; Fußleiste mit Pfeilen, Griff und ⋯-Menü (#146).

## [2.8.8] – 01.12.2026: Strang-Seite
Nachweis: `docs/releases/2026-12-01-v2.8.8-strang-seite.md` · Worker `7d842713` · keine Migration
- **Strang-Seite:** Steckbrief mit Art, Stand, Buch und „Worum geht es?“; Szenen zuordnen und Fäden hinzufügen über Auswahlmenüs (#144).

## [2.8.7] – 01.12.2026: Chronik mit Arbeitsebene
Nachweis: `docs/releases/2026-12-01-v2.8.7-chronik-arbeitsebene.md` · Worker `599a280c` · keine Migration
- **Arbeitsebene oben auf der Chronik:** nächster Abend, Handlungsstränge und zuletzt bearbeitet in einer Reihe (#142).
- **Archiv** über ⋯ › Archiv öffnen. Behoben: Die Lösch-Rückfrage liegt immer über geöffneten Fenstern (#142).

## [2.8.6] – 01.12.2026: Kartensystem
Nachweis: `docs/releases/2026-12-01-v2.8.6-kartensystem.md` · Worker `cc14bcf9` · keine Migration
- **Lesbare Texte** mit Betonung, Listen und Überschriften in Karten, Buchkopf, Buch-Akte und Abendplan; HTML wird nie ausgeführt (#140).
- Größere Buchkarten mit Kennzahlen, Spielabend-Karten mit Szenenvorschau, Handlungsstränge in denselben Karten (#140).

## [2.8.5] – 30.11.2026: Storyboard Seite 2 (Buch) und Szene 00
Nachweis: `docs/releases/2026-11-30-v2.8.5-buch-seite-szene-00.md` · Worker `2fb3151e` · keine Migration
- **Buch-Ebene:** Buchkopf mit Titelbild, Buch-Akte als Dialog, ein Raster für alle Spielabende, interaktives Handlungsnetz (#137).
- **Szene 00:** Begrüßung am Tisch statt leerer Bühne, solange keine Szene läuft (#138).

## [2.8.4] – 30.11.2026: Storyboard Seite 1 (Chronik)
Nachweis: `docs/releases/2026-11-30-v2.8.4-storyboard-seite-1.md` · Worker `2ced101d` · keine Migration
- Schlanker Kopf, „Als Nächstes“, EP-Abrechnung als eigener Bereich, Buchkarten mit Titelbild, Archivieren und Löschen direkt auf den Karten (#135).

## [2.8.3] – 29.11.2026: Aufräumen, Buch-Akte, Archiv
Nachweis: `docs/releases/2026-11-29-v2.8.3-aufraeumen-storyboard.md` · Worker `b87de71e` · keine Migration
- **Vorbereitung ist nur noch das Storyboard;** die klassische Ansicht ist entfernt (#132).
- **Buch-Akte** und **Archiv** im Storyboard; behoben: falsche Szene nach „Zurück“ während des Ladens, Überlauf auf dem Handy.
- Technisch: 89 ungenutzte Dateien und 11 npm-Pakete entfernt, Lint ohne Warnungen, `pnpm test` führt alle Unit-Tests aus (#130, #131).

## [2.8.2] – 28.11.2026: Erkenntnis-Karten
Nachweis: `docs/releases/2026-11-28-v2.8.2-erkenntnis-karten.md` · Worker `9a428f4d` · keine Migration
- Erkenntnis-Karten und „Ortswissen durchsuchen“ im Spieler-Ortsdossier neu gestaltet (#128).

## [2.8.1] – 28.11.2026: Orte-Werkstatt
Nachweis: `docs/releases/2026-11-28-v2.8.1-orte-erkenntnisse.md` · Worker `53d10c53` · keine Migration
- Erkenntnis-Text bleibt beim richtigen Eintrag; Speichern bricht ab, wenn der geladene Text nicht zum offenen Eintrag gehört; Ortsbaum aufgeräumt (#126).

## [2.8.0] – 28.11.2026: Öffentliche Welt mit Bildern
Nachweis: `docs/releases/2026-11-28-v2.8.0-oeffentliche-welt-bilder.md` · Worker `9448c6ab` · keine Migration
- `/kampagne/welt` als kuratierter Einblick mit Bildern; zentrale Freigabeliste im Command Center (#124).

## [2.7.0] – 27.11.2026: Öffentliche Welt
Nachweis: `docs/releases/2026-11-27-v2.7.0-oeffentliche-welt.md` · Worker `4454de63` · keine Migration
- Kachel „Die Welt“ und Leseseite für Gäste. Öffentlich erscheint nur, was die SL markiert hat und die Gruppe bereits kennt (#122).

## [2.6.0] – 26.11.2026: Orte für Spieler
Nachweis: `docs/releases/2026-11-26-v2.6.0-orte-spieleransicht.md` · Worker `b7fd1157` · keine Migration
- Zustand im Ortskopf und Erkenntnisse als Karten in der Spieleransicht (#120).

## [2.5.9] – 26.11.2026: Schauplätze ohne SL-Werkzeuge
Nachweis: `docs/releases/2026-11-26-v2.5.9-schauplaetze-spieler.md` · Worker `703f9cb6` · keine Migration
- Schauplätze ist reiner Spielerbereich; Ortsaktionen liegen im Command Center (#118).

## [2.5.8] – 26.11.2026: Hauptort-Wechsel repariert
Nachweis: `docs/releases/2026-11-26-v2.5.8-orte-hauptort.md` · Worker `bfe09599` · keine Migration
- Hauptort-Wechsel im Orte-Modul repariert, „Neuer Hauptort“ als eigener Knopf (#117).

## [2.5.7] – 26.11.2026: Szenenwerkstatt 2.0, Orte-Meilensteine, Regie-Studio
Nachweis: `docs/releases/2026-11-26-v2.5.7-szenenwerkstatt-orte-regie.md` · Worker `9e504f2b` · keine Migration
- Orte mit Meilensteinen und Entdeckungsschritten, Szenenwerkstatt 2.0, Orte in der Regie bedienbar, Ambiente-Player auf dem Handy kleiner (#115).

## [2.5.6] – 26.11.2026: Regie-Werkbank für Visionen
Tag `v2.5.6` · Worker `25383441` · Nachweis fehlt
- Regie-Werkbank für Visionen im Ersteller (#114).

## [2.5.5] – 25.11.2026: Vision Engine
Nachweis: `docs/releases/2026-11-25-v2.5.5-vision-engine.md` · Tag `v2.5.5` · Worker `7e61c20b` · keine Migration
- **Vision Engine:** Visionen treten wolkig aus lebendigem Nebel, ohne sichtbare Bildkanten, mit eigener Effektsprache je Visionstyp, frei stehender Schrift und Ton auf demselben Zeitplan (#112).
- **Regie im Ersteller:** neue Visionen mit Live-Bühne, Brennpunkt und geschütztem Kern je Bild, Platz, Größe, Nachhall-Wort, Eintauchen und Schlusssatz. Bestehende Visionen bleiben unverändert („Regie einrichten“ auf Wunsch) (#112).
- **Bilder getrennt:** Eine Vision zeigt nur ihre eigenen Bilder, alle anderen bleiben in der Galerie (#112).

## [2.5.4] – 25.11.2026: Profil
Worker `d9257fa3` · Release durch ChatGPT, Nachweis folgt
- **Profil modernisiert:** Spielerprofil, eigener Avatar, Profilmotive und kampagnenbezogene Moderation (#111).

## [2.5.3] – 24.11.2026: Rubikwürfel, Zuschauen, Spielbox
Nachweis: `docs/releases/2026-11-24-v2.5.3-wuerfel-spielbox.md` · Tag `v2.5.3` · Worker `701370e4` · Migration `0020`
- **Rubikwürfel in der Spielpause:** alle 12 Drehungen vorwärts und rückwärts, Timer ab dem ersten Zug, Konfetti beim Lösen, eigene Bestenliste (#109).
- **Zuschauen:** Am laufenden Spielabend lädst du andere ein, deinem Würfel live zuzusehen (#109).
- **Spielbox:** öffentliche Seite `/spielbox` mit dem Würfel, ohne Anmeldung, Bestzeiten nur im eigenen Browser (#109).
- **Visionenplayer:** filmische Bildblitze (#108).

## [2.5.2] – 24.11.2026: Voice-Ton
Nachweis: `docs/releases/2026-11-24-v2.5.2-voice-ton.md` · Tag `v2.5.2` · Worker `2631adec`
- **Voice am Spieltisch:** Man hört jetzt die anderen. Vorher sendete das Mikrofon, aber die Stimmen wurden nicht abgespielt (#106).

## [2.5.1] – 24.11.2026: Vorschaubilder und Feedback
Nachweis: `docs/releases/2026-11-24-v2.5.1-vorschau-feedback.md` · Tag `v2.5.1` · Worker `f90dc917` · Migration `0019`
- **Feedback & Fehler melden** im Profil: Fehler, Ideen und Feedback gehen direkt an die Spielleitung, mit Status und Antwort. Die SL bekommt eine Übersicht zum Abarbeiten (Issue #5).
- **Schneller:** NPC-Karten, Figurenlisten, Galerie und Zuflucht laden kleine Vorschaubilder statt der Originale. Auf der NPC-Seite sind es 1,1 MB statt rund 46 MB für 23 Bilder.
- Cloudflare „Workers Builds“ vom Repo getrennt: kein rotes Häkchen mehr, kein automatisches Veröffentlichen.
- CI auf zwei Prüfungen zusammengelegt („ChroniPlay · Prüfung“, „ChroniPlay · Windows“). Server-, Browser- und Lockfile-Teile laufen nur bei betroffenen Dateien, Doku-PRs ohne Prüfung (`docs/CI.md`).
- Statusblock im README, dieses Changelog.

## [2.5.0] – 24.11.2026: Schnitt für Alpha 2.5
Nachweis: `docs/releases/2026-11-24-v2.5.0-schnitt.md` · Tag `v2.5.0` · Worker `81993d8f`
- **Sicherheit:** Schutz-Header für alle Seiten. HTTPS wird erzwungen, kein Einbetten in fremde Seiten, Kamera und Mikrofon nur für ChroniPlay.
- **Voice am Spieltisch:** schneller, weil beim Sprechen nur noch das betroffene Profilbild neu gezeichnet wird.
- **Handy:** Die Links im Footer sind größer und leichter zu tippen.
- **GitHub:** Das Repository heißt jetzt `Chroniplay`. Website-Links und die Weiterleitung des Entwicklertagebuchs nach Discord sind angepasst.
- **Aufgeräumt:** 83 erledigte Branches gelöscht und archiviert, Lint-Fehler behoben, der rote Browser-Test repariert.

## Vor 2.5: Alpha 2.0 (Oktober bis November 2026)
Zusammengefasst aus den Release-Nachweisen in `docs/releases/`.
- **23.11.:**
  - Voice am Spieltisch für Chronik von Kleve: nur Sprache, Steuerung in der oberen Leiste, goldener Ring beim Sprechen.
  - Startseite mit Community-Bereich, FAQ, Entwicklungsstand, Impressum, Datenschutz und SEO.
  - Google Search Console verifiziert.
- **22.11.:** Performance und Stabilität (P1).
- **21.11.:**
  - HUD-Teile am Spieltisch einklappbar.
  - Name in der Kopfleiste wählbar.
  - Galerie zeigt nur eigene Bilder.
  - Auswahl in der Spielpause.
- **15.11.:** Storyboard als neue Vorbereitung („Bücher und Kampagnen“).
- **10. bis 12.11.:** EP-System, Engagement-EP, MVP-Abstimmung, Gefallen und Schulden (Issues #74 bis #77).
- **9.11.:**
  - Zuflucht und Navigation.
  - Charakter-Galerie, Chronik-Zeitstrahl, Rückblicke mit Abstimmung.
  - Live-Regie für Spieler.
  - Notizbuch-Design und Tisch-Panels.
- **7.11.:** Abenteuerjournal (später wieder entfernt).
- **28. bis 31.10.:** Spieltisch 2.0, Galerie und Material, W10-Würfel.
- **12.10.:** Spieltisch.
- **2.10.:** Inventar 2.
- **Ende September:** Pre-Alpha v0.1.035 bis v0.1.037, Rollen und Zugang für die geschlossene Alpha.
