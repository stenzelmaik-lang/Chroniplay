# REVIEW – Urban-Noir-Katalog, Händler und Bildmanifest

Stand 2026-11-18, Claude-Arbeitsordner `inventory-catalog-2026-11-18`. Status aller Inhalte: **draft**. Codex hat Commit `858d332` übernommen. Die Korrekturen dieses Stands sind lokal committet, aber erst integriert, wenn Codex sie übernimmt. Nichts ist veröffentlicht.

Lokale Commits: `858d332` (Katalog), `24d823b` (Integrations-Audit), danach der Korrektur-Commit, der diese Datei enthält. Einzelheiten zu den Korrekturen: `CATALOG-CORRECTIONS.md`.

## Dateien

| Datei | Inhalt |
|---|---|
| `catalog/*.json` (12 Dateien) | 570 Items, Basisform unverändert kompatibel |
| `catalog-enrichment.json` | **neu**: genau ein Eintrag je Item mit `acquisition`, `valuation`, `distinctUseKey`, `distinctUseNote`, `weaponTemplate` |
| `asset-manifest.json` | 570 geplante Einzelmotive, verbindlicher Stil `urban-noir-plastic-single-v1`; durch die Korrekturen **byte-identisch** geblieben |
| `art-direction.json`, `stable-item-ids.json`, `image-queue-taschen.json` | Bildstil, eingefrorene IDs, Taschen-Warteschlange (unverändert) |
| `merchants.json` | 10 Händlerentwürfe, nur noch handelbare Items |
| `validate.mjs` | Basisprüfung (erweitert: Behälter ⇒ stackLimit 1, keine Trageprofil-Gleichsetzung, nur handelbare Items bei Händlern) |
| `validate-enrichment.mjs` | **neu**: Prüfung des Sidecars |
| `build.py`, `src/*.py` | Datenquelle; `src/enrichment.py` ist neu. Änderungen bitte nur in `src/` |
| `INTEGRATION-AUDIT.md`, `audit/repro.test.mjs` | unabhängiger Audit der Implementierung (Commit `24d823b`) |
| `CATALOG-CORRECTIONS.md` | Korrekturbericht dieses Stands |

## Echte Zahlen (Ausgabe der Validatoren)

- **570 Items, 527 eigenständige Objektarten** (`distinctUseKey`); 27 Variantengruppen mit zusammen 70 Items
- Kategorien: Sonstiges 109 · Kleidung 64 · Werkzeug 63 · Waffe 61 · Verbrauchsgegenstand 58 · Elektronik 56 · Dokument 49 · Medizin 46 · Schutz / Rüstung 34 · Schlüssel 30; 76 Untergruppen
- Erwerb: tradable 505 · narrative-only 63 · currency 2
- Bewertung: priced 510 · no-market 53 · unpriced 7. Ein Preis von 0 bedeutet nie „gratis“.
- Waffenentwürfe: 45 (MELEE 28 · FIREARM 11 · OTHER 6); alle 40 Angriffswaffen haben ein vollständiges Profil
- Kampfwerte (alle draft, nicht aktiviert): 40 Angriffe, 12 Rüstungswerte
- 62 Items mit Stauraum, alle mit stackLimit 1. Behälter sind in allen Kategorien zulässig.
- Händler: 10 mit Sortimenten von 18–130 IDs; jede Untergruppe mit handelbaren Items ist abgedeckt. *Akten & Unterlagen* und *Fahrzeugschlüssel* enthalten nur Erzählvorlagen und stehen deshalb bewusst bei keinem Händler.
- 68 Items stehen bei keinem Händler: 65 Erzählvorlagen und Zahlungsmittel sowie 3 handelbare, aber bewusst ausgeschlossene Items (Inhaberschuldverschreibung, Leichentransporthülle, Ehering)
- `node validate.mjs`: 0 Fehler, 0 Warnungen · `node validate-enrichment.mjs`: 0 Fehler, 0 Warnungen · Mutationstest der Validatoren: 10/10 erkannt

## Regeln, die weiter eine Entscheidung brauchen

1. **Waffen- und Rüstungswerte** sind redaktionelle Entwürfe (`sourceStatus: "editorial-unverified"`). Codex verknüpft sie erst nach eigenem Regelabgleich. Offen sind:
   - Halbautomatik-Regel
   - Fertigkeit der Pistolenarmbrust
   - Pfählung (Holzpflock), Silberwirkung und Blutpunkte: bewusst **nicht** geregelt
   - Rüstungsstapelung und Trefferzonen: bewusst **nicht** geregelt. Helm, Hose, Jacke und Weste dürfen nicht automatisch addiert werden.
