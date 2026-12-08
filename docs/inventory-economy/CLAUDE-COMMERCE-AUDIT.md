# COMMERCE-AUDIT – unabhängige Prüfung von `reference/commerce-review/`

Stand 2026-11-18, Claude-Arbeitsordner `inventory-catalog-2026-11-18`. Grundlage: bereinigte Momentaufnahme (15 Dateien, 89 KB), Brief `COMMERCE-AUDIT-BRIEF.md`. Keine Implementierungsdatei geändert, nichts installiert, kein Produktionszugriff, kein Push.

**Kein Freigabeurteil.** Dass der Kernkauf in meinen Reproduktionen hält, belegt keine Sicherheit des Gesamtsystems. Route-, Zugriffs- und Inventarschicht liegen nur teilweise oder gar nicht im Snapshot.

## Nachweisarten

| Kürzel | Bedeutung |
|---|---|
| **[A]** ausgeführt | Eigener Test in `audit/commerce-repro.test.mjs` gegen die **echten** Module `commerce-purchase-plan.ts`, `commerce-management-plan.ts`, `campaign-export.ts` und die **echte** Migration `0019`. Er hält das aktuelle Verhalten fest: Ist ein BEFUND-Test grün, ist der Befund belegt. |
| **[L]** gelesen | Aus dem Code abgeleitet, nicht ausgeführt |
| **[N]** nicht geprüft | Behauptung oder Abhängigkeit außerhalb des Snapshots |

Ausführung: `node --test audit/commerce-repro.test.mjs` mit Node v24.22.1 und dem eingebauten `node:sqlite` (SQLite 3.53.4). Ergebnis: **10/10 grün**, davon 7 BEFUND und 3 HÄLT.

Einschränkungen der Ausführung:
- Statt D1/Miniflare läuft SQLite. Miniflare ist nicht vorhanden und wurde nicht installiert.
- Ein D1-Batch wird als `BEGIN IMMEDIATE … COMMIT/ROLLBACK` nachgebildet. „Parallel“ heißt: zwei Pläne werden aus demselben gelesenen Stand gebaut und nacheinander ausgeführt, so wie D1 Batches serialisiert.
- **Synthetisch und damit Annahme:**
  - das Basisschema (`campaigns`, `members`, `records`, `entities`, `relationships`, `world_events` und die Exporttabellen);
  - ein Trigger `records → entities`. Der Kauf setzt ihn voraus, denn er aktualisiert `entities` direkt nach dem `records`-INSERT.
- Die Route-Funktionen `purchase()`, `manageCommerce()` und `commerceView()` sind nicht importierbar, weil sie `@/`-Aliasse und zod brauchen. Ihre Zustandsermittlung ist im Test nachgebaut. Eine SQL-Abfrage (K-06) ist wörtlich übernommen.
- Die mitgelieferten Tests `tests/commerce-purchase.test.mjs` und `tests/inventory-migration.test.mjs` konnte ich nicht ausführen: Miniflare und `drizzle/meta/_journal.json` fehlen. `tests/commerce-integration.mjs` braucht einen laufenden Server. Eure Ergebnisse (619 / 2339 / 46, Browserkauf) habe ich deshalb **nicht** nachvollzogen.

## Was hält (unabhängig bestätigt)

- **[A] K-01: Der Kauf ist atomar.**
  - Ein still ignorierter Teilschritt (Trigger `RAISE(IGNORE)` auf `relationships`) lässt den finalen `CHECK(integrity=1)` scheitern. Geld, Bestand, Carry und Gegenstand bleiben dann unverändert.
  - Ein Retry mit derselben `clientRequestId`, aber neu gelesenem Stand, bucht nicht doppelt.
- **[A] K-02, Preisänderung:** Ändert die SL den Preis zwischen dem Lesen und dem Batch, ist der Batch ein No-op. Die Revision bindet den Preis also, ein ABA-Fall ist nicht möglich: Versionen steigen monoton, Angebote werden nicht gelöscht, und `UNIQUE(campaign, merchant, catalog_item)` verhindert eine Neuanlage.
- **[A] K-02, letzte Einheit:** Zwei Käufe der letzten Einheit, gebaut aus demselben Stand, ergeben genau eine Buchung.
- **[A] K-02, fremde Kampagne:** Ein Akteur einer fremden Kampagne bucht mit einem sonst gültigen Stand nichts.
- **[A] K-10: Geldwerte sind ganzzahlig.** `CHECK(typeof=integer)` und die Obergrenze greifen, und `adjustmentPlan` verweigert einen negativen Endstand.
- **[L]** Der Server leitet Preis, Eigentümer und Gegenstandskörper selbst ab. Die Eingaben `unitPriceMinor` und `ownerId` werden von `.strict()` abgewiesen. Das Produkt aus Preis und Menge wird vor jeder Rechnung auf `isSafeInteger` geprüft (`commerce.ts:43-44`).
- **[L]** Die SL-Gutschrift speichert keinen Vor- oder Nachher-Kontostand; das ist in K-03 als Gegenprobe ausgeführt. In der Händlerverwaltung ist `balance_minor` nicht sichtbar.

