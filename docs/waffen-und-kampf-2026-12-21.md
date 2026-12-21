# Waffen ausspielen, Würfeloptik und Händlersteuerung (21.12.2026)

Branch `claude/project-thread-c8jydw`, Basis `07a571c` (Live 2.9.3). Nicht deployt. Keine Migration, keine neue Abhängigkeit.

## Was neu ist
- **Katalog:** 612 Gegenstände. 65 Waffen, 14 Munitionssorten und 6 Zubehörteile haben Spielwerte in `data/item-catalog/weapon-rules.json` (Quelle: `src/weapon_rules.py`). 62 neue Bilder über Gemini.
- **Spieltisch:** Eine ausgespielte Waffe zeigt ihre Werte auf der Karte. Der Besitzer sagt Angriff, Nachladen, Schaden oder eine andere Probe an. Die Rechnung steht vor dem Wurf offen da, jede Zeile mit Grundlage (Bogen, V20, Hausregel, SL).
- **Spielleitung:** Ein Schadenswurf meldet sich als „Treffer“. Die SL wählt das Ziel, lässt absorbieren (verdeckt oder offen) und trägt den Schaden einmal in die Gesundheitsleiste ein.
- **Würfel:** neues Material, Licht und Holzschale; Erfolge leuchten erst in der Ruhelage golden, Einsen rot. Das Würfelpult zeigt den Pool als W10 auf Filz. Aufbau und Ergebnislogik sind unverändert.
- **Händler:** Spielwerte, Art-Filter, Sortierung, „Nur was ich bezahlen kann“ und passende Munition an der Theke. Im SL-Regal Suche, Mehrfachauswahl, Preis in Prozent, Bestand setzen, Preis und Bestand direkt auf der Karte.

## Regelweg
`domain/weapon-rules.ts` ist reine Rechnung ohne Zufall. `server/item-combat.ts` liest Bogen, Katalog und Ladezustand, würfelt und speichert in einem Stapel. Der Browser schickt nur die Ansage, nie einen Pool.

1. Angriff: Attribut + Fähigkeit + Schuss-Bonus der Waffe + Feuerart, Zielen, Zubehör − Verletzung, Rüstung, fehlende Kraft. Schwierigkeit 6 plus Entfernung, Deckung, Trefferzone, Dunkelheit.
2. Schaden: Waffenschaden + Erfolge über den ersten + Zone + Munition gegen 6, ohne Patzer. Nahkampf mit Körperkraft und Potenz.
3. Absorption: Widerstandsfähigkeit, Seelenstärke und Rüstung je nach Schadensart. Kugeln zählen gegen Kainiten als Wucht; Wucht wird danach halbiert.

Handrechnung (auch als Test): Geschick 3 + Schusswaffen 2 + Bonus 1 = 6 Würfel gegen 6. Bei 3 Erfolgen: Pistole 4 + 2 = 6 Schadenswürfel gegen 6.

## Abgleich mit dem Regelbuch
Am 21.12.2026 am V20-Grundregelwerk gegengelesen: Kampf S. 272–281, Schaden S. 284/285, Potenz S. 192, fehlende Fertigkeit S. 257. Korrigiert: schwere Pistole Reichweite 25 statt 30, kleine Maschinenpistole 20 statt 25, Säbel Kraft+2 statt +3, Pflock Kraft+1 statt +0. Ergänzt: Zielen braucht einen Punkt Schusswaffen, Dauerfeuer lässt keine Trefferzone zu, stumpfe Waffen schlagen am Kopf tödlich. Magazingrößen folgen dem jeweiligen Modell und weichen von der Tabelle ab.

## Hausregeln
Der Schuss- und Führungsbonus je Waffe, Rotpunkt, Laser, Waffenlicht, Zweibein, Munitionssorten und der eine Würfel für passende Ausrüstung sind Hausregeln und in der Rechnung so benannt. Eine Waffe ohne gespeicherten Ladezustand gilt als voll geladen.

## Prüfgrenzen und Offenes
- Vereinfacht gegenüber dem Buch: Mehrfachschüsse, Streufeuer über eine Fläche, Flanke und Rücken sowie zerstörte Rüstung rechnet das System nicht; die SL regelt sie über „Ansage der Spielleitung“.
- Waffen von NSC und Gegnern führt die SL noch nicht über die Karte.
- Ausgespielte Würfe hängen nicht am Proben-Gate der SL.
- In Handygröße (390 px) nur im Testbrowser durchgespielt, nicht auf einem echten Gerät und nicht mit echter Runde.

## Prüfen
`tests/weapon-rules.test.mjs` (Teil von `pnpm test`), `tests/role-matrix-integration.mjs` (Route ohne Anmeldung) und `tests/weapon-combat-integration.mjs` gegen eine laufende `--zustandswerte`-Instanz.
