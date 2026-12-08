# COMMERCE-RECHECK – Nachprüfung von `reference/commerce-audit-fixes/`

Stand 2026-11-18. Grundlage: Brief `COMMERCE-AUDIT-FIXES-BRIEF.md` und der neue Snapshot mit 40 Dateien, darunter erstmals alle Migrationen 0000–0020. Der alte Snapshot `reference/commerce-review/` und Audit `83662a6` sind unverändert; `audit/commerce-repro.test.mjs` läuft weiter grün gegen den alten Stand.

Ich habe keine fremde Datei geändert, nichts installiert, nicht auf Produktion zugegriffen und nichts gepusht. **Kein Freigabeurteil.** Eure HTTP- und Browserprüfungen laufen laut Brief noch. Eure 626 Einzeltests habe ich nicht ausgeführt, weil Miniflare und `drizzle/meta/_journal.json` fehlen.

## Nachweisarten

- **[A] ausgeführt:** `node --test audit/commerce-recheck.test.mjs` mit Node v24.22.1 und `node:sqlite` (SQLite 3.53.4). Ergebnis: **8/8 grün**.
  - Neu gegenüber dem ersten Audit: Das **echte Schema** läuft. Alle 21 Migrationen werden angewendet, inklusive des echten Triggers `records → entities` und der Audit-Trigger. Es gibt kein Ersatzschema mehr.
  - Importiert werden die echten Module `commerce-purchase-plan.ts`, `commerce-management-plan.ts`, `character-trade-plan.ts` und `campaign-export.ts`.
  - Ein D1-Batch wird als `BEGIN IMMEDIATE … COMMIT/ROLLBACK` nachgebildet.
- **[L] gelesen:** Diese Teile sind wegen `@/`-Alias und zod nicht importierbar: `server/commerce.ts`, `server/inventory.ts`, `server/inventory-write.ts`, `commerce-panel.tsx` und `domain/commerce-intent.ts`.
- **[N] nicht geprüft:** Außerhalb des Snapshots liegen die Route-/Zugriffsschicht (`access`), `api-client` (`ApiError.status` bei Netzfehlern), die allgemeine `/api/records`-Schreib-API, `/api/files`, der persönliche Export (`app/api/export/route.ts` fehlt im neuen Snapshot) und `catalogTradable`.

## Stand der ursprünglichen Befunde

| Befund (Audit 83662a6) | Stand | Nachweis |
|---|---|---|
| M1 Kontostand im Ereignis `world_events` | **behoben**. Der Beleg behält den Kontostand für den Eigentümer. | [A] R-01 |
| M2 Belege nach Besitzerwechsel | **behoben**. Belege werden nur mit einem eigenen zugeordneten Konto geladen (`commerce.ts:25`). | [L] |
| M3 Doppelkauf nach unklarer Antwort | **weitgehend behoben**. Rest siehe B3. | [L] |
| M4 Co-SL-Belege fehlen im Export | **behoben für Händler und Angebote**. Gutschriften der Co-SL bleiben bewusst verborgen. | [A] R-02 |
| H1 Herkunft und Katalogkopien | **teilweise**. Kaufware trägt jetzt `acquisition.purchase` mit Belegkennung, der Editor sperrt Menge, Katalogkennung und Kategorie. Rest siehe B1 und B2. | [A] R-01, [L] |
| H2 Kontostand für die SL | **Nutzerentscheidung umgesetzt**. Private Inventare, Carry, Besitzkanten, Trigger-Ereignisse und Kaufbelege fehlen im fremden SL-Export. Der Restschluss bei einem einzigen Käufer ist dokumentiert. | [A] R-02, R-03 (akzeptiert) |
| N8 Aktives Angebot ohne Preis | **behoben** durch die Trigger in Migration 0020 | [L] |

## Verbleibende Befunde in den Auditkorrekturen

### Mittel