## Befunde

### Hoch

**H1: Frei erstellte Katalogkopien umgehen den Handel. Kaufware hat keine Herkunft. [L], teilweise [A]**
- **Kopien:** Die normale Inventaranlage prüft nur, ob ein Katalogeintrag existiert (`reference/implementation/server/inventory.ts:21`; das ist der ältere Snapshot, die aktuelle Fassung liegt nicht vor **[N]**). Ein Spieler kann also `item.pistole-…` oder Munition mit beliebiger `quantity` bis 100000 selbst anlegen, ohne Konto, Angebot oder Beleg.
- **Keine Herkunft [A] K-07:** Der gekaufte Gegenstand trägt keinen Rückverweis auf seinen Beleg. Gekaufte und selbst angelegte Kopien sind im Inventar nicht unterscheidbar.
- **Nachträgliche Mengenänderung [L]:** Nach dem Kauf darf der Eigentümer die Menge über den normalen Patch ändern (`inventory-write.ts`, älterer Snapshot).
- **Folge:** Preis, Bestand und `stackLimit` sind nur für ehrliche Spieler bindend. Der Händlerkauf mit Beleg ist dann eine Komfortfunktion, keine Erwerbsregel.
- **Gegenbeispiel:** Ein Spieler kauft eine Schachtel Munition für 30 €. Danach setzt er per Patch die Menge von 1 auf 50, oder er legt eine zweite Kopie mit `catalogItemId` direkt an.
- **Vorschlag, als Produktentscheidung:**
  1. `acquisition: { kind: 'purchase', receiptId }` in den Gegenstandskörper schreiben.
  2. Für Gegenstände mit `catalogItemId` die Felder Menge, Katalogkennung und Herkunft für Spieler sperren, oder Kopien nur als „SL-Gewährung“ mit Beleg zulassen.
  3. Selbst angelegte Katalogkopien in der SL-Sicht markieren.

**H2: Der „private“ Kontostand ist für die SL exakt rekonstruierbar, im Export und live. [A] K-04**
- **Was verborgen ist:** Der Kampagnenexport blendet fremde Konten, Kaufbelege und `commerce.purchase`-Ereignisse aus. Genau das prüft `tests/commerce-integration.mjs:51`.
- **Was trotzdem drin ist:**
  - die privaten `records` vom Typ `inventar`, mit `catalogItemId` und `quantity`, dazu `relationships` vom Typ `character.owns`;
  - `commerce_stock` mit Preis und Menge;
  - die eigenen Gutschriftbelege der SL.
- **Rekonstruktion im Test:** Gutschriften minus Kaufmengen mal Preis. Ergebnis 8500 = tatsächlicher Kontostand.
- **Weitere Spuren:** Auch `inventory_carry._inventoryActor` nennt den Akteur jeder Mutation.
- **Live ohne Export [L]:** Die Händlerverwaltung zeigt die Bestandsmenge laufend (`commerce-management.ts:55`). Ist die SL die einzige Geldquelle, ist der Kontostand auch ohne Export ableitbar.
- **Folge:** Die Zusage im UI („fremde Kontostände werden hier nicht angezeigt“, `commerce-manager.tsx:42`) stimmt wörtlich. Das Schutzziel „SL kennt den Kontostand nicht“ wird aber nicht erreicht, und der Integrationstest belegt es nur scheinbar.
- **Vorschlag:** Erst entscheiden, ob die SL Kontostände kennen darf.
  - **Ja:** Die Verschleierung aufgeben und den Kontostand offen zeigen. Das ist ehrlicher.
  - **Nein:** Private Inventar-Datensätze und die Bestandshistorie aus dem SL-Export nehmen und die Livemenge nicht mehr exakt zeigen. Das ist ein großer Eingriff.

### Mittel

