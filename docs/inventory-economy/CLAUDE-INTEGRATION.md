# Integration von Claude 858d332

Quelle: isoliertes Repository `C:/Users/Stenz/Documents/ChroniPlay-Claude/inventory-catalog-2026-11-18`, Branch master, Commit `858d332a27bc41b08a0081b1d34b5fb96ec1624d`. Das andere Claude-Produktcheckout wurde nicht geändert. Dessen ungesicherte Dateien bleiben erhalten.

Der eingefrorene Commit wurde per git archive nach `data/item-catalog/` übernommen; fünf bereinigte Mechanikreferenzen aus dem vereinbarten Arbeitsbereich sind zur Reproduzierbarkeit des Validators enthalten. Keine privaten Kampagnenbestände, Secrets oder Sitzungsdateien übernommen.

Geprüfte Ausgabe: 570 strukturell vollständige Definitionen, 10 Kategorien, 76 Untergruppen, 62 Behälter, 10 Händlerentwürfe. 570 eindeutige geplante Einzelmotive, davon 57 Taschen priorisiert. Validator: keine Fehler, sechs Hinweise auf Behälter außerhalb der Untergruppe Taschen. Solche Behälter sind fachlich zulässig; das generische sichere Behältermodell unterstützt Arztkoffer, Kühlbox usw. Eine andere Kategorie ist kein Grund, ihren Stauraum zu löschen.

Alle Kampfwerte, Preise und Kapazitäten sind Entwürfe. Es sind keine 570 bestätigten spielmechanischen Regelprofile und keine 570 fertigen Bilder. Die Quelldatei REVIEW.md enthält einen nach dem Commit veralteten Satz „kein Commit“; die vorstehende Quellrevision ist tatsächlich geprüft.

Die Bildsprache `urban-noir-plastic-single-v1` ist durch den Nutzer entschieden: plastische, freigestellte Einzelbilder wie der Stadtrucksack. Icons ersetzen keine Endbilder. Quelldaten lassen sich ohne Änderung der stabilen Item-IDs mit fertigen Assets verbinden.

## Bildproduktion

`data/item-catalog/image-queue-taschen.json` enthält die 57 eingefrorenen Aufgaben; `asset-manifest.json` sämtliche 570 Motive. Produktion für `item.rucksack-trekking`, `item.kurierttasche` und `item.aktentasche-leder` läuft im ursprünglichen Projektchat. Keine Doppelproduktion dieser Motive.

Die vorhandene Rucksackreferenz passt zum Tagesrucksack `item.rucksack-tagesrucksack` (schwarzer Tagesrucksack mit Frontfach/Laptopfach). Materialdetails von Canvas, dunkelrotem Leder und Messing ergänzen die generische Beschreibung. Sie darf einmal diesem Item zugeordnet werden. Mehrere Auflösungen zählen als ein Motiv.

Weitere Abnahme: Waffenreichweiten, Feuerrate, Magazinkapazität, Munitionszuordnung und sichere Anbindung an die Check-Engine ergänzen; neue Kampfentwürfe nicht automatisch auslösen. Preis null als unbewertet behandeln, nicht als Gratisangebot. Keine automatische Ressourcen-Einkommensregel oder Euro-Verrechnung von Gefallen ableiten.