2. **Gewicht vs. Slots**: Gramm und Behälterkapazität sind physische Entwürfe. Sie ändern die bestätigten Slotprofile 4/8/12/20 nicht.
3. **Körperplatzregel** (unverändert): Sie verhindert einige naheliegende Platzierungen. Die Liste steht in `CATALOG-CORRECTIONS.md`.
4. **Buyback** von 0 (Apotheke, Späti) bis 5500 (Kurator) ist ein Vorschlag. Für Zahlungsmittel gibt es keine Umrechnungs- oder Einnahmenregel.
5. **Zugang zu eingeschränkten Waren** ist erzählerisch. Es gibt keine Kauf-, Rezept- oder Erlaubnisregel; Beschreibungen nennen Spiel-Verfügbarkeit statt Rechtslage.

## Inhaltliche Leitplanken (eingehalten)

- Keine Anleitungen zu Waffenbau, Einbruch, Fälschung oder Missbrauch. Okkulte Gegenstände haben keine automatische Magie, Medizin hat keine Heilwerte.
- Keine echten Marken oder Hoheitszeichen. Preise sind redaktionelle Spielannahmen, keine Live-Marktpreise.
- Beschreibungen geben keine heutige Rechtslage als verbindlich aus. Sie sprechen von Verfügbarkeit in der Spielwelt und von Folgen bei Entdeckung.
- Rost und Kurator: Namen übernommen, Ausgestaltung nur Entwurf, keine neue Kampagnenhandlung.

## Händler (Kurzüberblick)

| ID | Rolle | Items | Buyback |
|---|---|---|---|
| merchant.rost | Hinterhof-Hehler, Schrott, improvisierte Waffen, Werkzeug, Fahrzeuge | 63 | 30 % |
| merchant.kurator | Antiquar, Kunst, Wertsachen, Okkultes, historische Schlüssel | 50 | 55 % |
| merchant.nachtapotheke | Apotheke mit Notdienst | 39 | 0 |
| merchant.doktor-hagen | Hinterhofarzt, eingeschränkte Medizin, Blut | 18 | 20 % |
| merchant.sendemast | Elektronik, Überwachung, Datenrettung | 58 | 25 % |
| merchant.spaeti-kaya | Spätkauf: Essen, Tabak, Feuer, SIM, Tickets | 47 | 0 |
| merchant.fundus-lindner | Secondhand, Kostüm, Taschen, Persönliches | 130 | 25 % |
| merchant.waidwerk-kessler | Waffen- und Jagdausstatter, Munition, Outdoor, Optik | 46 | 40 % |
| merchant.arbeitsschutz-nord | Schutz, Reinigungschemie, Unterschlupf | 49 | 15 % |
| merchant.copyshop-behrens | Copyshop, Schlüsseldienst, Pläne, Forensik | 27 | 10 % |

## Bildmanifest

Die verbindliche Nutzerentscheidung bleibt: plastische, freigestellte Einzelbilder wie der Urban-Noir-Rucksack, keine Icon-Sammlung. Diese Korrekturen haben weder IDs noch Namen noch Motive noch Art-Direction geändert; das ist per Vergleich mit Commit `858d332` geprüft. Es wurde kein Bild erzeugt.

## Grenzen und ehrlicher Stand

- Preise, Gewichte, Kapazitäten und Waffenprofile sind redaktionelle Schätzungen ohne Balance-Rechnung oder Quellenbeleg.
- Die `distinctUseNote` ist für die 27 Variantengruppen einzeln begründet. Für die 500 Einzel-Objektarten ist sie aus Name und Untergruppe generiert; das ist eine Einordnung, keine individuelle Begründung.
- Aktionen werden teils als Vorlage je Untergruppe vergeben.
- Validatoren und Tests liefen mit Node v24.22.1 aus der Codex-Runtime.
- Nicht integriert: Händlerfilter, Sidecar und Waffenprofile sind Daten. Ob die Economy `valuation` und `acquisition` auswertet, entscheidet Codex bei der Integration.

Neu erzeugen und prüfen:

```
python build.py
node validate.mjs
node validate-enrichment.mjs
```
