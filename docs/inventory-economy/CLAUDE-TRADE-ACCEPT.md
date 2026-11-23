# Atomarer Annahmekern für Charakterhandel, 2026-11-19

Umfang laut TRADE-ACCEPT-IMPLEMENTATION-BRIEF.md, nicht mehr. Nicht enthalten: Dienst, Route, Zugriffsschicht, UI und Medienroute; außerdem keine Migration, weil das Schema 0000–0022 unverändert genutzt wird. Snapshots, Angebots- und Abbruchmodule bleiben unverändert. Nichts installiert, kein Push, keine Produktion.

Nachweisart: **[A]** ausgeführt (node:sqlite, echtes Schema 0000–0022 aus `reference/trade-accept-current`), **[L]** gelesen/abgeleitet, **[N]** nicht geprüft.

## Dateien

| Datei | Inhalt |
|---|---|
| `implementation/character-trade-accept-plan.ts` | reiner Planbauer `acceptTradePlan(state)`; exportiert `AcceptTradeState`, `AcceptEntry`, `AccountSnapshot`, `allowedSourceKeys`, `tradeCategories`, `tradeStatuses` |
| `audit/character-trade-accept.test.mjs` | 36 Tests; Angebote, Ablehnung und Rücknahme laufen über die echten Snapshot-Module `offerPlan`/`closeOfferPlan`, Konten über `adjustmentPlan` |

`CommerceStatement` wird nur als Typ importiert. Der Pfad zeigt auf den Snapshot und muss im echten Repo auf `./commerce-purchase-plan.ts` umgestellt werden.

## Schnittstelle `AcceptTradeState`

Alle Werte leitet der Dienst aus der DB ab. Vom Client stammen nur der gewählte eigene Zielcharakter und die Anfrage-UUID samt Hash.

| Feld | Herkunft |
|---|---|
| `campaignId`, `actorId` (= Empfänger), `now` | Sitzung und Serveruhr; `now` als kanonisches `toISOString()` |
| `trade.{id, expectedRevision, sellerId, sellerCharacterId, recipientId, rootItemId, priceMinor, createdAt, expiresAt}` | Zeile in `commerce_trades` |
| `seller.{characterRevision, carryRevision}` | aktuelle Revision des Verkäufercharakters und von `carry.<char>`; 0, wenn es keine Carry-Zeile gibt |
| `buyer.{characterId, characterRevision, carryRevision}` | gewählter eigener aktiver Charakter und dessen Carry |
| `entries[]: {id, title, body, revision, quantity, sourceQuantity, preview}` | `commerce_trade_items` plus `records.title`; `body` = gespeicherter `source_body` |
| `splitItemId` | nur bei einem Teilstapel: neue `item.`-Kennung |
| `buyerAccount`, `sellerAccount` | nur wenn `priceMinor>0`; Verkäufer entweder mit vorhandenem Konto oder als `{initialize:true,id}` |
| `clientRequestId`, `requestHash`, `buyerReceiptId`, `sellerReceiptId` | Anfrage des Käufers sowie zwei verschiedene Belegkennungen |

Ergebnis: `{statements, operationId, buyerReceipt, sellerReceipt, destinations, remainderBody}`. Ob angewendet wurde, liest der Aufrufer an `results[0].meta.changes===1` ab. Bei `0` wurde nichts geschrieben. Dann lädt der Aufrufer neu und sucht bei einer Wiederholung den Käuferbeleg über `(campaign_id, actor_id, client_request_id)`.

## Was der Kern durchsetzt

