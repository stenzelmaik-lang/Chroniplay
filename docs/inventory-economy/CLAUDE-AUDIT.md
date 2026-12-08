# INTEGRATION-AUDIT – Inventar, Taschen, Katalog (unabhängig, adversarial)

Stand 2026-11-18, Claude. Geprüft habe ich ausschließlich lesend `reference/implementation/` (9 Dateien, 593 Zeilen) sowie meinen eigenen Katalog-Commit `858d332`. An der Implementierung habe ich nichts geändert. Ich hatte keinen Produktionszugriff, habe keine fremden Checkouts geöffnet und keine Bilder erzeugt.

## Wie belegt wurde

- **[ausgeführt]**: belegt durch `audit/repro.test.mjs`. Die Datei importiert die echten Domain-Module aus `reference/implementation/domain/` und lief mit Node v24.22.1: **12/12 grün**. Jeder Test hält das *aktuelle* Verhalten fest, ein grüner Test bestätigt also den Befund. Die mitgelieferte Datei `tests/inventory-logistics.test.mjs` lief hier ebenfalls: 12/12 grün.
- **[Code]**: belegt durch Lesen des Codes mit Zeilenangabe, aber *nicht ausgeführt*. Die Server-Module brauchen `zod`, D1 und `@/`-Aliasse; die sind hier nicht vorhanden. Die Integrationssuite `tests/inventory-integration.mjs` habe ich **nicht** ausgeführt.
- **[unverifiziert]**: hängt von Code ab, der nicht im Paket liegt, etwa Routen, Profil-Endpunkt, Trigger oder Export.

Einordnung: **Fehler** = belegtes Fehlverhalten gegen ein genanntes Schutzziel. **Risiko** = belegtes Verhalten mit Schadenspotenzial, abhängig vom Client oder Betrieb. **Entscheidung** = Produktfrage, kein Defekt.

---

## Priorität HOCH

### H1 – Fehler · Privatsphäre: Die Art der Fehlermeldung verrät der SL, ob private Gegenstände existieren [Code]
`server/inventory-write.ts:19`. Bei einem Platzierungsfehler eines Nicht-Eigentümers wird die generische Meldung **nur dann** gezeigt, wenn `context.items.some(i => i.visibility === "private")`. Gibt es keine privaten Gegenstände, kommt die konkrete Meldung (z. B. „Oberkörper ist bereits durch … belegt“). `context.items` enthält auch **archivierte** private Einträge.
- **Reproduktion**: Die SL legt absichtlich einen ungültigen geteilten Gegenstand an, z. B. auf einen Slot, den ein *sichtbarer* geteilter Mantel schon belegt. Antwortet der Server mit „…Eigentümer Kapazität und Belegung prüfen lassen; private Gegenstände bleiben verborgen“, existiert mindestens ein privater (auch archivierter) Gegenstand. Kommt der Klartext, gibt es keinen.
- **Risiko**: Das Schutzziel „private Gegenstände dürfen SL nicht verraten werden“ ist auf der Ebene der Existenz verletzt. Der vorhandene Test `INV2 hidden slot collision` prüft nur, dass weder Name noch ID im Text stehen.
- **Kleinste Korrektur**: Für Nicht-Eigentümer *immer* die generische Meldung ausgeben. Der Klartext ist nur zulässig, wenn der Fehler allein aus sichtbaren Einträgen folgt. Dazu `placementIssue` zusätzlich gegen `items.filter(canRead)` prüfen und nur bei identischem Ergebnis den Klartext zeigen.

