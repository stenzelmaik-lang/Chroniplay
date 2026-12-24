# 3D-Spieltisch und neue Regie in der bestehenden Sitzung (Übergabe 24.12.2026)

- **Auftrag (Eigentümer, 23.12.2026):** Das bestehende System mit dem neuen verbinden. Der Prototyp von Tisch und Regie wird mit den vorhandenen Daten verknüpft und eingebaut, das Bestehende wird verbessert und nicht ersetzt. „Achte darauf, dass du keinen Datenverlust machst.“
- **Ausgeführt von:** Claude Code
- **Branch:** `claude/spieltisch-verbinden` (seit 24.12.2026 auf GitHub, ohne Pull Request)
- **Basis:** `07a571c` (Stand der Live-Fassung 2.9.3), nicht `main` (2.9.0)
- **Geprüfter Stand:** `fa2ec4d`. Nicht jede Prüfung lief genau an diesem Commit, der Abschnitt „Prüfungen“ nennt den jeweiligen Stand. Alles seit `554adcb` betrifft nur die Anzeige der neuen Ansicht, Unit-Tests und Kommentare.
- **Abgleich mit D.I.T.O.:** Plan `1dfb407957dc-r1` wurde am 23.12. gemeldet, eine Antwort liegt nicht vor. Der Eigentümer hat den Beginn ohne Antwort freigegeben. Das ist keine fachliche Freigabe.
- **Live:** seit 24.12.2026, 09:53 Uhr als 2.9.4 (Commit `944189b`), vom Eigentümer freigegeben. Nachweis: `docs/releases/2026-12-24-v2.9.4-spieltisch-3d-und-regie.md`.
- **Nicht getan:** kein Pull Request, kein Merge, keine Migration, keine Änderung an Produktionsdaten.

## Was sich ändert

| Wo | Bisher | Neu |
|---|---|---|
| `/spielbereich?bereich=sitzung` (laufender Abend) | flache Bühne | 3D-Tisch: Szenenbild auf der Tischplatte, Spielerfiguren und NPCs als Aufsteller, Bilder, Briefe, Gegenstände und Zettel liegen auf dem Tisch, Würfelschale mit Physik. |
| `/sl/regie` | Reaktionspult | dasselbe Pult mit neuem Aussehen und einer **Tischkarte**: Die Spielleitung sieht den Tisch von oben und zieht dort Figuren und Dinge an ihren Platz. Werkzeuge öffnen rechts, die Tischkarte bleibt sichtbar. Ab 1360 Pixeln Fensterbreite steht sie neben den Karten der Runde. |

- **Umschalten je Gerät:** Die neue Ansicht ist der Standard. Zurück geht es am Tisch über „Bisherige Ansicht“ im Menü oben links, in der Regie oben rechts. Tisch und Regie werden getrennt gewählt. Die Wahl liegt nur im Browser (`chroniplay:tisch-ansicht`, `chroniplay:regie-ansicht`).
- **Schwache Geräte:** Ohne WebGL und ohne Grafikkarte (der Prozessor müsste zeichnen) erscheint die bisherige Bühne von selbst, mit einem Hinweis. Ohne Grafikkarte lässt sich der 3D-Tisch trotzdem über „3D-Tisch“ in der Leiste wählen.
- **Wenig Bewegung:** Würfel und Kamera stehen sofort in der Endlage.
- **Würfeln:** Wer würfelt, nimmt die Würfel in die Hand und wirft sie selbst. Erst der Wurf schickt den vorhandenen Befehl. Das Ergebnis entsteht wie bisher einmal auf dem Server, die Animation zeigt es nur.
- **Figuren:** Das eigene Bild (Porträt oder Galerie) wird im Browser freigestellt und steht als Aufsteller auf dem Tisch. Der Zuschnitt selbst wird nicht gespeichert. Ohne Bild steht dort ein Schattenriss.
- **Kleine Vorschaubilder:** Fehlt zu einem Figurenbild die kleine Fassung, legt der Browser der Besitzerin oder des Besitzers sie ab. Das ist derselbe Weg, den die Galerie heute schon nutzt (`POST /api/files?thumb=…`). Das Original bleibt unberührt.
- **Inventar:** In der neuen Ansicht richtet es sich nach der Breite seines eigenen Fensters und bekommt am Tisch bis zu 1080 statt 600 Pixel. Seitliches Rollen entfällt. Regeln und Bestand sind unverändert.
- **Erzählung am Tisch:** Die Spielleitung kann den freigegebenen Text am 3D-Tisch jetzt nur für sich einklappen. Bisher ging nur „Für alle entfernen“.
- **Regie ohne gewählte Szene:** Szenen der Kampagne, Abendfolge, Material, Tischkarte und Zustände stehen direkt bereit.
- **Regie-Fenster vom Browser gesperrt:** Am neuen Tisch erscheint ein Hinweis mit einem Link zur Regie.
- **Ortskarte am Tisch:** zeigt zusätzlich die Bereiche und Räume, die der Runde schon freigegeben sind („Was ihr dort kennt“).