**Vorabprüfungen in JS** (das sind nur Strukturgrundlagen, die zod-Validierung bleibt im Dienst):
- Akteur ist der Empfänger, Verkäufer und Empfänger sind verschieden, Zielcharakter ist nicht der Verkäufercharakter, und es gibt zwei verschiedene Belegkennungen.
- Zeitpunkte sind kanonisch, es gilt `createdAt ≤ now < expiresAt`, und `expiresAt − createdAt ≤ 7 Tage`.
- Revisionen, Mengen (≤ 100000) und Preis (≤ 9e12) sind sichere Ganzzahlen. Das Paket hat 1–32 Einträge ohne Duplikate.
- **T3:** Jeder Quell-Body darf nur Schlüssel aus `allowedSourceKeys` enthalten. Alles andere wird mit der Liste der Felder abgelehnt, darunter `weightKg`, `_inventory*`, `gmBody` und unbekannte Altfelder.
- Der Gegenstand ist `ACTIVE`, gehört zum Verkäufercharakter, und Kategorie und Status sind bekannt.
- `unitWeightGrams` und `slotCost` sind gültige Ganzzahlen. Das Behälterprofil ist exakt, und ein Behälter hat Menge 1.
- Wurzel: gelagert (`STORED`/`Gelagert`), ohne Elternverweis und ohne Körperplatz.
- Teilstapel: genau ein Eintrag, kein Behälter, und `splitItemId` ist gesetzt und kollidiert nicht mit dem Paket.
- Taschenbaum: Jeder Nicht-Wurzel-Eintrag wird vollständig übertragen und erreicht die Wurzel ohne Zyklus über Behälter, die selbst im Paket liegen.
- Bildfreigabe: `preview.imageFileId` muss gleich `body.imageFileId` sein.
- Geschenk: Kontoangaben sind verboten.
- Verkauf: Das Guthaben muss reichen, beim Verkäufer darf kein Überlauf entstehen, und Käufer- und Verkäuferkonto müssen verschieden sein.

**Statement 0, der Status-CAS** `offered → accepted` mit frischer Operations-UUID, `version+1` und `accepted_character_id`. Die Bedingungen in derselben Transaktion:
- Angebotsstatus, Revision, Verkäufer, Empfänger, Verkäufercharakter, Wurzel, Preis, `created_at`/`expires_at` exakt sowie `expires_at > now`.
- Beide Mitgliedschaften sind aktiv; eine Zeile in `campaign_memberships` hat Vorrang vor dem Altstatus. Beide Charaktere sind aktiv und eigen und liegen in genau der übergebenen Revision vor. Beide Carries stehen exakt auf der übergebenen Revision.
- Die Anzahl der gespeicherten Paketzeilen ist gleich der Anzahl der Einträge. Jeder Eintrag stimmt byte-genau mit Revision, Mengen, `source_body` und `preview` überein.
- Jede Quellzeile hat genau diesen Body und genau diese Revision, denselben Titel, `gm_body=''` und den Verkäufer als Owner. Die Entity ist `ITEM`, gehört demselben Owner, ist nicht `GM_SECRET` und hat `gm_body=''`. Es gibt genau eine `character.owns`-Kante, und sie geht vom Verkäufercharakter aus.
- **T2:** Kein Record der Kampagne zeigt von außerhalb des Pakets auf einen Paketeintrag. Das gilt für aktive und archivierte Records und für jeden Owner.
- Kein anderes offenes, nicht abgelaufenes Angebot enthält einen der Paketeinträge.
- Teilstapel: Die neue Kennung ist weder als Record noch als Entity vergeben.
- Bild: Die Dateizeile gehört zur Kampagne und hat einen erlaubten Bildtyp. Die Datei gehört dem Verkäufer, oder es gibt eine Grant für genau diesen Gegenstand mit dem Verkäufer als Owner.
- Konten (nur beim Verkauf): Käufer und Verkäufer haben je ein eigenes EUR-Konto mit exakter Version und exaktem Saldo. Bei der Einrichtung des Verkäuferkontos darf für diesen Charakter noch keines existieren.

