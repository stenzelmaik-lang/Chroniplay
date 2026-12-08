# Verbrauchs-Transaktionskern, 2026-11-19

Umfang laut CONSUMPTION-IMPLEMENTATION-BRIEF.md, nicht mehr. Kein Handel, kein Verkauf, keine Route, kein UI, keine Würfel- oder Blutfolgen. Fremde Snapshots unverändert, nichts installiert, kein Push, keine Produktion.

Nachweisart: **[A]** ausgeführt (node:sqlite, echtes Schema), **[L]** gelesen/abgeleitet, **[N]** nicht geprüft.

## Dateien

| Datei | Inhalt |
|---|---|
| `implementation/0021_inventory_operations.sql` | additive Tabelle `inventory_operations`, zwei Indizes, Unveränderlichkeits-/Löschsperr-Trigger |
| `implementation/inventory-consumption-plan.ts` | reiner Planbauer `consumptionPlan(state)` → `{statements, receipt, operationId, nextBody, nextRevision}`; `consumedBody()` als reine Hilfsfunktion |
| `audit/inventory-consumption.test.mjs` | 16 Tests auf Migrationen 0000–0020 des Snapshots + 0021 |

`CommerceStatement` wird nur als Typ importiert (`import type`, zur Laufzeit gelöscht). Der Pfad zeigt hier auf `reference/commerce-audit-fixes/server/commerce-purchase-plan.ts`. Im echten Repo muss er auf `./commerce-purchase-plan.ts` umgestellt werden. **[L]**

## Vertrag

- **Eingaben:** Der Aufrufer übergibt nur serverseitig abgeleiteten Zustand: Kampagne, Akteur, eigenen aktiven Charakter mit Revision, Carry-Revision, exakten Gegenstand (id, title, body, version), Ausgangsmenge, Menge n, Grund, Anfrage-UUID und -Hash, Belegkennung sowie Zeitpunkt.
- **Neue Operationskennung:** Jeder Planaufruf erzeugt eine eigene neue Operations-UUID.
- **Ergebnis:** Statement 0 ist der Belegriegel. `results[0].meta.changes===1` heißt angewendet. Bei `0` gibt es zwei Fälle:
  - Die Anfragekennung existiert bereits. Dann liest der Aufrufer den Originalbeleg über `(campaign_id, actor_id, client_request_id)` und vergleicht `request_hash`.
  - Eine CAS- oder Vorbedingung ist fehlgeschlagen. Dann lädt der Aufrufer neu.
- **Ablehnungen vor SQL:**
  - n ist keine Ganzzahl oder liegt nicht in 1 … Ausgangsmenge (höchstens 100000).
  - Die Body-Menge weicht ab, der Gegenstand ist nicht `ACTIVE`, der Body gehört zu einem anderen Charakter oder der Gegenstand ist ein Behälter (`container` gesetzt).
  - Die ID beginnt nicht mit `item.`.
  - Grund oder Identitätsfelder sind leer.
- **Vorbedingungen im Belegriegel**, alle in derselben Transaktion:
  - Aktive Mitgliedschaft nach derselben Regel wie im Handelsplan. Eine Rolle in `campaign_memberships` hat Vorrang, gilt also auch bei `blocked`.
  - Der eigene aktive Charakter liegt in genau der übergebenen Revision vor.
  - Das Carry liegt in genau der übergebenen Revision vor (oder hat Revision 0 und es gibt noch keine Zeile).
  - Der Gegenstand stimmt exakt nach Revision, Body und Titel, Owner und Entity-Owner sind der Akteur, und der Typ ist `ITEM`.
  - Es gibt genau eine `character.owns`-Kante, sie geht vom eigenen Charakter aus und hat dieselbe Sichtbarkeit wie der Record.
  - Kein Record (auch kein archivierter) hat diesen Gegenstand als `parentContainerId`.
  - Weder der Gegenstand noch ein Behälter in seiner Elternkette (rekursiv, Tiefe ≤ 16) steht in einem offenen, nicht abgelaufenen Angebot.