Alle vorhandenen Bausteine (Teilnehmerleiste, Sprachchat, Schubladen, Proben, Pager, Visionen und Briefe, Zustände, Karte, Notizbuch, Spielpause, Musik, Zeichnen) sind dieselben Komponenten mit denselben Befehlen. Am neuen Tisch bekommen sie nur ein anderes Aussehen. Die bisherige Ansicht sieht aus wie vorher. Dazugekommen sind je ein Knopf zum Wechseln und drei Fehlerbehebungen (siehe „Fehler, die es auch in der heutigen Fassung gibt“).

## Daten

1. **Jede Sache hat genau einen Ort.** Szene, Hintergrund, Gegenstände, NPCs, Zettel, Zeichnung, Würfe, Proben, Pager, Zustellungen und Zustände bleiben, wo sie sind, und werden nur mit den vorhandenen Befehlen geändert. Die Lage auf dem 3D-Tisch wird aus dem vorhandenen `rect` berechnet und beim Verschieben als `move` zurückgeschrieben.
2. **Neu gespeichert** werden nur die Plätze der Spielerfiguren sowie Lage, Stoff und Metall der eigenen Würfelschale, zusammen in **einem** Eintrag der vorhandenen Tabelle `settings`: `live-tabletop:<Kampagne>:<Abend>`. Keine Migration.
3. **Nicht lesbarer Stand** wird nie als leer behandelt und nie überschrieben: Der Tisch zeigt Standardplätze, Änderungen werden mit 409 abgelehnt. Unbekannte Felder bleiben beim Schreiben erhalten.
4. **Kein Löschbefehl.** Beenden und Neustarten des Abends lassen den Eintrag stehen.
5. **Rückfall:** Die Fassung 2.9.3 kennt den Eintrag nicht und liest alles Übrige unverändert.
6. Der Kampagnenexport (`server/campaign-export.ts`) enthält `settings` heute nicht, also auch diesen Eintrag nicht. Eine vollständige Datenbanksicherung enthält ihn.

### Datenvergleich

Verglichen wurden vollständige Abzüge aller Tabellen und der Dateiliste, vor und nach einem gespielten Abend mit erfundenen Konten. Gespielt wurde über die neue Oberfläche in vier Fenstern (Spielleitung am Tisch, Regie, zwei Spielende, eine Person davon am Handy-Format): 33 Aktionen, 108 Schreibanfragen.

| Probe | Ergebnis |
|---|---|
| Vorher gegen nachher | Keine Zeile und keine Datei fehlt. |
| Dieselben Befehle in der unveränderten Fassung 2.9.3 nachgespielt (ohne die vier neuen) | 104 von 104 mit demselben Status. Die Endbestände unterscheiden sich nur in Uhrzeiten (53 Stellen), Augenzahlen (39) und zufälligen Kennungen, dazu der eine neue Eintrag. Protokollzeilen je Art sind gleich viele. |
| Rückfall auf 2.9.3 mitten im laufenden Abend | Abend öffnet sich, vier Aktionen angenommen, der neue Eintrag bleibt Zeichen für Zeichen gleich. Danach zurück zur neuen Fassung: Figuren stehen wie zuvor. |
| 119 Leseanfragen von Tisch und Regie an beide Fassungen, gleicher Bestand (Spielende, Spielleitung, nicht angemeldet) | Alle 119 Antworten Zeichen für Zeichen gleich, solange `tabletop=1` nicht gesetzt ist. An `8ba5031` wiederholt, seither ist der Server unverändert. |

