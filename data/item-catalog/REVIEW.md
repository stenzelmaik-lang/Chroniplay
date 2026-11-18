# REVIEW – Urban-Noir-Katalog, Händler und Bildmanifest

Stand 2026-11-18, Claude-Arbeitsordner `inventory-catalog-2026-11-18`. Status aller Inhalte: **draft**. Nichts davon ist in ChroniPlay integriert, veröffentlicht oder freigegeben. Codex prüft und integriert.

## Erstellte Dateien

| Datei | Inhalt |
|---|---|
| `catalog/*.json` (12 Dateien) | 570 Items, je Datei ein Array, Feldvertrag gemäß BRIEF.md |
| `asset-manifest.json` | 570 Einträge, genau einer pro Item, alle `status: "planned"`, `source/license/path: null`, jede `artDirection` mit verbindlichem Stil `urban-noir-plastic-single-v1` |
| `art-direction.json` | Verbindliche Nutzerentscheidung zum Bildstil (plastische freigestellte Einzelbilder wie der Urban-Noir-Rucksack, keine Icon-Sammlung) |
| `stable-item-ids.json` | Eingefrorene Item-IDs (nur anhängen, nie umbenennen/löschen), `imagePriority` = alle 57 Taschen & Behälter |
| `image-queue-taschen.json` | Bildwarteschlange der 57 Taschen mit assetId, Name und Motiv für den sofortigen Produktionsstart |
| `merchants.json` | 10 Händlerentwürfe, alle `status: "draft"` |
| `validate.mjs` | Prüfskript (Node, keine Abhängigkeiten); liest Kategorien, BodySlots, Attribute und Fähigkeiten direkt aus `reference/` |
| `build.py`, `src/*.py` | Python-Quelle der Daten. `python build.py` erzeugt die drei JSON-Ziele neu. Änderungen bitte in `src/` machen, nicht in den JSON-Dateien |
| `REVIEW.md` | dieser Bericht |

Katalogdateien: `waffe-nahkampf`, `waffe-schusswaffen-munition`, `schutz-ruestung`, `werkzeug`, `medizin`, `elektronik`, `kleidung`, `schluessel`, `dokument`, `verbrauchsgegenstand`, `sonstiges-taschen-behaelter`, `sonstiges-wertsachen-okkultes-persoenliches`.

## Echte Zahlen (Ausgabe von `node validate.mjs`)

- **570 Items** in 10 Kategorien und **76 Untergruppen**
  - Sonstiges 109 · Kleidung 64 · Werkzeug 63 · Waffe 61 · Verbrauchsgegenstand 58 · Elektronik 56 · Dokument 49 · Medizin 46 · Schutz / Rüstung 34 · Schlüssel 30
- Verfügbarkeit: common 354 · specialist 151 · restricted 40 · unique 25
- Kampfwerte (alle draft): 40 Waffen mit Angriff/Schaden, 12 Schutzgegenstände mit Rüstungswert; alle übrigen `not-applicable` mit Begründung
- 62 Items mit Behälterwerten (56 davon in *Sonstiges / Taschen & Behälter*, die 57 Taschen umfasst; nur das Schlüsseletui hat keinen Stauraum)
- 60 Items mit Preis 0 (Fundstücke, persönliche Dinge, Unikate „nicht bewertet“)
- slotCost: 411× 1, 92× 2, 41× 3, 12× 4, Rest 5–20 (Fahrzeuge, Sarg, Tresor)
- Händler: 10; Sortimentsgrößen 18–130 IDs; **alle 76 Untergruppen** sind abgedeckt
- 24 Items stehen bewusst bei keinem Händler: persönliche Ausweise, Fundstücke wie das gesperrte Fundhandy oder der unbekannte USB-Stick, Erinnerungsstücke (Ehering, Kinderzeichnung), Beweisstücke und Spurenmaterial
- Prüfergebnis: **0 Fehler, 6 Warnungen** (siehe unten), Exit-Code 0

## Was `validate.mjs` prüft

Verbindlicher Bildstil in jeder `artDirection` (gegen `art-direction.json`); jede Katalog-ID in `stable-item-ids.json` und umgekehrt (keine eingefrorene ID darf fehlen); Taschen-Priorität vollständig. Außerdem doppelte IDs, doppelte Namen (normalisiert), identische Beschreibungen und identische Bildmotive; exakte Feldmengen; ID-Format; Kategorie aus `reference/inventory.ts`; Beschreibung ≥ 80 Zeichen; Gewicht, Stapel und slotCost in den vorgegebenen Grenzen; Preisobjekt (EUR, ganzzahlig, `draft`, Begründung); `assetId == id`; gültige BodySlots **und** die Regel `slotCategoryIssue` aus `inventory-rules.ts` (z. B. kein HEAD-Slot für Elektronik); Kampfobjekt-Varianten; Attribute und Fähigkeiten gegen `trait-ids.ts`; eindeutige Aktions-IDs pro Item; Behälterform; Taschen nur in *Sonstiges*; Tags 1–20 und eindeutig; ≥ 520 Items; genau ein geplantes Motiv pro Item ohne Quelle, Lizenz oder Pfad; Händlerfelder, existierende IDs, Buyback 0–10000, Rost und Kurator vorhanden, Abdeckung aller Untergruppen.

