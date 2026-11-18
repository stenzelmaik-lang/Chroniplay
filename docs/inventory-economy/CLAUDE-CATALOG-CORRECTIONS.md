# CATALOG-CORRECTIONS – belegte Korrekturen ohne ID-Änderung

Stand 2026-11-18, Claude. Auftrag: `CATALOG-CORRECTIONS-BRIEF.md`. Grundlage sind die Befunde M6, M7 und die Eigenkritik in `INTEGRATION-AUDIT.md` (Commit `24d823b`).

Lokale Commits: `858d332` (Katalog), `24d823b` (Audit), danach der Korrektur-Commit, der diese Datei enthält. Es wurde nichts gepusht und nichts veröffentlicht. Fremde Implementierungsdateien habe ich nicht verändert, Bilder nicht erzeugt, Regeln nicht aktiviert.

## Garantien (geprüft, nicht nur behauptet)

Ein Vergleich gegen `HEAD` vor der Korrektur ergab:
- **Alle 570 IDs identisch**, alle Namen identisch.
- **`asset-manifest.json` byte-identisch**: Motive und Art-Direction sind unverändert. `stable-item-ids.json` und `image-queue-taschen.json` sind ebenfalls unverändert.
- 53 Items wurden inhaltlich geändert: Feld `description` 37×, `price` 26× (davon 25× nur die Begründung `basis`, 1× der Betrag), `tags` 7×, `container` 3× (Notiz), `actions` 2×, `stackLimit` 1×, `unitWeightGrams` 1×.

## Basiskorrekturen in `src/`

| Item | Vorher | Nachher | Grund |
|---|---|---|---|
| `item.plastiktuete-discounter` | stackLimit 5 | **1** | Befüllbarer Behälter; der Codex-Fix ist jetzt auch in der Quelle, damit der nächste Build ihn nicht zurückdreht |
| `item.bargeld-buendel` | 100 g | **10 g** | 10 Banknoten wiegen etwa 10 g |
| `item.fuehrerschein` | 1.500 € „Fahrschulkosten“ | **40 €**, „Gebühr Ausstellung/Ersatz, redaktionelle Annahme“ | Persönliches Dokument, kein Ausbildungspreis; Beschreibung angepasst |
| 3 Rucksäcke | „entspricht kleinem/mittlerem/großem Trageprofil“ | „physischer Stauraum als Entwurf, ändert keine bestätigten Slotprofile“ | Gewicht und Behälter erzeugen keine Trageprofile |

**Rechtsbehauptungen in Spiel-Verfügbarkeit umformuliert** (65 Ersetzungsregeln, jede musste greifen, sonst Abbruch). Sätze wie „In Deutschland verboten“, „Führen benötigt einen kleinen Waffenschein“, „Ohne Waffenbesitzkarte illegal“, „Heimliches Filmen ist strafbar“ und „verschreibungspflichtig“ wurden ersetzt durch Verfügbarkeit in der Spielwelt und Folgen bei Entdeckung, z. B. „In der Spielwelt eingeschränkt erhältlich“ oder „bei Kontrollen eindeutig erkennbar“.
- Preisbegründungen wie „Fachhandel mit Erlaubnis“ oder „Apotheke mit Rezept“ sind neutralisiert.
- Such-Tags „verboten“ und „illegal“ heißen jetzt „heikel“ und „schwarzmarkt“.
- Zwei Aktionshinweise („Vermummungsverbote beachten“, „Transportauflagen“) sind ersetzt.

**Händlertexte ohne Hausregeln**: „nur gegen Erlaubnis“ (Kessler), „nur mit Rezept“ (Apotheke) und „nur mit Nachweis“ (Arbeitsschutz) sind entfernt. Die Notizen sagen jetzt ausdrücklich: keine Kauf-, Rezept- oder Erlaubnisregel; die SL entscheidet.

Stehen geblieben sind bewusst: die Fähigkeit „Gesetzeskenntnis“ (gültiger Name aus `trait-ids.ts`), Aktionshinweise „rechtliche Folgen beachten“ (Spielfolgen, keine Rechtsauskunft) und Item-Namen wie „Starkes Schmerzmittel (BtM)“. Namen ändere ich wegen der laufenden Bildproduktion nicht.

## Sidecar `catalog-enrichment.json`