**B1: Die Herkunftsangabe ist eine nicht verifizierte Selbstauskunft. [L], teilweise [N]**
- `parseItem` akzeptiert jede Zeichenkette als `acquisition:{kind:'purchase',receiptId}` (`server/inventory.ts:68`). Ob der Beleg existiert, zu diesem Gegenstand, Charakter und dieser Kampagne gehört, wird nicht geprüft.
- **Gegenbeispiele:**
  1. Erlaubt die allgemeine Datensatz-API Schreiben mit `kind:'inventar'` und freiem `body` (**[N]**, nicht im Snapshot), lässt sich eine Kaufherkunft fälschen.
  2. Der künftige Handel kopiert den Quellkörper samt `receiptId` des Verkäufers. Das ist **[A] R-05**: `source_body` enthält `acquisition.receiptId`.
- **Vorschlag:** Wer der Herkunft vertraut (Rückkauf, SL-Ansicht), prüft sie immer per Join: `commerce_receipts.id = receiptId AND json_extract(body,'$.itemId') = item.id AND campaign_id`. Für den Handel braucht es eine Herkunftskette, etwa `{kind:'trade', tradeId, previous}`, statt einer kopierten Kaufkennung.

**B2: Die Sperre für Kaufware ist lückenhaft, und ein Weg zum Verbrauch fehlt. [L]**
- **Lücke:** `inventory-write.ts:14-16` vergleicht nur `quantity`, `catalogItemId` und `category`. Frei änderbar bleiben bei Kaufware:
  - Name und Beschreibung;
  - `unitWeightGrams` und `slotCost`;
  - `container.maxContentWeightGrams`;
  - `weaponProfile`, `armorProfile` und Tags.
- **Gegenbeispiel:** Ein Spieler kauft eine billige Tüte und setzt danach ihre Kapazität auf 100 000 kg und ihr Gewicht auf 0 g. Oder er benennt einen gekauften Gegenstand der Kategorie „Waffe“ um und gibt ihm ein anderes Waffenprofil. Der Gegenstand trägt weiter die Kaufherkunft.
- **Verbrauch:** Die Fehlermeldung verweist auf „Verbrauch, Verkauf oder Handel“. Im Snapshot gibt es aber keinen Verbrauchspfad. Gekaufte Munition oder Verbrauchsgüter lassen sich also nur ganz archivieren, nicht teilweise aufbrauchen.
- **Vorschlag:**
  - Bei Kaufware die katalogbestimmten physischen Felder (Gewicht, Slots, Kapazität, Profile) sperren, oder sie bei Änderung auf `authored` herabstufen.
  - Eine serverseitige Verbrauchsaktion mit Beleg oder Ereignis einführen.

**B3: Die Kaufwiederherstellung gilt nur für einen Browser-Tab. [L]**
- Der offene Kauf liegt in `sessionStorage` (`commerce-panel.tsx:12-13`).
- **Zweiter Tab:** Ein zweiter Tab oder ein neu geöffnetes Fenster sieht ihn nicht und erlaubt einen neuen Kauf mit neuer Anfrage-ID.
- **Geschlossener Tab:** Schließt der Spieler den Tab, ist die Wiederherstellung verloren.
- **Kein Verwerfen:** Ein offener Kauf, der dauerhaft 5xx oder 429 bekommt, sperrt Charakterwahl, Händler und Kaufknöpfe (`disabled={…||!!pending}`). Es gibt keinen Knopf „Verwerfen“.
- **Uneinheitliche Lesesitzung:** `purchase()` liest nach dem Batch ohne `withSession('first-primary')` (`commerce.ts:51`), die Wiederherstellung dagegen mit (`:57`).
  - **Gegenbeispiel:** Der Kauf ist committet, aber der Lesezugriff landet auf einem nachlaufenden Replikat. Das ergibt 409. Schlägt danach auch die Wiederherstellungsabfrage im Netz fehl, wird der offene Kauf als 4xx verworfen (`:50`), obwohl gebucht wurde. Das ist ein schmaler Fall und nur relevant, wenn D1-Read-Replication aktiv ist **[N]**.