### H2 – Fehler · Privatsphäre: Slot-, Kapazitäts- und Körperplatz-Orakel [ausgeführt B-02, Code]
Die Platzierung wird richtigerweise gegen das *vollständige* Inventar geprüft (`inventoryWriteContext`). Die SL sieht in der Projektion aber nur `used` ohne private Einträge (`server/inventory.ts:110`). Daraus ergibt sich ein Orakel:
- **Reproduktion B-02**: Profil 8 Slots, 3 private Slots, sichtbar 0 belegt. Eine SL-Platzierung mit slotCost 5 geht durch, mit 6 scheitert sie. Durch Probieren von slotCost 1–20 ermittelt die SL die private Belegung exakt. Ebenso bedeutet eine Ablehnung auf `TORSO` bei sichtbar freiem TORSO: Dort trägt der Spieler etwas Privates. Ein fehlgeschlagener Versuch hinterlässt keine Spur; ein erfolgreicher lässt sich archivieren.
- **Risiko**: Anzahl, Slotsumme und Körperplätze privater Gegenstände sind ableitbar. Das ist unabhängig von H1; H1 macht es nur bequemer.
- **Kleinste Korrektur (Entscheidung nötig)**: (a) Von der SL angelegte oder verschobene Gegenstände standardmäßig `STORED` ohne Körperplatz; mitgeführt oder ausgerüstet erst nach Bestätigung durch den Eigentümer. Oder (b) die SL-Kapazitätsprüfung bewusst gegen die sichtbare Teilmenge laufen lassen und die Überbelegung beim Eigentümer als Warnung zeigen. Variante (a) erhält die physische Konsistenz.

### H3 – Risiko · Gemappte Altfelder gehen bei Teil-Payloads verloren, auch `weightKg` [ausgeführt B-12 (Muster), Code]
`server/inventory.ts:81` `itemBody`: `{ ...previous, weightKg: data.weightKg, unitWeightGrams: …, catalogItemId: …, container: …, parentContainerId: …, imageFileId: … }`. Fehlt ein Feld im Request, überschreibt `undefined` den alten Wert, und `JSON.stringify` lässt den Schlüssel dann ganz weg. Erhalten bleiben nur *nicht gemappte* Felder; genau das prüft der Test `INV2 … preserves unmapped legacy extension fields`.
- **Reproduktion B-12**: `previous = {weightKg:2, parentContainerId:'item.bag', catalogItemId:…}` und ein Request ohne diese Felder ergeben den Body `{quantity:1, legacyExtension:…}`: Die Altnotiz `weightKg` ist weg, der Gegenstand liegt still außerhalb der Tasche, und die Katalogverknüpfung fehlt.
- **Risiko**: Der Brief verlangt ausdrücklich „alte weightKg-Notiz erhalten“. Das gilt im Moment nur, wenn *jeder* Client das komplette Objekt zurückschickt; das gilt auch für Archivieren und Wiederherstellen. Ein neuer katalogbewusster Client oder ein schlanker Archiv-Aufruf verliert Daten.
- **Kleinste Korrektur**: Im Schema `weightKg` (und die anderen gemappten Felder) dreiwertig behandeln: fehlend = behalten, `null` = löschen, Wert = setzen. In `itemBody` nur übernehmen, wenn `key in data`. Dazu einen Integrationstest „PATCH ohne weightKg behält weightKg“.

### H4 – Fehler · Unlesbare Altlast verschwindet still aus der Eigentümer-Ansicht, die Last gilt trotzdem als vollständig [Code]
`server/inventory.ts:102`: Einträge, bei denen `parseItem` scheitert, werden in der Projektion per `.filter(i => !!i)` verworfen. `carryState(..., complete = selected.own)` meldet für den Eigentümer `complete: true`, weil `inventoryLogistics` die verworfenen Einträge nie sieht. Gleichzeitig blockiert `inventoryWriteContext` (`:93`) *jede* Schreiboperation mit „unlesbare Legacy-Daten“.
- **Reproduktion**: Ein Altdatensatz mit `quantity` fehlend oder `0`, `slotCost: 25`, 21 Tags oder `weightKg: "2 kg"` erzeugt eine Eigentümer-Ansicht ohne diesen Eintrag und mit `complete: true`. Jedes Speichern liefert dann 409, ohne dass sichtbar ist, welcher Eintrag schuld ist.
- **Kleinste Korrektur**: In der Projektion die Anzahl unlesbarer Einträge zählen, `complete` auf `false` setzen und für den Eigentümer einen neutralen Platzhalter („1 Altdatensatz muss geprüft werden“) mit ID zurückgeben; für die SL nur, wenn der Datensatz für sie lesbar ist.