- **Schreibvorgänge**, jeweils an die frische Operations-ID gebunden:
  - Carry anlegen oder ignorieren, Carry-CAS.
  - Gegenstands-CAS auf Revision und exakten Body.
  - Entity-Inhalt und -Version synchronisieren.
  - Ereignis `inventory.consumed` schreiben.
  - Finaler Integritätsriegel über Carry, Record = Entity, genau eine Besitzkante gleicher Sichtbarkeit und das Ereignis. Bei einer Abweichung schlägt `CHECK(integrity=1)` fehl und der gesamte Batch wird zurückgerollt.
- **Teilverbrauch:** Nur `quantity` ändert sich.
- **Vollverbrauch:**
  - `quantity` bleibt die ursprüngliche positive Menge.
  - `lifecycleStatus` wird `ARCHIVED`, `location` wird `STORED`, `status` wird `Gelagert`.
  - `parentContainerId` und `bodySlot` werden entfernt.
  - Herkunft (`acquisition`), physische Felder, unbekannte Altfelder, Sichtbarkeit, Titel und `gm_body` bleiben unverändert. Es wird nichts gelöscht.
- **Beleg** (privat, `inventory_operations.body`):
  - Akteur, Charakter, Gegenstand, `catalogItemId`.
  - Menge, `quantityBefore`, `quantityAfter` (fachlich, bei Vollverbrauch also 0) und `persistedQuantity`.
  - Lebenszyklus vorher und nachher, Revisionen, `unpackedFromContainerId`, Grund und Zeitpunkt.
  - Kein Geldfeld.
- **Ereignis-Payload:** enthält nur Belegkennung, Charakter, Menge, Restmenge, Lebenszyklus und Revision, aber keinen Freitextgrund.

## Ausgeführte Tests [A]

- **Ergebnis:** `node --test audit/inventory-consumption.test.mjs` läuft mit 16/16 grün. Zusammen mit `commerce-repro` und `commerce-recheck` sind es 34/34.
- **Migration:** 0021 ist additiv. Alle bisherigen `sqlite_master`-Objekte sind byte-identisch, und es kommen genau fünf Objekte hinzu.
- **Teilverbrauch (5 → 3):**
  - Der Body ist bis auf `quantity` identisch, einschließlich Kaufherkunft, Altfeld und Elternverweis.
  - Die Entity ist synchron, das Carry hat Revision 2, und es bleibt eine Besitzkante.
  - Das Eurokonto ist unverändert, und der Beleg enthält keine Geldschlüssel.
- **Vollverbrauch:**
  - Der Gegenstand ist archiviert mit Menge 5, entpackt, ohne Körperplatz und gelagert.
  - Entity und Kante bestehen weiter, alle übrigen Felder sind gleich.
  - Ein erneuter Verbrauch wird abgelehnt.
- **Duplikat:** Ein neuer Plan mit derselben Anfragekennung erzeugt eine neue Operations-ID und bewirkt keine Mutation. Der Originalbeleg ist über die Anfragekennung auffindbar.
- **Veralteter oder abweichender Zustand:** Charakterrevision, Carry-Revision, Gegenstandsrevision, manipulierter Body gleicher Revision und abweichender Titel führen jeweils zu keiner Mutation. Verglichen wird der vollständige Snapshot aller relevanten Tabellen.
- **Vorabprüfung:** Die Mengen 0, −1, 1.5, n > Bestand, NaN und `'2'` werden abgelehnt, ebenso falsche Ausgangsmenge, fremder Charakter, Nicht-`item.`-ID, leerer Grund, leere Anfragekennung und Behälter.
- **SQL-Riegel bei Kindverweis:** Ein alter Beutel ohne `container`-Feld, auf den ein Inhalt zeigt, wird abgelehnt.
- **Fremde und gesperrte Akteure:** keine Mutation in diesen Fällen:
  - Spieler B handelt für Charakter A.
  - Ein Gegenstand von B wird mit umgebogenem Body eingereicht.
  - Kampagnenfremde Kampagnen-ID.
  - Mitgliedschaft `blocked`.
  - Archivierter Charakter.
- **Reservierung:**
  - Ist nur der Elternbehälter in einem offenen Angebot, wird der Verbrauch des Inhalts abgelehnt.
  - Ist der Gegenstand selbst angeboten, wird er abgelehnt.
  - Nach Ablauf des Angebots ist der Verbrauch erlaubt.
  - Die Angebote werden mit dem echten `offerPlan` des Snapshots angelegt.