Was das Skript **nicht** prüfen kann: ob Preise oder Gewichte im Einzelfall plausibel sind und ob Beschreibungen inhaltlich gut sind. Das habe ich redaktionell geprüft (siehe Grenzen).

Bei der Erstellung hat der Validator echte Fehler gefunden, die jetzt behoben sind: 19 zu knappe Beschreibungen, eine doppelte Aktions-ID, ein `ß` in einer ID und, vorab per Hand gefunden, sechs Slot-Verstöße gegen `slotCategoryIssue` (Kopfhörer, Stirnlampe, Bodycam und Actioncam auf HEAD/TORSO; Quarzsandhandschuhe auf GLOVES; Schulterholster auf TORSO).

## Warnungen (bewusst stehen gelassen, Entscheidung nötig)

Behälterwerte außerhalb von *Taschen & Behälter*: `kuehlbox-medizinisch`, `arztkoffer-alt` (Medizin), `waffenkoffer-abschliessbar` (Waffe), `motorroller-50`, `kinderwagen-alt` (Fortbewegung) und `sarg-schlicht` (Haushalt). Alle haben echten Stauraum. Der Brief verlangt Taschen in *Sonstiges*; diese Gegenstände sind aber keine Taschen. **Entscheidung für Codex:** entweder hier Behälter zulassen oder `container: null` setzen.

## Regeln, die noch eine Entscheidung brauchen

1. **Kampfwerte**: Alle Werte folgen dem V20-Muster (z. B. Messer Kraft+1 tödlich, leichte Pistole 4, Gewehr 8, Kevlarweste 3/−1). Sie sind ausdrücklich draft und dürfen nicht automatisch aktiviert werden. Offen sind:
   - Pistolenarmbrust: Nutzt sie *Schusswaffen* oder eine eigene Fähigkeit?
   - Holzpflock: Pfählungswirkung ist bewusst **nicht** geregelt.
   - Silberdolch: keine Silber-Sonderregel.
   - Kettenhemd: Gilt der Rüstungswert gegen Schusswaffen?
   - Helme und Teilschutz: Gibt es eine Trefferzonen-Logik?
   - Keramikplatte: Wie verändert sie die Weste? (Wert offen, `not-applicable`.)
2. **Abwehrmittel** (Pfefferspray, Elektroschocker, Gelspray): haben absichtlich keinen Schadenswert. Ob sie auf Kainiten wirken, entscheidet die SL.
3. **Blut**: Blutkonserven und Tierblut haben keine Blutpunkt-Regel. Das muss geklärt werden, bevor sie spielmechanisch wirken.
4. **Erlaubnisse**: Rezeptpflicht, Waffenbesitzkarte und Jagdschein werden nur in Händlernotizen erwähnt; eine Prüfregel fehlt.
5. **Gewicht vs. Slots**: `unitWeightGrams` und `container.maxContentWeightGrams` sind physische Vorschläge. Die bestehende Slot-Logik (Trageprofile 4/8/12/20) bleibt unverändert. Ob Containergewicht künftig in die Traglast eingeht, entscheidet Codex bei der Taschenlogik.
6. **Preis 0**: bedeutet „kein Handelswert / individuell verhandelt / nicht bewertet“. Codex sollte festlegen, ob die Economy 0 als „unverkäuflich“ behandelt.
7. **Buyback**: Werte von 0 (Apotheke, Späti) bis 5500 (Kurator) sind Vorschläge.
8. **Munition**: Es gibt sieben Munitionsitems nach Waffengruppe (Pistole, Revolver, Büchse, Schrot, Knall, Signal, Armbrustbolzen), keine Einzelkaliber. Welche Waffe welche Schachtel nutzt, legt die SL fest. Falls das noch zu fein ist, könnte man auf vier zusammenfassen.

## Inhaltliche Leitplanken (eingehalten)

- Keine Anleitungen zu Waffenbau, Einbruch, Fälschung oder Missbrauch. Das Schließwerkzeug-Etui, die Falschausweise und die Aktenkopien sind reine Spielanlässe mit rechtlichem Hinweis.
- Okkulte Gegenstände haben **keine** automatische Magie. Aktionen sind Deutungsproben (Okkultismus) oder SL-Entscheidungen (Magiegespür, „ob überhaupt etwas da ist“).
- Medizin hat keine Heilwerte. Alle Aktionen heißen „Wirkung legt die SL fest“.
- Keine echten Marken oder Hoheitszeichen. Berufskleidung ist ausdrücklich ohne Logos und Behördenuniformen. Preise sind redaktionelle Spielannahmen, keine Live-Marktpreise (Gold und Diamant tragen den Vermerk ausdrücklich).
- Rost und Kurator: Namen wurden übernommen; Rolle und Sortiment sind nur ein Entwurf, ohne neue Kampagnenhandlung.