---

## Priorität MITTEL

### M1 – Fehler · Jede Bearbeitung eines archivierten Gegenstands stellt ihn wieder her [Code]
`server/inventory-write.ts:18`: `lifecycleStatus = action === "archive" ? "ARCHIVED" : "ACTIVE"`. Es gibt keine eigene Aktion `restore`. Ein Tippfehler-Fix im Archiv reaktiviert den Gegenstand also, belegt Slots und kann an Körperplätzen kollidieren. `ownItem` prüft den Lebenszyklus nicht.
- **Reproduktion**: Gegenstand archivieren, dann `PATCH action:"update"` mit nur geänderter Beschreibung: Er ist wieder `ACTIVE`. Der Test `INV2 archive and restoration` nutzt genau dieses Verhalten als „Wiederherstellen“.
- **Korrektur**: `action: "restore"` explizit einführen. `update` auf einem archivierten Eintrag entweder ablehnen oder archiviert lassen.

### M2 – Fehler · Status und Ort dürfen sich widersprechen: „Ausgerüstet“ ohne Körperplatz [Code, ausgeführt B-07]
`validateCategory` (`server/inventory.ts:13–26`) lehnt nur `BODY+Gelagert` und `STORED≠Gelagert` ab. `status:"Ausgerüstet"` ohne `location` wird als `BACKPACK` gespeichert (`itemBody`, Zeile 81); `status:"Mitgeführt"` mit `location:"BODY"` geht ebenfalls durch. `statusForLocation` existiert, wird aber nicht erzwungen.
- **Reproduktion**: Beliebig viele Einträge mit `status:"Ausgerüstet"` und ohne `location` anlegen. Sie belegen keinen Körperplatz, `inventorySummary.equipped` zählt sie aber (Zeile 107/109). B-07: Ein Inhalt mit Datensatzstatus `Gelagert` in einer mitgeführten Tasche zählt korrekt als mitgeführt, der gespeicherte Status bleibt aber falsch.
- **Korrektur**: `status` serverseitig aus `location` ableiten (`statusForLocation`). Für Inhalte den Status nicht speichern oder bei jeder Ableitung ignorieren.

### M3 – Risiko · Ein einzelner Konsistenzfehler blockiert das ganze Inventar, bis hin zur Sackgasse in der UI [ausgeführt B-05, Code]
`logisticsIssue` (`domain/inventory-logistics.ts:70`) gibt den *ersten* Fehler des gesamten Waldes zurück, auch wenn er mit dem Kandidaten nichts zu tun hat.
- **Reproduktion B-05**: Existiert ein verwaister Inhalt (Elternteil fehlt), scheitert das Anlegen eines völlig unabhängigen gelagerten Gegenstands mit „Aktiver Behälter nicht verfügbar“.
- **Verschärfung [Code]**: `itemRows` (`server/inventory.ts:58`) schließt Entities mit `canon_status='GM_SECRET'` aus. Wird eine Tasche so markiert, verwaisen ihre Inhalte. Die Projektion setzt dann bei diesen Inhalten `parentContainerId = undefined` und `canEdit = false` (Zeile 104). Der Eigentümer kann den einzigen reparierenden Schritt in der UI also nicht ausführen, und alle Schreibvorgänge sind blockiert. **[unverifiziert]** ist, ob `GM_SECRET` auf Inventar-Entities überhaupt gesetzt werden kann.
- **Korrektur**: Vorbestehende Fehler von neuen unterscheiden: Abweisen nur, wenn der Kandidat einen Fehler *einführt* oder nicht verringert. Reparaturen (Inhalt aus verwaister Zuordnung lösen) immer zulassen und in der UI anbieten.

