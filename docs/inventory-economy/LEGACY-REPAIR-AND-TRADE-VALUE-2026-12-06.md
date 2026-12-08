# Altinventarreparatur und Erwerbsketten beim Rückkauf

Branch `codex/inventory-economy`, Funktionsbasis `fd16c30`, Bildcheckpoint `55c3211`. Nur lokale synthetische Bestände, keine neue Abhängigkeit, Migration, Veröffentlichung, kein Push oder Claude-Zugriff.

## Gezielte Reparatur

Im normalen eigenen Inventar erscheint ein Korrekturformular für unlesbare private Altzeilen. Eigentümer liest die Originalbytes, bestätigt Name, Kategorie, tatsächliche Stückzahl, Beschreibung und Grund; Grammgewicht bleibt bei leerer Angabe unbekannt. Die private Sichtbarkeit und Besitzkante bleiben unverändert. Unbekannte Erweiterungsfelder bleiben erhalten, die vollständigen ursprünglichen Bytes samt SHA-256 und Revision zusätzlich im privaten Korrekturereignis. Das Ereignis wird im eigenen Export mitgesichert; eine spätere Freigabe des korrigierten Gegenstands gibt das alte private Original auch dann nicht an die SL weiter.

Korrektur, Carry-Revision, Record, Entity und Beleg sind atomar geprüft. Gleiche Anfragekennung stellt denselben Vorgang wieder her, Konkurrenz kann nur einmal gewinnen. Kein neuer Erwerbswert wird behauptet. Gültige bestehende Trageplätze bleiben erhalten; beschädigte Trageplatzwerte werden nicht geraten. Taschen/Elternbeziehungen, archivierte und nachgewiesen erworbene/veräußerte/verbrauchte Bestände werden nicht frei umgedeutet; geteilte Altzeilen benötigen eine gesonderte Freigabenprüfung. Dies ist ein benutzbarer gezielter Korrekturpfad, kein universeller automatischer Migrationslauf.

Browsernachweis: synthetisches Altwerkzeug mit Menge „unbekannt“, privatem Erweiterungsfeld und alter Gewichtsnotiz 5.5 kg. Bewusste Korrektur auf zwei Stück, kein Grammwert. Tatsächlich gespeicherte Erfolgsantwort durch 503 ersetzt, zwei Statuslesungen unterdrückt. Nach Neuladen Originalauftrag erhalten; erneutes Prüfen stellt dieselbe Korrektur wieder her. Lager zeigt zwei Stück, weiterhin 5.5 kg alte Notiz und unbekanntes Stückgewicht. Screenshots `outputs/repair-pending-after-reload.jpg`, `outputs/repair-recovered-original-mass.jpg`.

## Rückkauf nach Spielerhandel

Der Wertnachweis folgt echten akzeptierten Transfers über eingefrorene Quellkörper, benannte Empfänger-/Charakterkennungen und eigene eingehende Handelsbelege bis zum ursprünglichen Kauf. Vollübertragungen behalten die Gegenstands-ID; die Zyklenerkennung verwendet deshalb Handels-IDs. Teilstapel erhalten einen nachgewiesenen Zielbezug. Katalog, Mengenbudget, Figuren-/Eigentümerzuordnung und echter bezahlter Kaufwert müssen über die gesamte Kette passen. Frei kopierte Erwerbsfelder oder Katalogklone haben keinen solchen Nachweis.

Der gleiche Nachweis wird innerhalb des atomaren Verkaufs-Latch erneut geprüft, nicht nur beim Anzeigen eines Angebots. Die normale Verkaufsoberfläche unterstützt geprüfte Handelsware. Kappung weiterhin Minimum aus ursprünglichem Erwerbswert und aktuellem Händlerpreis, danach freigegebener Rückkaufanteil. Händlerbestand erhält keine privaten Itemtexte oder Bilder.

