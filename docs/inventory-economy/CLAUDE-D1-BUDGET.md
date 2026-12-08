# D1-Grenzwertkorrektur im Annahmekern, 2026-11-19

Umfang laut D1-BUDGET-BRIEF.md. Geändert wurden nur `implementation/character-trade-accept-plan.ts`, `audit/character-trade-accept.test.mjs` und dieser Bericht. Die öffentliche Schnittstelle `AcceptTradeState` bleibt unverändert, die Snapshots ebenfalls. Nichts installiert, kein Push, keine Produktion. Die D1-Grenzwerte übernehme ich aus deinem Brief; die Cloudflare-Seite habe ich nicht selbst abgerufen.

Nachweisart: **[A]** ausgeführt (node:sqlite, echtes Schema 0000–0022), **[L]** gelesen/abgeleitet, **[N]** nicht geprüft.

## Befund reproduziert [A]

Messung am Kern aus `d3fe5ea`, mit einer Tasche, in der jeder Eintrag ein freigegebenes Bild hat:

| Einträge/Bilder | Geschenk: Bindungen im Status-CAS | Kauf: Bindungen im Status-CAS |
|---|---|---|
| 1 | 65 | 74 |
| 8 | 121 | 130 |
| 32 | **313** | **322** |

Die Ursache war eine eigene `EXISTS`-Bedingung mit 8 Bindungen je freigegebenem Bild. Alle anderen Statements hatten bereits eine feste Bindungszahl.

## Korrektur

- **Bildberechtigung als eine mengenbasierte Bedingung:** `NOT EXISTS` über `json_each(consentedJson)` prüft die Liste `[{sourceId,image}]` aller freigegebenen Bilder mit festen 7 Bindungen. Die Semantik ist unverändert:
  - Dateizeile in derselben Kampagne mit erlaubtem Bildtyp (jpeg/png/webp);
  - Datei gehört dem Verkäufer **oder** es gibt eine aktuelle Grant mit dem Verkäufer als Owner für genau diesen Quellgegenstand und genau diese Datei;
  - Besitz und Schnappschuss der Quelle prüfen weiterhin die bestehenden Bedingungen.
- **Textbudget vor jeder Bindung:** Ist `JSON.stringify(entries)` in UTF-8 größer als 750000 Bytes, bricht der Kern vor dem Bau jeder Bindung ab. Die Meldung ist „Das Handelspaket ist zu umfangreich … Bitte die Tasche … in kleinere Pakete aufteilen oder lange Beschreibungen kürzen.“
- **Konstanten exportiert:** `D1_MAX_PARAMS`, `D1_MAX_SQL_BYTES`, `D1_MAX_BOUND_BYTES` und `MAX_PACKAGE_BYTES`.
- **Unbegrenzte Bindungserweiterung sonst ausgeschlossen [L+A]:**
  - Der Status-CAS hat außer der Bildprüfung nur Bedingungen mit fester Bindungszahl.
  - Die finale Integritätsprüfung hat eine feste Liste `post`; die Daten pro Eintrag stecken in `destJson`.
  - Die Statements pro Eintrag (Record, Entity, Kante, Grant-Löschung, Grant-Anlage) haben jeweils feste Bindungen.
  - Die Statementanzahl wächst mit dem Paket, höchstens etwa 172. Laut Brief zählt ein Batch als eine Query, deshalb ist das kein Fehler.
  - Jeder Test prüft außerdem, dass die Anzahl der `?` der Anzahl der Bindungen entspricht.

Nach der Korrektur [A]: Die Bindungszahl hängt nicht mehr von der Paketgröße ab.

| Fall | Größte Bindungszahl je Statement | Größte SQL-Größe |
|---|---|---|
| Geschenk, 1 / 8 / 32 Bilder | 64 | 4276 Bytes |
| Kauf, 1 / 8 / 32 Bilder | 73 | 4541 Bytes |
| Teilstapel gegen Euro mit Bild | ≤ 75 (Test) | < 100000 |