### M4 – Entscheidung, aber ausnutzbar · Menge, `stackLimit` und Katalogwerte werden serverseitig nicht durchgesetzt [ausgeführt B-03, Code]
- `slotCost` gilt pro Eintrag; die Menge (bis 100000) beeinflusst weder Slots noch Tragbarkeit. **B-03**: 100000 Vorschlaghämmer (550 t) passen in `BODY_ONLY` mit 4 Slots.
- `catalogItemId` wird nur auf Existenz geprüft (`server/inventory.ts:21`). `stackLimit`, `unitWeightGrams`, `slotCost`, `container.maxContentWeightGrams` und sogar die Kategorie sind frei überschreibbar. Ein Gegenstand „Teddybär“ mit `catalogItemId: item.pistole-kompakt-9mm` zeigt das offizielle Pistolenbild (`catalogAssetPath`, Zeile 55).
- **Korrektur (Entscheidung)**: Mindestens `quantity ≤ stackLimit` bei katalogverknüpften Einträgen. Abweichungen von Katalogwerten entweder erlauben und als „angepasst“ markieren oder die Katalogverknüpfung lösen. Kategorie und Bild nur bei passender Kategorie zeigen. Ob Gewicht künftig in die Traglast eingeht, ist eine offene Regelfrage; heute ist Gewicht reine Anzeige.

### M5 – Risiko · Die SL sieht private Aktivität über `carry.revision` [Code]; Ereignislog [unverifiziert]
Jede private Änderung erhöht die Version des Trageprofils (`inventory-write.ts:25`). Die SL-Projektion liefert `carry.revision` mit (`server/inventory.ts:110`). Springt die Revision ohne sichtbare Änderung, war der Spieler privat aktiv; Anzahl und Zeitpunkt sind ablesbar.
`world_events` erhält auch für private Gegenstände eine Zeile mit `entity_id` = private Item-ID (Zeile 32), ohne eigene Sichtbarkeitsspalte. Ob die SL Ereignisse oder Exporte lesen kann, ist im Paket nicht enthalten.
- **Korrektur**: Der SL eine abgeleitete, nur bei sichtbaren Änderungen steigende Revision oder ein undurchsichtiges Token geben; die CAS-Prüfung serverseitig über die echte Version laufen lassen. Für `world_events` die Sichtbarkeit des Gegenstands übernehmen oder bei privaten Gegenständen die ID weglassen; das muss Codex verifizieren.

### M6 – Fehler (Katalog, mein eigener) · Katalogwaffen tragen keine vollständigen Waffenprofile; die Verdeckungsregel greift nie [Code]
`catalogDraftInventory` (`domain/item-catalog.ts:50`) übernimmt richtigerweise **keine** Kampfwerte. Mein Katalog liefert aber auch keine Daten für `WeaponProfile` (`range`, `rate`, `capacity`, `concealability`, `concealmentClass`). `concealmentWarning` (`inventory-rules.ts:28`) braucht `weaponProfile.concealmentClass`.
- **Reproduktion**: Die katalogbasierte Pumpflinte in `JACKET_INNER_LEFT` erzeugt keine Warnung, solange der Spieler das Profil nicht selbst ausfüllt. Betroffen sind alle 40 Angriffs-Items. Magazine und Munition sind nicht an Waffentypen gekoppelt (`capacity` und Munitionsart fehlen).
- **Korrektur**: Katalogfelder `weaponTemplate: {concealmentClass, range, rate, capacity, ammoGroup}` als `draft` ergänzen. Davon nur `concealmentClass` übernehmen, das ist keine Kampfregel, sondern eine Verdeckungsangabe; alles andere bleibt Entwurf. Diese Daten kann ich liefern.

### M7 – Fehler (Katalog, mein eigener) · „0 €“ vermischt unbewertet, unverkäuflich und kein Handelswert; Bargeld ist Handelsware [Code + Daten]
- 60 Items haben `minorUnits: 0`, darunter 11 `unique` und 6 `restricted`. Begründungen: „Kein Handelswert“ (23), „Unikat“, „Fundstück“, „nicht bewertet“. `catalogPage` gibt `price` unverändert aus, eine UI zeigt also „0 €“ = gratis.
- `item.bargeld-buendel` (1.000 € Nennwert) steht beim Kurator im Sortiment, Ankauf 55 %. Geld als Ware führt zu absurden Kauf- und Verkaufspfaden (Geld gegen Geld mit Verlust). Ebenso `item.geschenkgutschein` beim Späti.
- **Korrektur**: Preisobjekt um `valuation: "priced" | "unpriced" | "no-market"` ergänzen oder `minorUnits: null` erlauben; die UI zeigt dann „nicht bewertet“. Bargeld aus den Händler-Sortimenten nehmen und als Währung behandeln. Dafür braucht es eine Schema-Entscheidung von Codex; die Daten passe ich danach an.