Drei der 108 Anfragen (`leave` nach dem Ende des Abends) antworten mit 404, genau wie heute.

## Server

- `POST /api/live-tabletop` (neu): `placeFigure {characterId,u,v}` und `setTray {cloth?,metal?,spot?}`. Spielende bewegen nur die eigene Figur und gestalten nur die eigene Schale, die Spielleitung bewegt alle Figuren. Verborgene Figuren gibt es für Spielende nicht (404). Falsche Herkunft 403, alter Lauf 409, nicht angemeldet 401.
- `GET /api/live-stage?…&tabletop=1`: zusätzlicher Teil `tabletop`, dazu für die Spielleitung die Bilder der Szenenkarten. Ohne den Parameter bleibt die Antwort Zeichen für Zeichen gleich. Mehraufwand: eine Zeile aus `settings` je Abfrage.
- `GET /api/live-participants?view=figure-image&…&size=thumb`: kleine Fassung eines freigegebenen Figurenbilds. Gleiche Berechtigung wie das große Bild.
- Elf Dateien unter `server/`, `app/api/` und `domain/`, +150/−16 Zeilen. Alles Übrige liegt in der Oberfläche.

## Dateien

- neu: `domain/live-tabletop.ts`, `server/live-tabletop.ts`, `app/api/live-tabletop/route.ts`, Ordner `app/spielbereich/modules/spieltisch/tabletop/`, `public/spieltisch/tisch.webp` (Tisch ohne Szenenbild, 300 KB, aus dem Bildbestand des Eigentümers)
- geändert: `stage.tsx`, `regie-window.tsx`, `regie-studio.tsx`, `regie-pult.tsx`, `live-check-panel.tsx`, `participants.tsx`, `vitals.tsx`, `table-map.tsx` und weitere Bausteine am Tisch, dazu `components/ui/dialog.tsx` und `alert-dialog.tsx` (Rückfragen öffnen in der Ebene des Tisches, sonst wie bisher auf der Seite). Das neue Aussehen steht jeweils am Ende der eigenen CSS-Datei und gilt nur unter `[data-view=tabletop]` (Tisch) und `[data-desk=tabletop]` (Regie).
- Tests neu: `live-tabletop`, `tabletop-cutout`, `tabletop-dice`, `tabletop-regie`, `tabletop-view`, `tabletop-world` (Unit, eingetragen im Skript `test`), `live-tabletop-integration` und zwei Zeilen in der Rollenmatrix.
- Keine neue Abhängigkeit. `three` und `rapier3d-compat` waren schon da.

## Funktionsliste

Zusage aus dem Plan: Jede heutige Funktion von Tisch und Regie wird in der neuen Ansicht mindestens einmal ausgelöst. **Abend** = Probeabend über die neue Oberfläche. **Fall** = zusammenhängender Abnahmefall nach D.I.T.O.s Vorschlag vom 23.12. **Test** = vorhandener Browser-Test in der neuen Ansicht (siehe Prüfungen). **Lauf** = eigenes Prüfskript mit angesehenen Bildern.

