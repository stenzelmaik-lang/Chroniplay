# Charakterhandel – implementierter lokaler Ausbau

Stand 2026-11-23, lokal integriert und geprüft. Die folgenden Regeln beschreiben die umgesetzten Grenzen. Vorhanden sind bereits echte Charakterinventare mit CAS, private Bilder, Konten und unveränderliche Commerce-Belege. Diese Bausteine werden weiterverwendet. Eine Spieler-Vorlage ist kein Wertnachweis; Handel zwischen zwei bewusst zustimmenden Spielern erzeugt kein neues Geld.

## Ablauf und Einverständnis

Der Eigentümer wählt einen eigenen aktiven Charakter, einen gelagerten Gegenstand und einen aktiven Mitspieler derselben Kampagne. Er sieht vor dem Angebot die tatsächlich freigegebenen Gegenstandsdaten, Menge, bei Taschen den gesamten enthaltenen Baum und einen festen Eurobetrag (auch 0 für Geschenk). Der empfangende Spieler wählt erst bei Annahme seinen eigenen aktiven Zielcharakter. Dadurch braucht der Absender keine privaten fremden Charakterlisten.

Ein Angebot veröffentlicht seine begrenzte Itemvorschau ausschließlich für die zwei Beteiligten. Es enthält keine E-Mail, Kontostände, fremden Notizen, unbekannten Legacy-Erweiterungen oder SL-Texte. Nicht sicher übertragbare Altlast wird zuerst zur Prüfung gestellt und nicht still bereinigt. Die SL-Rolle eröffnet keine fremden Angebote oder Konten.

Der Empfänger bestätigt den dargestellten aktuellen Angebotsstand ausdrücklich. Ablauf, Ablehnung und Rücknahme geben Reservierungen frei. Eine angenommene Übertragung ist kein nachträglich veränderbares Angebot; Korrekturen benötigen einen neuen ausdrücklichen Vorgang.

## Mengen, Taschen und Reservierung

Ein Angebot reserviert konkrete Itemkennungen und Mengen mit eingefrorenen Revisionen. Pro Quelleneintrag zunächst höchstens ein aktives Angebot. Für einzelne unbefüllte Stapel ist eine Teilmenge möglich; ein Teilzugang bekommt eine neue Itemkennung und einen nachvollziehbaren Bezug zur Quelle. Ganze Gegenstände behalten ihre Kennung.

Taschen werden nur als vollständiger gelagerter Baum angeboten. Der Empfänger sieht alle enthaltenen Gegenstände vor der Annahme. Elternbeziehungen und Stückgewichte bleiben erhalten, die gesamte Eigentumszuordnung wechselt zusammen und der Wurzelgegenstand kommt ins Ziellager. Die normale Inventarspeicherung muss auch das Einpacken eines neuen Gegenstands in eine reservierte Tasche abfangen. Die Reservierung darf nicht nur in der UI bestehen.

Zeitlich abgelaufene Angebote sperren nichts mehr. Normale Änderungen dürfen aktive Reservierungen weder umgehen noch durch Archivieren, Verschieben, Mengen-/Kategorieänderung oder neue Elternzuordnung ungültig machen. Jede Reservierung wird im selben Carry-CAS wie die Angebotserstellung festgeschrieben; parallele Änderungen haben höchstens einen Gewinner.

## Gemeinsamer Abschluss

Eine D1-Transaktion prüft Beteiligte, Kampagne, aktive Charaktere, Angebotsstand/Ablauf, sämtliche Itemrevisionen, beide Carry-Stände und erforderliche Kontostände. Ein frischer Vorgangsschlüssel verhindert, dass ein verlorener Versuch den Gewinner nachnutzt. Geld wird nur zwischen bestehenden beziehungsweise kontrolliert eingerichteten Charakterkonten umgebucht; beide Salden bleiben nichtnegativ und die Summe bleibt gleich.

Geld, Item-/Entity-Eigentum, Quell-/Zielmengen, character.owns-Beziehungen, Taschenstruktur, Medienfreigaben, Angebotsabschluss und Belege müssen gemeinsam bestehen. Ein abschließender Integritäts-CHECK innerhalb der Transaktion muss auch still ignorierte Writes zurückrollen. Wiederholungen liefern denselben Beleg. Der zweite Klick oder eine konkurrierende Annahme darf keinen zweiten Gegenstand, keine zweite Zahlung und keinen zweiten Abschluss erzeugen.

## Private Bilder

Öffentliche Katalogbilder bleiben über die stabile Katalogkennung verfügbar. Für ausdrücklich mitangebotene persönliche Bilder ist eine auf genau Item, Datei und neuen Eigentümer begrenzte Medienfreigabe vorzusehen. Sie erweitert nicht den allgemeinen /api/files-Zugriff und macht die Datei nicht öffentlich. Bildbytes/R2-Schlüssel müssen nicht dupliziert oder innerhalb einer vermeintlichen D1/R2-Gesamttransaktion gelöscht werden. Die bereits vorhandene Verwendungsprüfung schützt weiterhin referenzierte Bilddateien vor Löschung. Empfängerrechte müssen dem aktuellen Itemeigentümer folgen, nicht früheren Besitzern.

## Erforderliche tatsächliche Prüfungen

Direkte fremde/SL/gesperrte Zugriffe; falsche Kampagne; fremder Zielcharakter; Preis-/Mengen-/Ownerinjektion; abgelaufenes/verändertes/abgelehntes Angebot; private Legacy-Felder; geladene Tasche; Teilstapel; Bearbeitung und neues Einpacken während der Reservierung; Geldknappheit; parallele Annahme/Abbruch/Inventaränderung; Fehler nach Geldabbuchung und nach Eigentumswechsel; ignorierte Writes; Retry; Bilderzugriff vor/nach der Übertragung; persönliche Exporte und SL-Export. Danach normale Browserbedienung mit zwei synthetischen Spielern auf Desktop und Handy.

Implementiert: domain/character-trade.ts, server/character-trade*.ts, /api/character-trades und normale Inventaroberfläche. Paketgrenze 32 Einträge und 750000 Bytes für die Annahmedaten; feste Bindungszahlen auch bei 32 Bildern. Vollständiger Anwendungslauf vom 23.11. mit 2438 Prüfungen plus 46 Rollen-/Rückrollprüfungen bestanden; darin die direkte HTTP-Handelssammlung. Zwei synthetische Spieler haben im Browser ein bezahltes verschachteltes Paket samt privatem Bild übertragen. A 70→75, B 50→45 EUR, Gewicht 1,12 kg unverändert. Mobile Vorschau 390×844 geprüft, kein echtes Mobilgerät. Siehe PROJECT.md für neuere Gesamtläufe und offene Gesamtprojekt-Abnahme. Keine Veröffentlichung oder Produktionsmigration.