**M1: Kontostände stehen im allgemeinen Ereignisprotokoll. [A] K-03**
- `purchasePlan` schreibt `balanceBeforeMinor` und `balanceAfterMinor` in `world_events.payload` (`commerce-purchase-plan.ts:24`, `:48`).
- Einzige Barriere ist der Typfilter `type NOT LIKE 'commerce.%'` im Kampagnenexport (`campaign-export.ts:34`).
- Jeder andere Leser von `world_events`, etwa eine Chronik, ein Feed oder eine SL-Zeitleiste, gibt den Kontostand heraus. Ob es solche Leser gibt, ist **[N]**: Sie liegen nicht im Snapshot.
- Die Gutschrift lässt die Kontostände bewusst weg; der Kauf sollte das ebenso tun. Der Beleg in `commerce_receipts` darf sie behalten.

**M2: Nach einem Besitzerwechsel sieht der neue Besitzer die Kontostände des alten. [A] K-06**
- `commerceView` lädt die Belege allein über `body.characterId` (`commerce.ts:25`), ohne Konto- oder Akteursbezug.
- Nach der Übertragung von `char-a` von A an B liefert die wörtlich ausgeführte Abfrage B die Kaufbelege von A, samt `balanceBeforeMinor` und `balanceAfterMinor`.
- Der Export filtert dagegen über `account.owner_id`. Konto und Ansicht widersprechen sich also.
- **Zusätzlich [L]:** Das Konto gehört weiter A. B kann nicht kaufen (`commerce.ts:35-36`, 409 „kein geprüftes Eurokonto“). Die SL kann nicht buchen (`commerce-management.ts:38`, 409). Ein Übernahmepfad fehlt.
- Abfrage ergänzen um: `AND EXISTS(SELECT 1 FROM commerce_accounts a WHERE a.character_id=? AND a.owner_id=?)`, oder filtern nach `actor_id`.

**M3: Nach einem unklaren Fehler kann das UI einen zweiten Kauf auslösen. [L]**
- **Ablauf:**
  1. Die Antwort geht verloren, nachdem der Server schon gebucht hat (Netz, Timeout).
  2. `commerce-panel.tsx:27` zeigt nur die rohe Fehlermeldung.
  3. „Erneut laden“ holt die neue Angebotsrevision (r+1).
  4. Damit ändert sich die Signatur in `commerce-panel.tsx:22-23`, und der nächste Klick erzeugt eine **neue** `clientRequestId`. Das ist ein zweiter, regulärer Kauf.
- Das Laden setzt die Meldung zurück (`:15`) und sagt nicht „dein Kauf ist erfolgt“. Belege sieht man nur im Kontomodus.
- Klickt man ohne Neuladen erneut, greift der Replay korrekt.
- **Vorschlag:**
  - Bei einem Fehler ohne HTTP-Status oder mit 5xx den Text „Kauf möglicherweise ausgeführt – Beleg prüfen“ zeigen.
  - Nach dem Neuladen einen Beleg mit der gemerkten `clientRequestId` abfragen und anzeigen.
- **Verwandt [N]:** Liest D1 mit Read-Replication, kann `receiptFor` direkt nach dem Commit einen Replikat-Stand sehen und 409 „gleichzeitig geändert“ melden, obwohl gebucht wurde (`commerce.ts:51-52`). Die Antwort aus `result[1].meta.changes` und `RETURNING` des Batches wäre robuster.

**M4: Der Kampagnenexport ist je SL unvollständig. [A] K-05**
- Belege und `world_events` vom Typ `commerce.*` exportiert nur, wer selbst Akteur ist oder das Konto besitzt.
- Händler- und Angebotsbelege der Co-SL fehlen im Export der Haupt-SL, der Händler selbst ist enthalten. Umgekehrt fehlen der Co-SL die Kontobuchungen der Haupt-SL.
- Eine Sicherung über `?scope=campaign` stellt also die Prüfspur nicht wieder her.
- Für `merchant` und `stock` ist der Filter unnötig, denn dort steht nichts Privates. Für `adjustment` ist er eine Produktentscheidung.

### Niedrig

**N1:** Jeder Kauf erhöht die Angebotsversion. Ein gleichzeitig vorbereiteter Kauf eines anderen Spielers scheitert dann mit 409, obwohl Preis und Menge passen. **[A] K-08** Bei beliebten Angeboten gibt es damit unnötige Konflikte. Ein Ausweg wäre, einen Preisstand (`priceRevision`) vom Mengenstand zu trennen und die Menge nur mit `quantity>=?` zu sichern.