Die Basis-Katalogform bleibt unverändert. Das Sidecar enthält genau einen Eintrag je ID:
`{itemId, acquisition, valuation, distinctUseKey, distinctUseNote, weaponTemplate}`. Quelle ist `src/enrichment.py`.

### Erwerb und Bewertung
- **acquisition**: tradable 505 · narrative-only 63 · currency 2.
  - narrative-only: eigene und fremde Ausweise (eigener Personalausweis, Führerschein, Waffenbesitzkarte, fremder Pass), alle Akten, Belege und Spurenpapiere, Fundgeräte und Datenträger, alle konkreten Schlüssel und Zugangskarten mit Preis 0, Erinnerungsstücke und Unikate ohne Ladenverkauf, die abgeschlagene Flasche.
  - currency: `bargeld-buendel`, `geschenkgutschein`. Für sie gibt es keine Umrechnungs- oder Einnahmenregel.
- **valuation**: priced 510 · no-market 53 · unpriced 7. `priced` gilt genau dann, wenn `minorUnits > 0`. Ein Preis von 0 bedeutet daher nie „gratis“: entweder „ohne Markt“ (no-market) oder „Wert offen“ (unpriced: Hotel-Generalschlüssel, Briefkastenfirma-Unterlagen, Bar-Kassenbuch, Gruftschlüssel, Amulett, Familienalbum, Liebesbriefe).
- **Händler** führen nur noch `tradable`. Entfernt wurden 46 Einträge: Rost 6, Kurator 11 (u. a. Bargeld), Sendemast 2, Späti 1 (Geschenkgutschein), Copyshop 26. Die Untergruppen *Akten & Unterlagen* und *Fahrzeugschlüssel* enthalten danach nur noch Erzählvorlagen; der Validator weist sie aus, statt Abdeckung zu verlangen.

### Ehrliche Zählung eigenständiger Objektarten
- **527 eigenständige `distinctUseKey`** bei 570 IDs, also mindestens 500, ohne zusätzliche Items.
- Zusammengefasst sind nur echte Varianten: 27 Gruppen mit 70 Items, jede mit einer gemeinsamen, knappen Begründung. Beispiele:
  - Material, Zustand oder Größe: Baseballschläger Alu/Holz, Schutzweste neu/ausgemustert, Tages-/Rolltop-Rucksack, Trekking 45/75 l, Säbel/Deko-Katana
  - Qualität: Falschausweis gut/billig
  - Format: Teelichter, Stumpenkerzen, Grablichter; Einweg-, Sturm- und graviertes Feuerzeug
  - Schlüssel: Tür-, Fahrzeug-, Fach- und Tresorschlüssel, Zugangskarten und antike Schlüssel sind je eine Objektart, weil das geöffnete Schloss Erzählung ist, keine Objektart
- **Nicht** zusammengelegt habe ich physisch und praktisch verschiedene Dinge, auch wenn die Spielaktion gleich ist: Starthilfekabel und Starthilfe-Powerbank, die einzelnen Hosen- und Schuhtypen, Munition je Waffengruppe (verschiedene Waffen). Munition trägt den Key `ammo-<gruppe>` und ist damit an die Waffenprofile gekoppelt.
- Grenze: Bei den 500 Einzel-Objektarten ist die Begründung aus Name und Untergruppe generiert, nicht einzeln formuliert.

### Waffenentwürfe (`weaponTemplate`)
Alle 40 Angriffswaffen sowie 5 Abwehr- und Signalmittel haben ein vollständiges, deklaratives Profil mit `status: "draft"` und `sourceStatus: "editorial-unverified"`. Alle übrigen 525 Items haben `null`.
- **MELEE 28**: Verdeckungsklasse T/J/M/N; Reichweite, Schussfolge, Kapazität und Munition ausdrücklich `null`.
- **FIREARM 11**: Reichweite in Metern (wirksame Einsatzdistanz), gezielte Schüsse je Kampfrunde, Magazin oder Trommel, Munitionsgruppe. Jede Notiz nennt die Annahme. Es sind keine V20- oder Hybridwerte und keine Quellen behauptet; der Validator weist solche Behauptungen ab.
- **OTHER 6**: Pistolenarmbrust (1 Bolzen, Fertigkeit offen), Pfefferspray, Gelspray, Elektroschocker (nur Kontakt, Reichweite `null`), Schreckschusspistole (kein Geschoss, Reichweite `null`, Munition `blank`), Signalpistole. Keines davon hat ein Schadensprofil. Der Taschenalarm erhält bewusst kein Profil.
- Damit ist Befund M6 datenseitig behoben: `concealmentClass` steht zur Verfügung. Die Verknüpfung mit `weaponProfile` und der Verdeckungswarnung muss Codex integrieren; **das ist nicht erledigt**.