Browsernachweis: A kauft einen Energieriegel für 15 Euro und überträgt ihn vollständig an B. B sieht geprüfte Handelsherkunft und 7,50 Euro Rückkauf. Tatsächlich gebuchter Verkauf erhält absichtlich 503, zwei Beleglesungen unterdrückt. Nach Neuladen ursprünglicher Verkauf erhalten; erneutes Prüfen stellt denselben Beleg wieder her. Konto B **5,01 → 12,51 Euro**, genau ein neuer Verkauf über 7,50 Euro. Screenshots `outputs/value-chain-sale-pending-reload.jpg`, `outputs/value-chain-sale-recovered-wallet.jpg`.

## Ausgeführte Prüfungen und tatsächliche Zwischenbefunde

- Reparaturstand: 703 Pakettests, 802 vollständige Zusatztests; vollständiger Anwendungslauf **2509 plus 46**, Exit 0 (`outputs/repair-http.log`). Eigentümer/SL/fremder Spieler/anonym, Quellhash, Konflikte, späte ignorierte Writes, privater Originalexport, spätere Freigabe und wieder nutzbarer Editor enthalten.
- Kettenstand: **704/704 Pakettests**, **803/803 vollständige tests/*.test.mjs**, Exit 0 (`outputs/value-chain-package.log`, `outputs/value-chain-all.log`). Typprüfung, Build und gezieltes ESLint erfolgreich; reine Tests auf vollständigem SQLite-Schema prüfen vollständige Übertragung mit gleicher ID, zwei Sprünge, Teilstapel und gefälschte Zuordnung. Vorhandene Tests gegen direkte Kaufnachweise unverändert bestanden.
- Gezielter echter lokaler HTTP-Lauf: **19/19**, Exit 0 (`outputs/value-chain-focused.log`): sechs gekaufte Einheiten, zwei Transfers mit Teilmengen, niedrigere ursprüngliche Wertkappung, privater Empfänger, Wiederholung, ignorierter später Bestandswrite, konkurrierende letzte Verkäufe und wertloser Katalogklon. Bestehende Demo wurde nicht zurückgesetzt.
- Vollständiger kombinierter Anwendungslauf **2528 plus 46**, Exit 0 (`outputs/value-chain-final-http.log`, `.exit`).
- Zwei vorherige neue Integrationsläufe endeten im neuen Kettentest: zuerst falscher Anfrageschlüssel `durationHours` statt des vorhandenen `expiresInHours`; danach wählte der Test das erste fremde Händlerangebot statt seines eigenen Testbestands. Beide Ursachen lagen in der neuen Testdatei, wurden an die bestehenden Verträge angepasst und im vollständigen Lauf nachgeprüft. Keine alten Tests abgeschwächt oder gelöscht. Die ursprünglichen Logs `value-chain-http.log` und `value-chain-verified-http.log` bleiben als fehlgeschlagene Läufe erhalten.

Node 26.13.1. `node --run test` führt das vorhandene Pakettestskript aus; pnpm liegt nicht auf PATH. Keine ausgeführte GitHub-CI/Node-22-Prüfung behauptet. Keine echte Mobilhardware. Die letzte konservative Reparaturänderung erhält gültige alte Trageplätze statt pauschal einen Platz zu setzen; erneute Typprüfung erfolgt getrennt, dieser kleine Zusatz war noch nicht im oben genannten HTTP-Build enthalten.

## Noch laufende Ergänzungen

Die Herkunftsrekursion ist aus Arbeitsgründen auf 16 akzeptierte Transfers begrenzt. Ein bestätigter Folgeauftrag verlangt einen vertrauenswürdigen bewussten SL-Bewertungspfad auch für lange legitime Ketten und rechtmäßig zugeteilte/alte Gegenstände. Dieser darf keine freien Clientwerte als Erwerbsnachweis behandeln. Die 17-Transfer-Grenze wird gezielt geprüft; sie wird nicht durch bloßes Erhöhen des Rekursionszählers versteckt. Waffen-/Rüstungsfreigabe und deren nachvollziehbare Nutzung im vorhandenen Probenpfad sowie Gesamtprüfung sind weitere laufende Punkte. Kein Gesamtabschluss.