| Am Tisch | Nachweis |
|---|---|
| Teilnehmerleiste, eigenes Menü, eigener Bogen, Profil anderer, Name im Kopf | Test `header-name`, `ge-02`; Lauf durch alle Fenster |
| Inventar: Gegenstand ansehen, bearbeiten und speichern, Körperplatz wählen, Handel öffnen (nicht abgeschlossen) | Lauf in beiden Ansichten |
| Sprachchat beitreten, Mikrofon ein und aus, verlassen | Lauf mit drei Personen und simulierten Mikrofonen (Testbetrieb) |
| Regie öffnen, auch bei gesperrtem Fenster; Abend beenden | Abend; Fall; Lauf mit gesperrtem Fenster |
| Dokumente lesen, Arbeitsfassung, Konflikte, Zurückziehen, Galerie | Test `table-materials-edges`, `material-tooltip` |
| Einstecken, Tasche, wieder auf den Tisch legen | Abend |
| Bilder, Briefe, NPCs und Zettel verschieben, mit Maus, Finger und Tastatur | Abend; Lauf in Edge und Firefox |
| Zeichnen, Pfeil, Kreis, Notiz, Sperren, Handy | Test `whiteboard`; Abend |
| Zettel anlegen, ändern, Sichtbarkeit; Notizbuch | Abend |
| Gemeinsame Medienansicht: zeigen, blättern, für sich schließen, zurücknehmen | Lauf |
| Freier Wurf, gemeinsamer Wurf, Würfelprotokoll | Abend; Test `ge-02` |
| Charakterprobe: ausgeben, bestätigen, würfeln, Ergebnis, Rechte | Test `ge-02`; Abend |
| Weltkarte, Hauptort, freigegebene Räume | Fall |
| Szenenwechsel, Erzählung freigeben, Lesemodus, einklappen | Test `erzaehlung-ux`; Abend |
| Visionen und Briefe (Zustellungen), Fernkopie | Abend; Lauf |
| Atmosphäre und Effekte | Test `regie-studio`; Abend |
| Hintergrundmusik, Ambiente-Player (YouTube simuliert), Audiogerät | Test `ambiente`, `ultio-audio`; Abend |
| Ultio-Pager: Eingang, Ton, gelesen, bestätigen, verschieben | Test `ultio-pager`, `ultio-pager-fixes`, `ultio-pager-tisch` |
| Zustände der Runde, eigenes Panel, Ein- und Ausklappen | Test `zustandswerte-runde`, `hud-einklappen`; Abend |
| Spielpause mit allen drei Dingen, Zuschauen, Einladung | Test `spielpause`, `spielpause-picker`, `spielpause-watch` |
| Kontext, Bedienhilfe | Test `erzaehlung-ux`; Lauf |

| In der Regie | Nachweis |
|---|---|
| Szenenleiste, Auswahl, Start, Szene ohne Musik, Abendprotokoll, Notiz festhalten | Test `regie-studio`; Abend; Fall |
| Karten Erzählung, Dialoge, Wenn, Führung; Tasten 1–4, `/`, Alt-Kürzel, Esc | Test `regie-studio` |
| Suche | Test `regie-studio` |
| Streifen „Auf dem Tisch“ mit Zurücknehmen | Test `regie-studio`; Abend |
| Bereit-Liste: Material, Proben, Pager an gewählte Personen | Test `regie-studio`; Abend |
| Werkzeuge Material, NPCs & Gegner, Pager, Stimmung, Proben, Spieler | Test `regie-studio`, `gegnerbilder`, `ge-02`, `ultio-audio`; Lauf in vier Breiten |
| Spielerkarten: Blut, Willenskraft, Schaden, Bogen, Inventar | Test `regie-studio`, `zustandswerte-runde`; Abend |
| Ereignisse, Wissen, Meilensteine, Räume freischalten | Test `regie-studio`; Fall |
| Notiz und Entscheidung festhalten, Textgröße, spontane Szene | Lauf |
| Standardfigur: einsetzen, Schaden, Willenskraft, würfeln nur für die SL oder für alle, entfernen | Lauf; Test `gegnerbilder` |
| Meilenstein mit Rückfrage; Pager-Selbsttest, dringende Meldung an eine Person, zurückziehen | Lauf |
| Neu: Tischkarte mit Ziehen und Tastatur | Abend; Lauf in Edge und Firefox |

## Prüfungen

Umgebung: ein Windows-PC, lokaler Server mit eigenen, erfundenen Beständen.

- An `fa2ec4d`: Typprüfung, Lint, Unit-Tests, Build und acht Browser-Tests der neuen Ansicht, die Tisch, Namen und Regie berühren.
- An `02d8c3c`: alle 19 Browser-Tests der neuen Ansicht. Danach kam nur die Regel für Namensschilder auf sehr kleinem Tisch.
- An `03b750b`: Integration.
- An `554adcb`: Browser-Tests der bisherigen Ansicht.
- An `8ba5031` oder kurz davor: Datenvergleich, Abnahmefall und die meisten eigenen Durchläufe. Seither hat sich keine Datei unter `server/`, `app/api/` oder `domain/` geändert.