## Prüfung (ausgeführt, Node v24.22.1)

| Prüfung | Ergebnis |
|---|---|
| `python build.py` | 570 Items, 570 Motive, 10 Händler, 570 stabile IDs |
| `node validate.mjs` | 0 Fehler, 0 Warnungen |
| `node validate-enrichment.mjs` | 0 Fehler, 0 Warnungen |
| Mutationstest der Validatoren | 10/10 erkannt (Exit 1 mit passender Meldung) |
| `node --test audit/repro.test.mjs` | 12/12 grün (Audit-Reproduktionen unverändert) |

Die Mutationen im Einzelnen:
- Plastiktüte mit stackLimit 5
- Erzählvorlage im Händlersortiment
- Trageprofil-Gleichsetzung in einer Notiz
- Schusswaffe ohne Kapazität
- Nahkampfwaffe mit Magazin
- 0 € als `priced`
- Angriffswaffe ohne Profil
- fehlender Eintrag
- V20-Behauptung in einer Notiz
- Bargeld als handelbar ohne Markt

Das Mutationsskript lag im Scratchpad und ist nicht Teil des Repos.

**Neue Prüfungen in `validate.mjs`**: Behälter ⇒ stackLimit 1; Behälternotizen dürfen kein Trageprofil gleichsetzen; die Warnung „Behälter außerhalb Taschen“ entfällt, weil Behälter überall zulässig sind; Händler führen nur handelbare Items; Abdeckung wird nur für Untergruppen mit handelbaren Items verlangt.

**`validate-enrichment.mjs`** prüft:
- Vollständigkeit und exakte Felder
- Konsistenz von Erwerb und Bewertung mit `minorUnits`
- Zahlungsmittel mit Nennwert, keine handelbaren Items ohne Markt
- das Format der Keys
- einheitliche Begründung je Variantengruppe und mindestens 500 Keys
- Waffenprofile je Typ (MELEE null, FIREARM ganzzahlige Grenzen und Munitionsgruppe, OTHER zulässige Gruppen), Profil nur bei Kategorie Waffe, Profil für jede Angriffswaffe
- zu jeder verwendeten Munitionsgruppe ein Munitions-Item
- keine Behauptung bestätigter Regelwerte
- Händler führen nur handelbare Items

## Offene Produktentscheidungen (bewusst nicht entschieden)

**Tragbare Geräte gegen die unveränderte Körperplatzregel `slotCategoryIssue`:**
- Quarzsandhandschuhe (Waffe) lassen sich nicht als Handschuhe tragen.
- Stirnlampe (Werkzeug), Kopfhörer, Actioncam, Bodycam (Elektronik) liegen auf `ACCESSORY` statt Kopf oder Oberkörper.
- Das Schulterholster (Waffe) liegt nicht auf `TORSO`.
- Möglicher Ausweg: tragbare Ausrüstung je Item erlauben, z. B. mit einem Feld `wearableOverride`.

**Kategorie-Inkonsistenzen**, wegen laufender Bildproduktion und Kategorie-Slotregeln *nicht* verschoben:
- Batterien (Elektronik), Kabelbinder, Gewebeband, Knicklichter, Rettungsdecke (Werkzeug) sind eigentlich Verbrauchsgüter.
- Einwegkamera (Verbrauch) gegenüber Sofortbildkamera (Elektronik).
- Fluchtliste (Sonstiges statt Dokument).
- „Improvisierte Waffen“ gegenüber gleichartigem Werkzeug.

Eine Verschiebung ändert die Art-Direction-Komposition und die Körperplatzregel und gehört deshalb in eine abgestimmte Runde.

**Weitere offene Punkte:**
- Halbautomatik, Fertigkeit der Armbrust, Pfählung, Silber, Blutpunkte, Rüstungsstapelung und Trefferzonen bleiben ungeregelt.
- Ob die Economy `valuation` und `acquisition` auswertet (z. B. „nicht bewertet“ statt 0 € anzeigen), ist Integrationsarbeit für Codex.