**N2:** Ein zweites Angebot für denselben Katalogeintrag endet als No-op. **[A] K-09** Die Route meldet dann irreführend „gleichzeitig geändert oder nicht mehr verfügbar“ (`commerce-management.ts:45`), statt „Angebot existiert bereits“.

**N3:** Gleiche Kaufware wird nie gestapelt. Drei Käufe ergeben drei Datensätze. **[A] K-07** Das betrifft Inventarübersicht und Slotzählung.

**N4, Quoten und Grenzen [L]:**
- Es gibt keine Obergrenzen für Händler, Angebote, Gutschriften oder Belege je Kampagne. Händler und Angebote haben je bis zu 10 000 Zeichen in `description` und `gm_notes`, und Belege werden nie gelöscht.
- `commerceView` scannt bei jedem Aufruf die Belege über `json_extract(body,'$.characterId')`; dafür gibt es keinen Index.
- Pro Angebotszeile läuft `findCatalogItem` als lineare Suche über 570 Items, bei bis zu 1000 Zeilen.
- Ein Ratenlimit für GET `/api/commerce` ist im Snapshot nicht sichtbar **[N]**.

**N5, Debit-Orakel für die SL [L]:** `commerce-management.ts:39-40` meldet „überschreitet den zulässigen Kontostand“, sobald `balance+delta<0`. Gelingt der Versuch, bucht er allerdings ab. Der Spieler sieht die Lastschrift und die Rückbuchung als Belege, das Orakel ist also sichtbar. Es ist nur relevant, wenn H2 nicht ohnehin bestehen bleibt.

**N6:** Spieler sehen `quantity` und `revision` jedes Angebots (`commerce.ts:22`) und damit fremde Käufe in Echtzeit. In der Spielwelt ist das vertretbar, sollte aber bewusst entschieden sein.

**N7, UI [L]:**
- Kaufbelege zeigen im Kontomodus die Belegkennung statt des Gegenstands (`commerce-panel.tsx:44`, `r.body.reason??r.id`).
- Ausverkaufte Angebote bleiben als Kachel sichtbar.
- Die Händlerknöpfe sind während eines laufenden Kaufs nicht gesperrt (`:37`).
- Im Verwaltungsformular überschreibt das Neuladen nach einem 409 ungespeicherte Eingaben der SL still mit dem Serverstand (`commerce-manager.tsx:18`).

**N8, Datenbank als zweite Verteidigungslinie:** Ein aktives Angebot ohne Preis wird nur in der Anwendung verhindert (`commerce-management.ts:33`). Ein `CHECK(status<>'active' OR unit_price_minor IS NOT NULL)` fehlt. Die Ansicht filtert zwar `unit_price_minor>0`.

## Nicht geprüft [N]

- `actor()`, `sameOrigin()`, `gmOnly()`, `failure()` und `api-client`: Ich weiß nicht, welcher Status bei einem Batch-Fehler entsteht. Euer Test erwartet 503.
- `catalogTradable()`: liegt nicht im Snapshot. Ich gehe davon aus, dass es `acquisition==='tradable'` aus `catalog-enrichment.json` prüft. Ob `valuation:'unpriced'` (7 Items) handelbar bleibt, solange die SL einen Preis setzt, ist nicht belegt.
- Aktuelle Fassungen von `server/inventory.ts` (`inventoryWriteContext`, `itemBody`, Carry-Kennung) und `inventory-write.ts`: Herangezogen habe ich die ältere Fassung aus `reference/implementation/`.
- Der echte Trigger beziehungsweise die Entity-Erzeugung beim `records`-INSERT. Prüft die Integritätsprüfung nur `e.content`, nicht `e.visibility` oder `canon_status`, hängt deren Korrektheit an diesem Trigger.
- Weitere Leser von `world_events` (M1) sowie die D1-Read-Replication (M3).
- Rückkauf und Charakterhandel: laut Brief nicht implementiert. Die Belegarten `sale` und `trade` sind im Schema und im UI schon vorgesehen.

## Priorisierte Empfehlung

1. **H1:** Produktentscheidung, ob Katalogkopien gesperrt oder gekennzeichnet werden; dazu die Herkunft (`receiptId`) im Gegenstand.
2. **H2:** Produktentscheidung zur Sichtbarkeit von Kontoständen für die SL; danach Zusagen im UI und den Test `commerce-integration.mjs:51` ehrlich angleichen.
3. **M1** (Kontostand aus `world_events` entfernen) und **M2** (Belegfilter nach Kontobesitz): je wenige Zeilen.
4. **M3:** UI-Zustand „Kauf möglicherweise ausgeführt“.
5. **M4**, dann **N1–N8**.