- **Vorschlag:**
  - Den offenen Kauf in `localStorage` ablegen, mit dem Scope `campaign:actor`, oder die letzten eigenen Kaufbelege serverseitig im Händlermodus zeigen.
  - Einen Knopf „Verwerfen“ anbieten, der den Kaufstatus vorher abfragt.
  - Auch Zeile 51 über `first-primary` lesen.

### Niedrig

**B4: Ein geteilter Gegenstand in einer privaten Tasche verrät die verborgene Tasche. [A] R-04** Der SL-Export enthält dann `parentContainerId` mit der Kennung der privaten Tasche. Es ist nur die Kennung, kein Inhalt. Der Export könnte das Feld bei verborgenen Eltern auf `null` projizieren.

**B5: Der Restschluss auf den Kontostand bleibt für die SL möglich. [A] R-03, akzeptiert** Bei einem einzigen Käufer gilt: Gutschriften minus (eigene Bestandseingabe minus aktueller Bestand) mal Preis ergibt genau den Kontostand. Das ist im Exporttext ehrlich dokumentiert und nach der Nutzerentscheidung kein Fehler. Ich führe es nur der Vollständigkeit halber auf.

**B6: Altbestände werden beim ersten Bearbeiten zu `authored`. [L]** Grund ist `previous.acquisition ?? {kind:'authored'}` in `itemBody` (`server/inventory.ts:96`). Der Unterschied zwischen „Altbestand“ und „bewusst angelegt“ geht damit beim ersten Speichern verloren. Auch ein Eintrag, den die SL für einen Spieler anlegt, heißt `authored`, ohne Urheber. Für eine Rückkaufprüfung ist das unschädlich, solange B1 umgesetzt ist.

**B7: Exportumfang außerhalb der Nutzerentscheidung. [L]**
- **Andere private Dateien:** Private Dateien anderer Spieler, die *nicht* an verborgenem Inventar hängen, etwa Porträts oder Handouts, bleiben mit Name und R2-Schlüssel im SL-Export (`campaign-export.ts:23-24`). Das war schon vorher so und ist kein Inventarthema, sollte aber bewusst entschieden werden.
- **Alte Inventarlisten:** Ob Charakterkörper alte Inventarlisten enthalten, ist **[N]**.

## Charakterhandel: Entwurf, Paket-, Angebots- und Abbruchpläne

Geprüft: `docs/inventory-economy/CHARACTER-TRADE.md`, `domain/character-trade.ts`, `server/character-trade-plan.ts`, Migration 0020 und euer Test. Annahme, Geld- und Eigentumswechsel sind nicht implementiert. Die folgenden Punkte sind Designlücken, die vor der Annahme-Implementierung geschlossen werden sollten.

**Was hält [A]:**
- Ein Angebot ist atomar: Carry-CAS, Integritätsprüfung, Reservierung je Quelleneintrag; das zeigt auch euer Test.
- Rücknahme ist nur durch den Verkäufer möglich, Ablehnung nur durch den Empfänger (R-08).
- Abgelaufene Angebote sperren nicht mehr.
- Fremde SL-Exporte enthalten keine Angebote anderer Spieler.
- `source_body` ist für den Empfänger im Export `NULL`.

**T1, Mittel: Die Reservierung wird bei normalen Schreibzugriffen nicht durchgesetzt. [A] R-06 und [L]**
- `tradeInventoryLocks` (`domain/character-trade.ts`) ist **nirgends eingebunden**; `inventory-write.ts` prüft `commerce_trade_items` nicht. Auch einen DB-Trigger gibt es nicht.
- Nach einem Angebot bleiben möglich: das Archivieren eines reservierten Inhalts und das Einpacken eines neuen Gegenstands in die reservierte Tasche. Das Angebot bleibt `offered`.
- Der Entwurf verlangt genau diese Sperre („darf nicht nur in der UI bestehen“).
- Die Annahme scheitert dann zwar am Revisions-CAS, aber der neue Inhalt einer reservierten Tasche fällt **nicht** auf, weil er keine reservierte Revision hat (siehe T2).