| Prüfung | Ausgangsstand `07a571c` | Neuer Stand |
|---|---|---|
| Typprüfung | 0 Fehler | 0 Fehler |
| Lint, ganzes Repo | 0 Fehler, 2 Warnungen (`kontor-views.tsx`, `item-card.tsx`) | 0 Fehler, dieselben 2 Warnungen |
| Unit-Tests | 1.128 von 1.128 | 1.193 von 1.193 |
| Build | ok | ok |
| Integration (`test:integration:run`) | 3.342 Prüfungen, dazu 46 Rollenprüfungen | 3.415 Prüfungen, dazu 46 Rollenprüfungen, kein Fehlschlag; 71 davon neu für den Tisch, 2 neue Zeilen in der Rollenmatrix |
| Zusammenhängender Abnahmefall (Raum, Begegnung und private Notiz über Freigabe, Neuladen, Abmelden und neuen Abend) | – | 22 von 22 Schritten |

### Vorhandene Browser-Tests

`scripts/run-browser-tests.mjs` kennt 31 Tests. Jeder Test lief hier mit eigenem, frischem Bestand.

| Gruppe | Anzahl | Bisherige Ansicht im neuen Stand | Neue Ansicht |
|---|---|---|---|
| Laufen heute durch und sagen etwas über Tisch und Regie | 18 | 18 von 18 bestanden, Tests unverändert | 18 von 18 bestanden, 8 unverändert und 10 angepasst |
| `storyboard-browser-smoke` (der einzige Browser-Test der CI) | 1 | bestanden | berührt Tisch und Regie nicht |
| `spielpause-3d` (eigene Vorschauseite) | 1 | bestanden, an einem früheren Stand dieses Branches | berührt Tisch und Regie nicht |
| Laufen schon mit `07a571c` nicht durch, hier an derselben Stelle | 11 | keine Aussage | keine Aussage |

Die 10 angepassten Fassungen liegen **nicht** im Repo, die Originale sind unverändert. Geändert ist zweierlei:

- **Andere Bedienschritte**, weil die neue Ansicht anders bedient wird: Dinge auf dem 3D-Tisch antippen, Würfel selbst werfen („Werfen“, „Ergebnis zeigen“), „Zur Zuflucht“ im Menü, Regie-Werkzeuge über „Bereit“ schließen, am Handy zuerst die eigene Zustandstafel öffnen (`ge-02`, `material-tooltip`, `table-materials-edges`, `spielpause`, `regie-studio`, `zustandswerte-runde`).
- **Andere Erwartungen:** `erzaehlung-ux` verlangt für den Text mindestens 38 statt 50 % der Bühnenhöhe und bei 375 Pixeln Breite 180 statt 220 Pixel. `ultio-audio` erwartet das Gerät anfangs 340 statt 450 Pixel breit. `regie-studio` erwartet den Stopp-Knopf nach dem Ende der Musik nicht mehr statt gesperrt. `gegnerbilder` weist das Bild über die geladene Datei nach, weil es auf dem 3D-Tisch kein `<img>` gibt. `material-tooltip` prüft die geöffnete Karte statt eines Hinweises beim Überfahren. `ge-02` verlangt den Hinweis „Probe ausstehend“ im Dokument, nicht sichtbar. `whiteboard` gibt nur mehr aus und wartet an einer Stelle 0,4 s.

Die 11 ohne Aussage: `character-management`, `live-befund`, `live-deliveries`, `material-3`, `material-packets`, `regie-nachbesserung`, `regie-zweitfenster`, `spieltisch-regie-ux`, `table-materials`, `regie-material-access`, `live-regie-layout`.

### Eigene Durchläufe in der neuen Ansicht