---

## Priorität NIEDRIG / Produktentscheidungen

- **N1 – Entscheidung · Physische Taschen kosten zusätzliche Slots [ausgeführt B-04]**: 10 lose Gegenstände belegen 10 Slots. Dieselben 10 in einem Expeditionsrucksack (slotCost 3) belegen 13, obwohl das Profil `BACKPACK_LARGE` den Rucksack schon abbildet. Das ist konsistent, seit Codex die Gleichsetzung mit Trageprofilen entfernt hat, für Spieler aber widersinnig. Vorschlag: den slotCost eines Behälters bei aktiver Profilwahl auf 0 setzen oder Taschen ausdrücklich als „Ordnung, keine Kapazität“ beschriften.
- **N2 – UX · Freigabe einer gefüllten Tasche lässt sich nicht ändern [ausgeführt B-08]**: Erst leeren, dann ändern, dann wieder füllen. Das ist sicher, aber umständlich. Vorschlag: eine atomare Aktion „Tasche samt Inhalt freigeben“ (nur Eigentümer, prüft alle Kinder).
- **N3 – UX · Archiv-Reihenfolge [ausgeführt B-06]**: Inhalt archivieren, dann Tasche archivieren, dann Inhalt wiederherstellen scheitert mit „Aktiver Behälter nicht verfügbar“. Das ist korrekt; die Meldung sollte aber „zuerst Tasche wiederherstellen oder Inhalt ausräumen“ anbieten.
- **N4 – Risiko · Tasche ohne Eigengewicht [ausgeführt B-10]**: Inhalte müssen gewogen sein, die Tasche selbst nicht. Dann ist die Last `complete: false`. Konsequent wäre: Ist eine Tasche begrenzt, braucht auch sie ein Stückgewicht.
- **N5 – Härtung · Domain-Meldung enthält private Namen [ausgeführt B-01]**: `placementIssue` liefert „… bereits durch GEHEIMER_DOLCH belegt“. Nur `inventory-write.ts:19` maskiert das. Wer `placementIssue` künftig anderswo nutzt, leakt. Vorschlag: Die Domain-Funktion gibt einen Code samt ID zurück; den Text formuliert der Server abhängig von der Rolle.
- **N6 – Härtung · `inventoryLogistics` meldet bei Teilmengen `complete: true` [ausgeführt B-11]**: Korrekt kompensiert wird das nur durch `complete = selected.own` im Server. Vorschlag: einen Parameter `excerpt: boolean` in der Domain-Funktion.
- **N7 – latent · Eigentümerwechsel bricht die Trageprofil-CAS [Code]**: `carryId = "carry."+characterId` ist fest, gesucht wird aber per `owner_id` (`server/inventory.ts:85`). Nach einem künftigen Charaktertransfer findet `carryState` keine Zeile (Revision 0), `INSERT OR IGNORE` greift wegen derselben ID nicht, und `UPDATE … owner_id=neu` ändert nichts: Jede Schreiboperation endet mit 409. Ein Transfer ist heute nicht implementiert; der Transfer-Workflow muss das Profil mit umschreiben.
- **N8 – klein**: `catalogPage.readyAssetCount` zählt *alle* Manifest-Einträge, nicht nur `ready` (`server/item-catalog.ts:27`). Falsch, sobald geplante Einträge im Manifest liegen. `revision: '858d332+integration-1'` ist hart kodiert.
- **N9 – nicht geprüft**: Der Profil-Endpunkt (`PATCH /api/inventory/profile`) liegt nicht im Paket. Ob ein Verkleinern unter die aktuelle Belegung abgelehnt wird und ob der Endpunkt dieselbe CAS nutzt, ist **[unverifiziert]**. `expectedRevision` (pro Item) wird in `writeInventoryItem` nicht verglichen. Das ist unkritisch, weil jede Item-Änderung die Trageprofil-Version erhöht, aber falls die Route es nicht prüft, ist das Feld Dekoration.
- **N10 – Entscheidung**: Die SL darf geteilte Spielergegenstände ändern, archivieren und in ihrer Menge ändern (`itemCanEdit`). Ob Archivieren durch die SL gewünscht ist, sollte bewusst entschieden werden.