---

## Anhang: Abgleich der Vampirwelt-Abdeckung im Katalog

Geprüft gegen die 570 Items und `catalog-enrichment.json`. Maßstab bleibt modernes Urban Noir beziehungsweise zeitgenössischer Neo-Noir-Actionthriller. Die Vampirwelt ist Erzählkontext. Es werden keine Blutpunkt- oder Magiewirkungen ergänzt und keine IDs oder Motive geändert.

**Blut und Aufbewahrung: gut abgedeckt.**
- **Vorhanden:**
  - `item.blutkonserve-0neg`, `item.blutkonserve-tierisch`, `item.transfusionsbesteck`, `item.blutentnahme-set`
  - `item.kuehlbox-medizinisch`, `item.thermobox-picknick`, `item.lieferrucksack-thermo`, `item.temperaturlogger-funk`
  - Spuren und Entsorgung: `item.luminol-spray`, `item.chlorreiniger`, `item.enzymreiniger`, `item.muellsaecke-schwer`, `item.leichensack`
- **Lücken:**
  - stationäre Kühlung im Unterschlupf: kein Kühl- oder Gefrierschrank;
  - ein unauffälliges Einzelgefäß; `item.thermoskanne-kaffee` ist als Kaffee beschrieben;
  - ein Behälter für medizinischen Abfall (Kanülen, leere Beutel).
- Wirkung von Blut: bewusst ungeregelt, wie in `CATALOG-CORRECTIONS.md`.

**Maskerade und Identität: gut abgedeckt.**
- **Vorhanden:**
  - Ausweise: `item.ausweis-falsch-gut`, `item.ausweis-falsch-billig`, `item.presseausweis`, `item.dienstausweis-privatdetektiv`, `item.personalausweis-eigen`, `item.reisepass-fremd`
  - Papiere und Telefon: `item.mietvertrag`, `item.gesellschaftsvertrag-briefkasten`, `item.prepaid-wegwerfhandy`, `item.prepaid-sim`
  - Aussehen und Licht: `item.kontaktlinsen-farbig`, `item.make-up-abdeckend`, `item.sonnenbrille-klassisch`, `item.verdunkelungsfolie`
  - Berufskleidung als Tarnung: `item.kasack-pflege`, `item.blaumann`, `item.security-shirt`, `item.priesterkragen`
- **Lücken:**
  - bargeldloses Zahlungsmittel auf einen Tarnnamen: Es gibt keine Bank- oder Debitkarte, nur `item.bargeld-buendel`. Das ist auch für die Economy relevant (Zahlungsmittel statt Ware).
  - lichtdichter Schlafplatz jenseits von Folie und `item.sarg-schlicht`, etwa ein Verdunkelungsrollo oder eine Zeitschaltuhr.

**Persönliche Story-Objekte: gut abgedeckt, überwiegend `narrative-only`.**
- Vorhanden: `item.medaillon-foto`, `item.portraet-miniatur`, `item.fotoalbum-familie`, `item.liebesbriefe-buendel`, `item.tagebuch-fremd`, `item.ehering`, `item.siegelring-familie`, `item.teddybaer-alt`, `item.kinderzeichnung`, `item.tonbandkassette-beschriftet`, `item.zeitungsausschnitte`, `item.negativstreifen`.
- Optionale Lücke: Relikte aus dem Leben vor der Verwandlung mit Berufsbezug, etwa eine alte Erkennungsmarke oder ein Dienstabzeichen.

**Okkulte Gegenstände: vorhanden.**
- Untergruppe „Okkulte & erzählerische Objekte“ mit 15 Items, dazu `item.holzpflock-esche`, `item.silberdolch-zeremoniell`, `item.weihwasser-flakon`, `item.rosenkranz-silber` und `item.grimoire-faksimile`.
- Alle haben **keine** Regelwirkung. Pfählung, Silber und Weihe sind weiterhin bewusst offen.
- **Stilrisiko:** Diese Items kippen leicht in Gothic-Dekoration:
  - `item.kristallkugel`, `item.ouija-brett`, `item.taxidermie-rabe`, `item.puppe-porzellan`
  - `item.schaedel-anatomisch`, `item.sarg-schlicht`, `item.grablichter`
- **Hinweis an die Bildproduktion, ohne Änderung an Motiven oder IDs:** als zeitgenössische Asservate, Flohmarkt- oder Lagerware im verbindlichen Stil `urban-noir-plastic-single-v1` inszenieren, nicht als Gruftkulisse.