**Schreibvorgänge**, alle an „angenommen mit dieser Operation“ gebunden:
- **Carries:** Beide werden angelegt oder ignoriert, danach folgt der CAS mit `_inventoryMutation=op`.
- **Geld:** nur beim Verkauf. Das Verkäuferkonto wird gegebenenfalls mit 0 und Version 1 angelegt. Der Käufer wird belastet und der Verkäufer gutgeschrieben, jeweils mit Versions- und Saldo-CAS.
- **Ganze Gegenstände:** Die Kennung bleibt. Records und Entities wechseln den Owner und werden `private`. Der Body wird neu aufgebaut, die Revision steigt um 1. Die Besitzkante wird auf den Zielcharakter umgehängt und `private`. Alle bisherigen Grants des Gegenstands werden gelöscht.
- **Teilstapel:**
  - Die Quelle behält Body, Herkunft und Grants; nur die Menge sinkt.
  - Die Quell-Entity wird synchronisiert.
  - Ein neuer privater Käufer-Record wird angelegt, die Entity wird auf `ITEM` mit Owner, Inhalt und Version 1 gesetzt, und es entsteht eine neue private Besitzkante.
- **Neuaufbau des Ziel-Bodys** nur aus expliziten Feldern: `characterId`, `category`, `description`, `quantity`, `status`, `imageFileId` (nur bei Freigabe), `tags`, `weaponProfile`, `armorProfile`, `slotCost`, `unitWeightGrams`, `catalogItemId`, `container`, `parentContainerId` (nur innerhalb des Pakets), `location`, `lifecycleStatus`, `testData` und `acquisition:{kind:'trade',tradeId,sourceItemId}`. Die Kaufherkunft des Verkäufers wird nie kopiert.
- **Platzierung:** Die Wurzel kommt nach `STORED`/`Gelagert`, Kinder bekommen `BACKPACK`/`Mitgeführt` und behalten ihren Elternverweis.
- **Grant:** Nur bei Freigabe entsteht eine neue Grant (Gegenstand, Datei, Käufer, `tradeId`, `now`). R2 und `files` werden nicht verändert.
- **Zwei Belege `kind='trade'`:**
  - Käufer: `actor_id`, Anfrage-UUID und Hash aus dem Zustand.
  - Verkäufer: `actor_id`, `client_request_id='trade-sale:'+tradeId` und derselbe Hash.
  - Jeder Body enthält nur den eigenen Charakter, die Richtung, Gegenstände (Kennung, Quelle, Name, Menge), Preis und Währung sowie bei Preis > 0 nur die eigenen Salden.
- **Ereignis `commerce.trade.accepted`:** ID = Käuferbeleg-ID, `entity_id=NULL`. Die Payload enthält nur `tradeId`, beide Belegkennungen und je Quelle die übertragene Menge.

**Finaler Integritätsriegel:** Er berechnet den gesamten Endzustand neu, und bei jeder Abweichung schlägt `CHECK(integrity=1)` fehl und der ganze Batch wird zurückgerollt. Geprüft wird:
- Angebot: angenommen, Version, Zielcharakter, Operation.
- Beide Carries: Version und Operationsmarker.
- Jeder Zielgegenstand: Käufer als Owner, `private`, exakter Body, Version und Titel, Entity synchron, genau eine private Kante vom Zielcharakter.
- Taschen: kein fremdes oder hängendes Kind unter einem Zielbehälter.
- Grants: je Zielgegenstand genau die freigegebene Grant für den aktuellen Owner und keine Grant für einen Vorbesitzer.
- Teilstapel: exakter Rest, Version und Owner der Quelle sowie deren Kante.
- Konten (beim Verkauf): Salden und Versionen +1, damit bleibt die Summe gleich.
- Beide Belege: Operation und exakter Body. Ereignis: exakte Payload.

## Ausgeführte Tests [A]

- **Ergebnis:** `node --test audit/character-trade-accept.test.mjs` läuft mit 36/36 grün. Zusammen mit den drei früheren Audit-Dateien sind es 70/70.
- **Gesamter Gegenstand als Geschenk:**
  - Owner, Sichtbarkeit, Entity und Kante wechseln.
  - Die Herkunft wird `trade`, und die Kaufkennung des Verkäufers steht nicht im Käufer-Body.
  - Es entstehen keine Konten, beide Belege haben keine Salden, und die Carries stehen auf 3 bzw. 1.
- **Teilstapel gegen Euro:**
  - Die Quelle ändert nur die Menge, die neue Kennung hat Menge 8 und Handelsherkunft.
  - Die Geldsumme bleibt gleich, und beide Konten stehen auf Version 2. Das Verkäuferkonto wurde neu bei 0 eingerichtet.
  - Jeder Beleg nennt nur den eigenen Charakter und den eigenen Saldo. Das Ereignis enthält keine Salden, keine Beschreibung und keine Kaufkennung.