## Ausgeführte Tests [A]

- **Ergebnis:** `node --test audit/character-trade-accept.test.mjs` läuft mit 45/45 grün: die 36 bisherigen Tests unverändert und 9 neue. Alle vier Audit-Dateien zusammen ergeben 79/79.
- **6 Budget-Läufe** (1, 8 und 32 Einträge, jeweils Geschenk und Kauf, alle mit Bild):
  - Jede fünfte Datei gehört einem Dritten und ist über eine gegenstandsgebundene Grant des Verkäufers berechtigt.
  - Jedes Statement liegt bei höchstens 100 Bindungen und höchstens 100000 SQL-Bytes, und der größte gebundene Wert ist höchstens 2000000 Bytes groß.
  - Danach läuft die echte Übertragung in SQLite. Geprüft wird je Gegenstand Owner, `private`, Bild, genau eine Käufer-Grant mit `tradeId` (die Verkäufer-Grant ist entfernt) und die Besitzkante. Beide Belege enthalten n Gegenstände. Beim Kauf wurde das Verkäuferkonto gutgeschrieben, beim Geschenk existiert kein Konto.
- **Negativfall unter 32 Bildern:** In jeder der folgenden vier Varianten genügt ein einziges falsches Bild für „keine Mutation“, und die Budgetgrenzen bleiben eingehalten:
  - fremde Datei ohne Grant;
  - SVG statt eines erlaubten Bildtyps;
  - Grant für einen anderen Gegenstand;
  - Datei aus einer anderen Kampagne.
- **Teilstapel gegen Euro mit Bild:** unter dem Grenzwert, und die echte Übertragung gelingt.
- **Textbudget:**
  - 32 Einträge mit 7000 × „€“ (über 600000 und höchstens 750000 Bytes) werden vollständig übertragen. Der größte gebundene Wert liegt dabei über 600000 und höchstens bei 2000000 Bytes.
  - 32 Einträge mit 9000 × „€“ (über 750000 Bytes) scheitern vorab mit dem Hinweis zum Aufteilen, und der Snapshot ist unverändert.
- **Bisherige Prüfungen unverändert grün:** alle negativen Bildprüfungen und alle 20 RAISE(IGNORE)-Fälle.
- **Mutationsprüfung:**
  - Wird die neue mengenbasierte Bildprüfung neutralisiert, schlagen 2 Tests fehl (Bild-Negativtest und 32er-Negativtest).
  - Ohne Textbudget schlägt der Textbudget-Test fehl.
- **Gegenprobe mit dem alten Kern aus `d3fe5ea`:** Die 36 alten Tests sind grün, alle 9 neuen schlagen fehl.
  - Bei 8 und 32 Bildern ist das ein echtes Überschreiten von 100 Bindungen.
  - Bei 1 Bild ist es nur meine strengere Erwartung einer festen Höchstzahl (65 statt 64), kein Überschreiten des D1-Limits.

## Grenzen

1. **Grenzwert bei Angebot und Vorschau [L]:** 750000 Bytes beziehen sich auf die serialisierten `entries` der Annahme. Bei Angebot und Vorschau setzt du dieselbe Grenze durch. Ein Angebot über der Grenze ist zwar anlegbar, aber nicht annehmbar; die Annahme schlägt dann geschlossen fehl. Die Grenze bei Angebot und Vorschau ist also nötig.
2. **Gebundene Werte [L/A]:** `destJson` und die Beleg-Bodys sind aus den Einträgen abgeleitet. Im getesteten Grenzfall liegen sie unter 2 MB. Eine harte Laufzeitprüfung jedes einzelnen gebundenen Werts gibt es im Kern nicht, nur das Eingangsbudget.
3. **Nicht geprüft [N]:**
   - Echtes D1 oder Miniflare; diese Grenzwerte sind in node:sqlite nicht wirksam, und der Nachweis ist rechnerisch gegen die von dir belegten Zahlen geführt.
   - Gesamtgröße eines Batches.
   - Dienst, HTTP und UI.