**T2, Mittel: Die Annahme muss die Vollständigkeit des Baums prüfen. [A] R-06**
- `offerPlan` prüft nur, dass jeder *gelistete* Eintrag existiert. Ob es weitere aktive *oder archivierte* Kinder der Wurzel gibt, prüft er nicht.
- Er verlässt sich darauf, dass der Server das Paket am selben Carry-Stand berechnet hat. Das ist beim Anbieten korrekt, bei der Annahme aber nicht mehr, weil normale Schreibzugriffe den Carry-Stand weiterzählen.
- **Bei der Annahme ohne erneute Baumprüfung:** Der nachträglich eingepackte Gegenstand bleibt beim Verkäufer, hängt aber per `parentContainerId` an einer Tasche, die nun dem Käufer gehört. Das ist Besitz über Kreuz.
- **Pflicht im finalen Integritäts-CHECK:** `NOT EXISTS(item mit parentContainerId ∈ Paket AND item ∉ Paket)`, einschließlich archivierter Einträge, denn `prepareTradePackage` blockt diese bereits domänenseitig.

**T3, Mittel: Unbekannte Altfelder und private Felder werden ungeprüft übernommen. [A] R-05**
- `offerPlan` speichert `source_body` wörtlich, in R-05 etwa `sellerNote`, `weightKg` und die fremde `acquisition`.
- `prepareTradePackage` arbeitet auf dem geparsten `InventoryItem` und *sieht* unbekannte Felder deshalb gar nicht.
- Der Entwurf verspricht dagegen: „keine unbekannten Legacy-Erweiterungen … Nicht sicher übertragbare Altlast wird zuerst zur Prüfung gestellt“. Ohne Allowlist würde die Annahme diese Felder beim Neuschreiben des Körpers zum Empfänger tragen.
- **Vorschlag:**
  - Beim Anbieten die Körperschlüssel gegen eine Allowlist prüfen und bei einem Treffer „zur Prüfung“ statt anbieten.
  - Bei der Annahme den Zielkörper neu aus erlaubten Feldern bauen, mit neuem `characterId`, neuer Herkunft und ohne `imageFileId`, wenn kein Bild mitgegeben wird.

**T4, Mittel: Für Teilmengen fehlt eine Herkunftsregel.**
- Ein abgeteilter Stapel bekommt eine neue Kennung „mit Bezug zur Quelle“. Wie `acquisition` aussieht, ist offen.
  - Kopiert man `purchase` mit der alten `receiptId`, verweisen zwei Gegenstände auf einen Kaufbeleg mit nur einer `itemId` (siehe B1).
  - Lässt man sie weg, wird gekaufte Ware nach dem Handel zu `authored`.
- Dazu kommt: Die Kaufsperre aus B2 verbietet Mengenänderungen im Editor. Die Annahme muss also ein eigener Serverpfad sein, der die Quellmenge reduziert, und darf nicht über `writeInventoryItem` laufen.

**T5, Mittel: Die Belegform für zwei Parteien ist ungeklärt.**
- `commerceView` lädt Belege über ein einzelnes `$.characterId` (`commerce.ts:25`), ebenso der neue Index `idx_commerce_receipts_character`.
- Ein gemeinsamer Handelsbeleg erscheint so nur bei einer Partei. Enthält er beide Kontostände, sieht jede Partei den der anderen.
- **Vorschlag:** zwei Belege je Abschluss, einer pro Partei, jeweils nur mit dem eigenen Kontostand und mit derselben `tradeId`. Dazu ein Akteurs- oder Charakterfilter wie in M2.