## Händler (Kurzüberblick)

| ID | Rolle | Items | Buyback |
|---|---|---|---|
| merchant.rost | Hinterhof-Hehler, Schrott, improvisierte Waffen, Werkzeug, Fahrzeuge | 69 | 30 % |
| merchant.kurator | Antiquar, Kunst, Wertsachen, Okkultes, historische Schlüssel | 61 | 55 % |
| merchant.nachtapotheke | Apotheke mit Notdienst | 39 | 0 |
| merchant.doktor-hagen | Hinterhofarzt, eingeschränkte Medizin, Blut | 18 | 20 % |
| merchant.sendemast | Elektronik, Überwachung, Datenrettung | 60 | 25 % |
| merchant.spaeti-kaya | Spätkauf: Essen, Tabak, Feuer, SIM, Tickets | 48 | 0 |
| merchant.fundus-lindner | Secondhand, Kostüm, Taschen, Persönliches | 130 | 25 % |
| merchant.waidwerk-kessler | Büchsenmacher, Munition, Outdoor, Optik | 46 | 40 % |
| merchant.arbeitsschutz-nord | Schutz, Reinigungschemie, Unterschlupf | 49 | 15 % |
| merchant.copyshop-behrens | Copyshop, Schlüsseldienst, Pläne, Papiere, Forensik | 53 | 10 % |

Sortimente werden in `src/merchants.py` aus Untergruppe und Verfügbarkeit abgeleitet. Ausschlüsse und Zusätze stehen dort explizit. In `merchants.json` stehen die fertigen ID-Listen.

## Bildmanifest und Empfehlung

**Verbindliche Nutzerentscheidung (2026-11-18):** Die endgültigen Itembilder sind plastische, freigestellte Einzelbilder wie der bereits erzeugte Urban-Noir-Rucksack (Referenz `public/inventory-art/stadtrucksack.webp` im Codex-Checkout; von mir nicht geöffnet). Eine Icon-Sammlung ist kein Ersatz. Festgehalten in `art-direction.json` und als Präfix `[Stil urban-noir-plastic-single-v1, verbindlich]` in jeder `artDirection`; der Validator erzwingt das.

**Stabile IDs für parallele Bildproduktion:** `stable-item-ids.json` friert alle 570 IDs ein. `build.py` bricht ab, wenn eine eingefrorene ID fehlt (per Negativtest geprüft). Taschen & Behälter (57) stehen als `imagePriority` vorn und als fertige Warteschlange in `image-queue-taschen.json`.

Jedes Item hat ein eigenes `subject` (Prüfung: keine zwei identischen Motive) und eine `artDirection` aus dem verbindlichen Stil plus einem Kompositionshinweis je Untergruppe, z. B. „Seitenansicht links, Lauf nach links“ bei Pistolen oder „flach von oben“ bei Dokumenten. Es wurde **kein Bild erzeugt oder behauptet**.

Empfehlungen für die Bildproduktion:
- **Ein Stil-Referenzset zuerst**: 8–10 Leitmotive (je ein Item aus verschiedenen Kategorien) produzieren und abnehmen. Danach in Chargen je Untergruppe arbeiten, damit Licht, Perspektive und Maßstab innerhalb einer Gruppe einheitlich bleiben.
- **Maßstab**: Kleine Objekte (Schlüssel, SIM, Ring) sollten formatfüllend und nicht winzig dargestellt werden. Im Inventar hilft eventuell ein dezenter Größenindikator in der UI statt im Bild.
- **Heikle Motive**: Schusswaffen, Schädel, Blutbeutel und Transporthülle nüchtern-sachlich darstellen, ohne Gewaltinszenierung. Für Blutbeutel bewusst gedämpfte Farbsättigung wählen.
- **Fundstücke** mit unleserlichem Text (Akten, Tickets, Fotos): Text nur als Struktur andeuten, damit keine zufälligen echten Namen oder Daten entstehen.
- Quelle und Lizenz jedes Bildes müssen vor `status: "ready"` dokumentiert sein; Codex oder die Bildproduktion prüfen das.

## Grenzen und ehrlicher Stand

- Alle Preise, Gewichte, Kapazitäten und Kampfwerte sind redaktionelle Schätzungen, ungeprüft gegen eine Balance-Rechnung.
- Ein Teil der Aktionen wird pro Untergruppe als Vorlage vergeben, bei vielen Items gibt es eigene Aktionen. Die Aktionen sind also nicht bei jedem Item individuell.
- Beschreibungen sind einzeln geschrieben. Ich habe sie stichprobenartig, aber nicht jede einzeln ein zweites Mal gegengelesen.
- `validate.mjs` wurde mit Node v24.22.1 aus der Codex-Runtime ausgeführt (auf diesem Rechner ist sonst kein Node installiert).
- Nicht gemacht: keine Integration in den ChroniPlay-Code, kein Commit, keine Veröffentlichung.

Neu erzeugen und prüfen:

```
python build.py
node validate.mjs
```