- Alle Fenster und Werkzeuge bei 1440, 1180, 820 und 390 Pixeln Breite, dazu 360, 320 und Handy quer: kein waagerechter Überlauf, keine Fehlermeldung in der Konsole.
- Feindliche Texte in allen Feldern, vier Fenster am Tisch und die Regie in vier Breiten: kein Skript lief, nichts wurde eingeschleust.
- Firefox: Tisch, Fenster, Figur mit Pfeiltasten, Wurf, Zeichnen, Ansicht wechseln, Regie mit allen sechs Werkzeugen, ohne Fehlermeldung.
- Ohne WebGL: bisherige Ansicht mit Hinweis, Würfeln geht. Wenig Bewegung: Ergebnis steht ohne Animation.
- Ohne Grafikkarte (Edge zeichnet mit dem Prozessor): bisherige Ansicht mit Hinweis; nach eigener Wahl 3D-Tisch, auch nach dem Neuladen.
- Frisch ausgelegte Dinge ohne eigenen Platz (`02d8c3c`): fünf Figuren, fünf Dinge, zwei NPCs und zwei Zettel, die volle Runde nur im Browser nachgestellt, je Ding neun Messpunkte. Bei neun Größen von 1920×1080 bis Handy quer und eingeklappter Erzählung sind von jedem Ding mindestens drei Punkte antippbar, die Mitte bei 117 von 126.
- Dasselbe mit aufgeklappter Erzählung: Am PC und auf dem Tablet bleibt alles erreichbar. Am Handy hochkant sind Papiere und Zettel teils verdeckt. Quer bleibt neben dem Text nur ein schmaler Streifen, dort ist vom Tisch praktisch nichts zu treffen. Nach „Erzählung nur für mich einklappen“ ist alles wieder frei.
- Persönliches Papier, das vor der ersten Szene ausgeteilt wird (`02d8c3c`): 24 von 24 Malen ließ es sich antippen, die Hälfte davon mit vierfach gebremstem Prozessor. Vorher standen wartende Figuren darauf, da waren es 18 von 24.
- Fertig gedeckter Tisch (`dafa062`, dieselben neun Größen, Spielende und Spielleitung): alles frei.
- Namensschilder (`fa2ec4d`): zwei, fünf und acht Figuren in sieben Größen, Erzählung auf- und eingeklappt, Spielende und Spielleitung. Kein Paar überdeckt sich um mehr als ein Fünftel. Wo kein Name dazwischenpasst, bleibt der eigene stehen.
- Köpfe der Figuren gegen Kopfzeile und Druckanzeige (`dafa062`): zehn Fenstergrößen von 768×1024 bis 2560×1300 und sechs Handygrößen hochkant und quer, Erzählung auf- und eingeklappt, Spielende und Spielleitung. In 63 von 64 Messungen sind alle Köpfe frei. Ausnahme: Handy quer mit 740×360, Spielleitung, Erzählung aufgeklappt; dort liegt der oberste Rand eines Kopfs (4 %) unter der Kopfzeile.
- Figurenbilder, die 0 bis 2,6 s zu spät ankommen (16 Stufen, `dafa062`): Alle Figuren stehen danach am selben Platz auf dem Tisch. Vorher blieb eine Figur in der Luft hängen, wenn ihr Bild im Fallen ankam.
- Zwei Spielende und die Spielleitung gleichzeitig, Regie im zweiten Fenster und mit gesperrtem Fenster.
- Regie mit fünf Personen von 360 bis 2560 Pixeln Breite: keine umgebrochenen Wertezeilen, kein waagerechter Überlauf. Alle Werkzeuge und das Inventar bei 1366, 1440 und 1920 Pixeln ebenso.
- Fenster des Inventars (Bearbeiten, Handel, Körperplatz) und Löschfrage des Notizbuchs am Tisch, in beiden Ansichten bei 1440 und 390 Pixeln: sichtbar und bedienbar. Körperplatz, Handel und Löschfrage schließen mit Escape. Speichern in beiden Ansichten bei 1440. Katalog und „Eigenen Gegenstand geben“ der Spielleitung nur in der neuen Ansicht bei 1440.

## Größe und Leistung

Gemessen auf einem PC mit lokalem Server, also ohne Internetweg.

| | 2.9.3 | neu |
|---|---|---|
| Server-Paket, unkomprimiert | 25,1 MB | 25,5 MB (Grenze bei Cloudflare: 64 MB) |
| Tisch beim ersten Öffnen, komprimiert | 2,4 MB | 4,2 MB, davon rund 1,4 MB Würfelphysik; danach aus dem Browser-Speicher |
| Regie beim ersten Öffnen, komprimiert | 0,7 MB | 1,0 MB |
| Tisch bedienbar nach | 0,5 s | 1,0 s |
| Anfragen je Minute und Person im Leerlauf | 116 | 114 |