**T6, Mittel: Medienfreigaben folgen nicht automatisch dem aktuellen Eigentümer.**
- Der Primärschlüssel von `inventory_media_grants` enthält `owner_id`.
- Nach einer Weitergabe von B an C bleibt die Zeile für B bestehen, solange sie nicht gelöscht wird. Die Zugriffsprüfung muss deshalb immer `grant.owner_id = aktueller records.owner_id` verlangen, und die Annahme muss alte Freigaben entfernen.
- Die Behauptung, die „vorhandene Verwendungsprüfung schützt referenzierte Bilddateien vor Löschung“, ist im Schema nur für `entity_revision_media` belegt (Trigger `files_no_delete_when_revision_referenced`). Für Inventarbilder ist sie **[N]**.
- Außerdem bleibt die Datei Eigentum des Verkäufers. Löscht oder ersetzt er sie, verliert der Käufer das Bild.

**T7, Niedrig: Handelsereignisse fehlen in jedem Export. [A] R-07**
- Das gilt auch für den eigenen Export des Verkäufers. Der Filter verlangt für `commerce.*` einen `commerce_receipts`-Eintrag, und Angebote haben keinen.
- Die Prüfspur zu Angebot, Rücknahme und Ablehnung ist damit nicht exportierbar.
- `commerce.trade.%` sollte über `commerce_trades` gefiltert werden (Verkäufer oder Empfänger).

**T8, Niedrig: Abgelaufen heißt formal weiter offen. [A] R-08**
- Nach Ablauf darf dieselbe Quelle neu angeboten werden, obwohl das alte Angebot `offered` bleibt. Es gibt dann zwei formal offene Angebote.
- Die Annahme muss `expires_at > now` prüfen; das ist im Entwurf genannt.
- Ablauf und Zeit werden als Text verglichen (`expires_at > ?`). Das ist korrekt, solange beide Werte von `toISOString()` stammen. Ein Mischformat ohne Millisekunden verschiebt die Grenze um bis zu eine Sekunde **[L]**.
- Eine Höchstdauer für `expiresAt` fehlt.

**T9, für die Annahme: Pflichtinhalt des finalen Integritäts-CHECK.** Damit auch still ignorierte Schreibzugriffe zurückrollen, muss er prüfen:
- Summe beider Kontostände unverändert, beide ≥ 0, beide Versionen +1;
- für jeden Eintrag `records.owner_id` = `entities.owner_id` = Empfänger, `body.characterId` = Zielcharakter, genau eine `character.owns`-Kante vom Zielcharakter;
- Wurzel `STORED`, Eltern-Kind-Beziehungen innerhalb des Pakets unverändert, kein fremdes Kind (T2);
- bei einer Teilmenge: Quellmenge minus Menge, neuer Eintrag mit genau dieser Menge;
- beide Carry-Stände mit derselben Operationskennung;
- Angebot `accepted` mit `accepted_character_id`;
- Medienfreigaben nur für den Empfänger, alte Freigaben entfernt (T6);
- zwei Parteibelege (T5) und das Ereignis.

Ein konkurrierendes Zurückziehen oder Ablehnen muss über `version` und `status='offered'` genau einen Gewinner haben. Das ist für Rücknahme gegen Ablehnung bereits gelöst.

## Empfohlene Reihenfolge

1. B1 und B2: Herkunft per Join verifizieren, physische Felder bei Kaufware sperren, Verbrauchspfad einführen.
2. T1 und T2 vor der Annahme: Reservierung serverseitig im Schreibpfad oder per Trigger durchsetzen und die Baumvollständigkeit im CHECK prüfen.
3. T3 bis T6: Allowlist und Neubau des Körpers, Herkunftskette, Parteibelege, Medienfreigaben an den aktuellen Eigentümer binden.
4. B3, dann B4, B6, B7, T7 und T8.