---

## Was nachweislich hält (damit nicht nur Mängel stehen)

- **Zyklen, Selbstverschachtelung, fehlende oder archivierte Eltern, fremder Charakter** werden abgelehnt (Originaltests grün, B-06 bestätigt den Archivpfad). Die Tiefengrenze liegt bei 12 Einträgen in einer Kette (B-09: 12 ok, 13 abgelehnt); die Meldung „zwölf Ebenen“ ist damit korrekt.
- **Keine Doppelgewichte**: Getragen und gelagert summieren nur das Eigengewicht jedes Eintrags (`inventory-logistics.ts:59–61`); Inhalte zählen über die Wurzel genau einmal.
- **Gefüllte Taschen** können weder archiviert noch entkernt noch gestapelt werden. Inhalte können keinen Körperplatz belegen.
- **Charakterwechsel** eines Gegenstands wird abgelehnt (`inventory-write.ts:13`).
- **Die CAS-Konstruktion ist schlüssig**: Alle Datensätze (Item, Entity, Relationship, Event) sind über `_inventoryMutation = op` an genau die gewonnene Trageprofil-Erhöhung gebunden. Ein Verlierer kann die Revision des Gewinners nicht „ausleihen“. Weil *jede* Itemänderung die Trageprofil-Version erhöht, ist der beim Lesen validierte Wald genau der festgeschriebene. Voraussetzung dafür: Kein anderer Schreibpfad umgeht das. Laut Integrationstest ist der generische Schreib- und Löschpfad gesperrt; geprüft habe ich das nicht.
- **Keine Regelaktivierung aus dem Katalog**: `catalogDraftInventory` übernimmt weder `combat` noch `actions` noch `price`, nur Name, Kategorie, Beschreibung, Tags, Slots, Gramm und Behälter. Es gibt keine Formeln und kein `eval`. Gramm sind ganzzahlig 0–100.000.000 validiert (Schema und `validMass`). `weightKg` wird nicht in Gramm umgerechnet, sondern bleibt als „ohne Stückgewicht“ markiert.

---

## Katalog: ehrliche Eigenkritik (Commit 858d332)

Mein ursprünglicher `validate.mjs` hat Struktur geprüft, aber mehrere Sachfehler nicht erkannt:

1. **Behälter stapelbar**: `item.plastiktuete-discounter` hatte stackLimit 5 trotz Container. Codex hat das gefunden; mein Validator prüfte „Container ⇒ stackLimit 1“ nicht. Die übrigen 61 Behälter sind auf 1. Der Fix liegt in Codex' Quellkopie; meine `src/` hat noch 5 und muss nachgezogen werden, sonst führt der nächste Build den Fehler wieder ein.
2. **Waffenprofile unvollständig** (siehe M6): Reichweite, Feuerrate, Magazin und Verdeckungsklasse fehlen bei allen 40 Waffen. Verdeckungshinweise stehen nur als Fließtext in Notizen.
3. **0-€-Semantik und Bargeld als Ware** (siehe M7).
4. **Qualitative Fast-Duplikate**, die sich optisch, aber kaum funktional unterscheiden:
   - vier Patronenschachteln (Pistole, Revolver, Büchse, Schrot; der Brief warnt ausdrücklich vor Munition je Kaliber)
   - drei weiche Säcke (Seesack, Sporttasche, Wäschesack)
   - fünf Akten- und Hartschalenkoffer (Lederaktentasche, Alu-Aktenkoffer, Pilotenkoffer, Sicherheitskoffer, Schutzkoffer)
   - vier Licht- und Kerzenartikel (Teelichter, Stumpenkerzen, Grablichter, Ritualset)
   - drei Feuerquellen (Einweg-, Sturmfeuerzeug, Sturmstreichhölzer)

   Vorschlag: Munition auf eine Sorte je Waffengruppe mit `ammoGroup` zusammenführen (2–3 Items). Die übrigen Gruppen als Varianten kennzeichnen statt löschen, damit die IDs stabil bleiben.