- Die Würfelphysik lädt erst, wenn der Tisch schon steht. Auf langsamen Verbindungen lädt sie erst, wenn jemand Würfel in die Hand nimmt.
- Gezeichnet wird nur bei Änderungen, die Bildschärfe regelt sich auf schwachen Geräten herunter.
- Ohne Grafikkarte: Die bisherige Ansicht stockt beim Öffnen zusammen 0,5 s. Mit selbst gewähltem 3D-Tisch stand die Seite während der Mausbewegung 1,3 von 5 s, vor der letzten Änderung 4,1 von 5 s. Deshalb ist 3D dort nicht der Standard.
- Stockungen beim Öffnen (Schritte über 50 ms): am PC 3 mit zusammen 0,4 s, im Handy-Format mit vierfach gebremstem Prozessor 30 mit zusammen 2,5 s, der längste 0,16 s. Beim allerersten Besuch kommen am PC rund 2 s dazu, der größte Teil davon ist der vorhandene Drehknopf des Audiogeräts und entsteht in beiden Ansichten.
- Datenbank: eine zusätzliche gelesene Zeile je Abfrage und nur in der neuen Ansicht. Bei fünf Personen und vier Stunden sind das höchstens rund 48.000 Zeilen am Abend.

## Fehler, die es auch in der heutigen Fassung gibt

Beim Prüfen gefunden und in der bisherigen Ansicht bewusst so gelassen, außer wo es dabeisteht:

- Ein gelöschter Zettel blockierte alle weiteren bis zum Neuladen. **Behoben, für beide Ansichten.**
- Eine spontan angelegte Szene fehlte in der Szenenleiste der Regie bis zum nächsten Fokus oder Neuladen. **Behoben, für beide Ansichten.**
- Am Tisch öffneten „Details bearbeiten“, „An Mitspieler anbieten“ und die Körperplätze im Inventar sowie die Löschfrage im Notizbuch unsichtbar hinter dem Tisch. Beim Inventar landeten danach alle Klicks im unsichtbaren Fenster, bis jemand Escape drückte; am Handy gibt es diese Taste nicht. Im Notizbuch geschah nach „Seite löschen“ sichtbar nichts. Beides an `07a571c` nachgestellt. Ursache: Der Tisch lag in seiner eigenen Ebene über den Fenstern, die Löschfrage öffnete sogar außerhalb davon. **Behoben, für beide Ansichten.**
- Das Inventar ist am Tisch nur 600 Pixel breit und muss seitlich gerollt werden. In der neuen Ansicht behoben.
- An einem Abend ohne Szenen öffnet die Regie mit ihrem Anfang oberhalb des sichtbaren Bereichs.
- „Regie im zweiten Fenster“ tut sichtbar nichts, wenn der Browser das Fenster sperrt.
- Auf dem Handy überlappt sich die Kopfzeile bei voller Runde.
- Auf einem quer gehaltenen Handy verdecken Karten und Audiogerät fast den ganzen Tisch. Hochkant verdeckt das Audiogerät das hintere Drittel, bis man es wegschiebt. Es erscheint nur, wenn ein Tonstück auf dem Tisch liegt.

## Prüfgrenzen

- Kein echtes SL-Konto, keine Produktionsdaten, keine Kampagnensicherung geöffnet.
- Kein echtes Handy, kein iPhone, kein Safari. Handy heißt hier: Edge im Handy-Format mit simulierten Berührungen. Der Build zielt auf Safari ab 16.4; bei der Durchsicht des neuen Codes fand sich keine Funktion, die dort fehlt.
- Sprachchat nur im Testbetrieb des lokalen Servers. YouTube nur simuliert.
- Klang nicht nach Gehör beurteilt.
- Elf Browser-Tests des Repos laufen auch mit der heutigen Fassung nicht durch, sie sagen deshalb nichts über den neuen Stand.
- Grüne Tests sind kein Nachweis für Sicherheit oder Abnahme.

## Offene Punkte für den Eigentümer