- **Gleiche Revision:** Zwei Pläne auf derselben Gegenstandsrevision ergeben genau einen Gewinner, einen Beleg und ein Ereignis.
- **Rollback:** In fünf Varianten wird der Batch nach der ersten Mutation über den echten CHECK vollständig zurückgerollt, ohne Teilzustand:
  - `RAISE(IGNORE)` auf das Entity-Update.
  - `RAISE(IGNORE)` auf das Gegenstands-Update.
  - `RAISE(IGNORE)` auf das Audit-Ereignis.
  - `RAISE(IGNORE)` auf das Carry-Update.
  - Ein Trigger, der die Besitzkante entfernt.
- **Unveränderlichkeit und Export:** Belege lassen sich weder ändern noch löschen. Der fremde SL-Export des Snapshots enthält weder den privaten Gegenstand noch die Belegkennung oder den Grund.
- **Mutationsprüfung** (manuell, im eigenen Kern, danach zurückgesetzt): Jede der folgenden Prüfungen lässt mindestens einen Test fehlschlagen, wenn sie entfernt oder neutralisiert wird:
  - Reservierungssperre.
  - Elternkette.
  - Kindprüfung.
  - Mitgliedschaft.
  - Charakterprüfung.
  - Exakter Gegenstand.
  - Integritätsriegel.

## Grenzen und offene Punkte

1. **Wörtliche Wiederholung desselben Planobjekts [A]:** Das ist vertragswidrig. Der Wächter ist dann wahr, weil die Operations-ID schon festgeschrieben ist, und die Ereignis-ID kollidiert. Der Batch wirft einen Fehler und rollt zurück. Das Ergebnis ist sicher, aber ein Fehler statt `changes=0`. Die Route darf Planobjekte nie wiederverwenden.
2. **Gleichzeitigkeit [A/L]:** Die Emulation hat nur eine Verbindung, D1 serialisiert Batches ebenfalls. Belegt ist der verlorene CAS bei gleicher Ausgangsrevision, aber kein echter Wettlauf über mehrere Verbindungen.
3. **Hartes Löschen [L/A]:** Die FKs auf `entities(campaign_id,id)` und der Löschsperr-Trigger bewirken, dass ein Gegenstand mit Verbrauchsbeleg nicht mehr hart gelöscht werden kann. Ein Record-Delete kaskadiert auf `entities` und verletzt dann den FK. Das ist im Sinne von „nie still löschen“ gewollt und entspricht `commerce_trade_items`. Bestehende Lösch-, Konto- und Recovery-Pfade müssen das jedoch sauber als 409 melden. **[N]** für diese Pfade.
4. **Export [A]:** `campaign-export.ts` listet seine Tabellen explizit auf. `inventory_operations` fehlt deshalb im Benutzerexport, auch im eigenen. Das ist datenschutzsicher, aber unvollständig. Vorschlag: aufnehmen mit `actor_id=?`.
5. **Altdaten werden geschlossen abgelehnt [L]:** Bei einer Besitzkante mit anderer Sichtbarkeit als der Record, bei mehreren Besitzkanten und bei einem unparsbaren Body ist kein Verbrauch möglich. Ob echte Altbestände betroffen sind, ist **[N]**.
6. **Entity-Version [L]:** Wie in `writeInventoryItem` wird `entities.version` auf die neue Record-Revision gesetzt, nicht relativ erhöht.
7. **Trigger-Ereignisse [A/L]:** `records_audit_update` erzeugt wie bisher zusätzlich `legacy.updated` für Gegenstand und Carry. Der Export verbirgt diese bei privaten Gegenständen.
8. **Ohne Wirkung auf andere Werte:** `weaponProfile.currentAmmo`, Geld, Bestand und Eigentum bleiben unberührt. Der Kern kennt keine Regel- oder Blutfolgen.
9. **Nicht geprüft [N]:**
   - Katalog-Gate „bekannt verbrauchbar“ (deine Route).
   - HTTP, UI, echtes D1/Miniflare.
   - Drizzle-Journal-Eintrag für 0021.
   - Kompatibilität mit `parseItem` und zod. Gelesen: `STORED`/`Gelagert` ohne `bodySlot` erfüllt `validateCategory`.
   - Zusammenspiel mit deinen parallelen Änderungen an Herkunftsschutz, Kaufwiederherstellung und Reservierung.