- **Verschachtelte Tasche** (Tasche → Etui → Dietrich, Tasche → Verband): Alle Kennungen, Elternverweise, Platzierungen, Mengen und Behälterprofile kommen richtig an.
- **Veraltet, fremd, gesperrt, inaktiv:** keine Mutation in diesen Fällen:
  - Angebotsrevision, Carry oder Charakter veraltet; fremder Zielcharakter.
  - Dritter mit umgebogenem Empfänger; falscher Verkäufer.
  - Käufer oder Verkäufer gesperrt; archivierter Zielcharakter.
  - Abgelehntes Angebot.
  - Abgelaufene oder nicht kanonische Zeit wird schon vorab abgelehnt.
- **Abweichende Schnappschüsse:** Vorschau, Titel, Revision, fehlender Eintrag, nachträglich in SQL veränderte Quelle, zusätzlich gespeicherte Paketzeile und ein Zweitangebot auf dieselbe Quelle führen jeweils zu keiner Mutation.
- **T3:** `weightKg`, ein privates Altfeld, `_inventoryMutation` und `gmBody` werden jeweils vorab abgelehnt.
- **T2:**
  - Ein archivierter Altinhalt, der nicht im Paket liegt, blockiert.
  - Ein nach dem Angebot eingepacktes fremdes Kind blockiert.
  - Ein Teilstapel mit Kind blockiert.
  - Ein fehlendes `splitItemId` und eine kollidierende Kennung werden abgelehnt.
- **Bilder:**
  - Eine fremde Datei ohne Grant oder eine PDF blockiert. Eine Vorschau mit einem anderen Bild wird vorab abgelehnt.
  - Ohne Freigabe hat der Zielgegenstand kein Bild, und eine alte Grant eines Dritten wird entfernt. Die Datei selbst bleibt erhalten.
  - Mit Freigabe bekommt nur der Käufer eine Grant mit `tradeId` und `now`, und die Grant eines Vorbesitzers wird entfernt.
  - Weitergabe B → C über eine Grant, ohne dass B Dateieigentümer ist, funktioniert.
  - Beim Teilstapel bleibt die Quellgrant, und der neue Gegenstand bekommt eine eigene Käufergrant.
- **Konten:** zu wenig Guthaben und Überlauf werden vorab abgelehnt. Ein fremdes Käufer- oder Verkäuferkonto, ein veralteter Saldo, eine „Einrichtung“ trotz vorhandenem Konto und Kontoangaben beim Geschenk führen zu keiner Mutation bzw. werden abgelehnt.
- **Wiederholung:** Ein frischer Plan mit denselben oder neuen Belegkennungen und dieselbe Anfrage-UUID führen nicht zu einer zweiten Übertragung, und der Originalbeleg ist auffindbar.
- **Konkurrenz:** Bei Annahme gegen Rücknahme gewinnt in beiden Reihenfolgen genau einer. Von zwei Annahmen auf derselben Revision gewinnt genau eine, mit genau einer Zahlung und zwei Belegen.
- **RAISE(IGNORE) und stille Abweichung in 20 Varianten:** Nach jeder Variante ist der vollständige Snapshot aller beteiligten Tabellen unverändert, und ein ungestörter frischer Plan gelingt danach. Abgedeckt sind:
  - Käuferbelastung, Verkäufergutschrift, Einrichtung des Verkäuferkontos.
  - Beide Carries.
  - Record, Entity und Besitzkante des Gegenstands.
  - Löschen der Altgrant, Anlegen der Käufergrant.
  - Beide Belege, Ereignis.
  - Ein Kind, das nachträglich ausgehängt wird.
  - Beim Teilstapel: Quellrest, Quell-Entity, neuer Record, neue Entity, neue Kante, Käuferbelastung.
  - Fehlerart: Alle Varianten scheitern am finalen CHECK, mit einer Ausnahme. Ein ignorierter neuer Record beim Teilstapel lässt schon die Besitzkante am Fremdschlüssel scheitern; auch dann wird vollständig zurückgerollt.