1. **Sichtprüfung live:** Tisch und Regie mit dem echten Konto öffnen. Das konnte ohne Zugang nicht geprüft werden.
2. **Pull Request und Zusammenführen mit `main`:** `main` steht noch auf 2.9.0, live ist dieser Branch.
3. **Vorschau `spieltisch.chroniplay.cc`:** eigener, statischer Prototyp ohne Anmeldung. Er wird nicht mehr gebraucht. Weiterleiten oder abschalten ist offen. Die fünf Musikstücke dort sind öffentlich abrufbar, ihre Rechte sind nicht belegt. In diesem Branch ist keine Musik enthalten.
4. **Tischbild `tisch.webp`:** Unten rechts liegt ein Notizbuch mit einem roten Zeichen, das an das Symbol von Vampire erinnert. Das Bild ist über die Vorschau schon öffentlich.
5. **Browser-Tests für die neue Ansicht:** Die 10 angepassten Fassungen können ins Repo, wenn die neue Ansicht bleibt.
6. Nicht enthalten und weiter angehalten: Kampf mit Spielplan, neue Visionsfilme, Zuflucht, Erschaffung, Bogenausbau, EP, Stress, Inventar, Wirtschaft.

## Live-Gang und Rückfall

- Live seit 24.12.2026 als 2.9.4, Ablauf und Rückfall-Befehl stehen im Release-Nachweis. Dieser Branch enthält nichts aus den offenen PRs 169 bis 173; PR 173 ändert ebenfalls `stage.tsx`, `regie-window.tsx` und Würfeldateien.
- Keine Migration, keine neue Bindung, keine neue Variable. Der Bau für den Live-Gang (`WORKERS_CI=1 WORKERS_CI_BRANCH=main`) wurde vorher lokal geprobt: Die erzeugte `wrangler.json` ist mit der aus `07a571c` identisch. Das Server-Paket hat 23,3 MiB, gepackt 8,2 MiB.
- Startzeit laut Cloudflare beim Hochladen: 12 ms (Grenze 1 s).
- Zurück geht es, indem die vorige Worker-Version wieder auf 100 % gestellt wird. Am Datenbestand ist dafür nichts zu tun.

## Hinweise zum Weiterarbeiten

- **Worker-Dateien** nur mit `import url from './x.mjs?worker&url'` laden. `new URL('./x.mjs', import.meta.url)` zeigt im fertigen Build auf eine ungültige Adresse. Ein Test wacht darüber.
- **Lesen nach Schreiben vermeiden:** `clientWidth`, `offsetHeight` oder `innerWidth` nach einer Stiländerung rechnen die ganze Seite neu. Eigene CSS-Variablen auf der Bühne nur schreiben, wenn sich der Wert ändert.
- **CSS:** Neue Regeln ans Ende der jeweiligen Datei und nur unter `[data-view=tabletop]` oder `[data-desk=tabletop]`. `[data-chroniplay-stage]` ist eine Hülle außerhalb davon. Alles unter `[data-game-ui]` (Inventar, Handel) behält sein eigenes Aussehen.
- **Quelltext-Tests** (`board-editor`, `ge-01c-check-lifecycle`, `ge-02-release`, `live-voice`, `spielpause`, `file-thumb`) prüfen feste Zeichenfolgen in `stage.tsx`, `participants.tsx` und der Regie.
- **Plätze ohne eigene Lage** rechnet `tabletop-view.ts` aus, gespeichert wird davon nichts. Figuren, die niemand verschoben hat, warten am vorderen Rand, bis eine Szene läuft oder auf dem eigenen Tisch etwas liegt. Sieht vor der ersten Szene nur eine Person ein Papier, stehen die Figuren deshalb nur auf ihrem Gerät schon in der Mitte. Was oben liegt, folgt der Reihenfolge des Auflegens (`world-things.mjs`).
- **Browser-Tests gegen den Tisch:** Die Kamera folgt der Maus ein wenig. Erst die Maus bewegen, kurz warten, Lage neu lesen, dann klicken.
- **Vorhandene Browser-Tests** erwarten die bisherige Ansicht. Vor dem Öffnen der Seite `chroniplay:tisch-ansicht` und `chroniplay:regie-ansicht` im `localStorage` auf `bisher` setzen, zum Beispiel mit `addInitScript`. Der Rundgang der CI (`storyboard-browser-smoke`) berührt Tisch und Regie nicht.
- `scripts/run-browser-tests.mjs` behält seine Testbestände. Ein zweiter Lauf auf demselben Bestand kann scheitern, obwohl nichts kaputt ist.