5. **Kategorie-Inkonsistenzen**:
   - Verbrauchsgüter außerhalb von *Verbrauchsgegenstand*: Batterien (Elektronik), Kabelbinder, Gewebeband, Knicklichter, Rettungsdecke (Werkzeug)
   - die Einwegkamera steht unter Verbrauch, die Sofortbildkamera unter Elektronik
   - die laminierte Fluchtliste ist ein Dokument, steht aber unter *Sonstiges/Haushalt*
   - „Improvisierte Waffen“ macht Alltagswerkzeug (Brecheisen, Radkreuz, Kettenschloss, Billardqueue) zur Kategorie *Waffe*, während Bolzenschneider und Vorschlaghammer *Werkzeug* ohne Kampfwerte bleiben
6. **Modellierungsbrüche durch `slotCategoryIssue`**: Quarzsandhandschuhe (Waffe) können nicht als Handschuhe getragen werden. Stirnlampe, Kopfhörer und Actioncam liegen auf `ACCESSORY` statt Kopf, das Schulterholster nicht auf `TORSO`. Das waren meine Ausweichlösungen; richtig wäre eine Produktentscheidung zur Slotregel, z. B. tragbare Ausrüstung je Item erlauben.
7. **Sachfehler einzelner Werte**:
   - `item.bargeld-buendel` wiegt 100 g; 10 Banknoten wiegen etwa 10 g.
   - `item.fuehrerschein` kostet 1.500 €. Das ist der Preis der Fahrschule, kein Preis eines Gegenstands.
   - Charaktergebundene Dinge (eigener Ausweis, eigener Schlüsselbund, Kinderzeichnung, fremdes Tagebuch) sind keine Katalogware. Vorschlag: `acquisition: "narrative-only"`.
8. **Rüstungsstapelung undefiniert**: 12 Rüstungswerte verteilen sich auf HEAD, TORSO, OUTERWEAR und LEGS. Würde eine spätere Integration sie aufaddieren, ergäben Helm + Hose + Jacke + Weste 6 und damit mehr als das V20-Maximum 5. Bis eine Regel existiert, gilt: nicht summieren, höchsten Wert nehmen oder nur TORSO und OUTERWEAR werten (Entscheidung).

Die Punkte 1, 2, 4, 5 und 7 kann ich in `src/` korrigieren, ohne IDs zu ändern; Varianten werden dabei markiert, nicht gelöscht. Punkte 3, 6 und 8 brauchen zuerst eine Schema- oder Regelentscheidung.

---

## Testlücken in der vorhandenen Suite

Es fehlen Tests für:
- die Existenz-Unterscheidung über den Meldungstyp (H1) und das Slot-Orakel (H2)
- PATCH ohne `weightKg` oder `parentContainerId` (H3)
- unlesbare Altlast in der Projektion (H4)
- Update eines archivierten Gegenstands ohne Wiederherstellungsabsicht (M1)
- `Ausgerüstet` ohne `location` (M2)
- eine unabhängige Schreiboperation bei vorbestehender Inkonsistenz (M3)
- `quantity > stackLimit` (M4)
- `carry.revision` in der SL-Projektion (M5)

Der Parallel-Test `LOG parallel capacity and quantity changes` belegt die CAS (einer gewinnt), aber nicht, dass ein *ohne* Parallelität kombiniert ungültiger Zustand abgelehnt würde. Das deckt `LOG over-capacity update` ab, nur in einer anderen Konstellation.

## Dateien dieses Audits

- `INTEGRATION-AUDIT.md`: dieser Bericht
- `audit/repro.test.mjs`: 12 ausgeführte Reproduktionen B-01 bis B-12. Aufruf: `node --test audit/repro.test.mjs`