- **Mutationsprüfung** (manuell, nur im eigenen Kern, danach zurückgesetzt): Jede der 16 Bedingungen des Status-CAS lässt mindestens einen Test fehlschlagen, wenn sie neutralisiert wird:
  - Mitgliedschaften, Charaktere, Carries.
  - Paketanzahl, Paketschnappschüsse, Quellzeilen.
  - T2, andere Angebote, Bildberechtigung.
  - Käufer- und Verkäuferkonto, Kontoeinrichtung, freie Teilkennung.
  - Ebenso erkannt werden: „Integrität immer 1“ (19 Fehlschläge), eine kopierte Kaufherkunft, eine fehlende Liste erlaubter Felder und eine fehlende Löschung der Altgrants.

## Grenzen und offene Punkte

1. **7-Tage-Horizont [L]:** Der Kern verlangt `expiresAt − createdAt ≤ 7 Tage`. `offerPlan` erzwingt das nicht. Ein länger laufendes Angebot ist also nicht annehmbar (schlägt geschlossen fehl). Das Angebot sollte deshalb auf 7 Tage begrenzt werden.
2. **Ereignis im Export [L]:** Die ID des Ereignisses ist die des Käuferbelegs. Nach der bestehenden Exportregel für `commerce.%`-Ereignisse taucht es daher im Export des Käufers auf, aber **nicht** in dem des Verkäufers. Der Verkäufer hat dort nur seinen eigenen Beleg. Wer es dort braucht, muss die Exportregel anpassen.
3. **Doppelte Anfrage-UUID aus einem anderen Vorgang [L]:** Dann scheitert der Käuferbeleg an `UNIQUE(campaign_id, actor_id, client_request_id)`, und der Batch rollt mit einem Fehler zurück. Der Dienst sollte das vorher prüfen.
4. **Wiederverwendetes Planobjekt [A]:** Es scheitert geschlossen mit Fehler und Rollback, nicht mit `changes=0`. Planobjekte nie wiederverwenden.
5. **Gleichzeitigkeit [A/L]:** Die Emulation hat nur eine Verbindung. Belegt ist der verlorene CAS bei gleicher Revision, aber kein Wettlauf über mehrere Verbindungen in echtem D1.
6. **Kopierte Freitexte [L]:** `description`, `tags` und `weaponProfile` (einschließlich `note`) werden als erlaubte Felder übernommen. Der Dienst muss sicherstellen, dass die Vorschau dem Verkäufer genau diese Inhalte zeigt, bevor er anbietet. Eine Liste erlaubter Felder innerhalb von `weaponProfile`/`armorProfile` setzt der Kern nicht durch; das übernimmt zod im Dienst.
7. **Nicht erneut geprüft:** Gewicht und Kapazität der Taschen sowie Kategorie/Platz im Sinne von `validateCategory` werden hier nicht noch einmal validiert. Die Ladung des Käufer-Carrys entfällt, weil die Wurzel ins Lager kommt.
8. **Geschlossen abgelehnte Altdaten [L]:** Entities mit nicht leerem `gm_body`, Items mit mehreren Besitzkanten und Bodys mit Feldern außerhalb der Liste lassen sich nicht übertragen. Das ist so gewollt; diese Altlast muss zuerst geprüft werden.
9. **Nicht geprüft [N]:**
   - Dienst und Ableitung des Zustands aus der DB, HTTP, UI, echtes D1/Miniflare.
   - Die Medienroute (aktueller Owner = Owner der Grant).
   - Die Löschsperre von `/api/files` für referenzierte Bilder; die bestätigte Stelle aus deinem Repo habe ich nicht gesehen.
   - Persönliche Exporte nach der Annahme.
   - Zusammenspiel mit deiner T1-Reservierung im normalen Schreibpfad.
   - Browser auf Desktop und Handy.

Das ist ein geprüfter Transaktionskern, keine abgenommene Handelsfunktion.
