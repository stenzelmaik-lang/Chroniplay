# Übernahme durch Claude · 08.12.2026

Der Codex-Branch `codex/inventory-economy` (19 Commits, 18.11.–06.12.2026) lag nur lokal auf dem PC. Claude hat ihn auf den aktuellen main-Stand gebracht, fertiggestellt und optisch überarbeitet. Kein Deployment, keine Produktionsdaten.

## Integration

- Merge auf main (Stand #166, Live 2.8.15). Konflikte in Arbeitsbereich, SL-Menü, Schema, Testliste und `.gitignore` gelöst; das alte `project-ci.yml` bleibt entfernt, main prüft über `ci.yml`.
- **Migrationen umnummeriert**, weil main 0019–0023 schon belegt: `0024_inventory_commerce_foundation`, `0025_character_trade_reservations`, `0026_inventory_operations`, `0027_purchase_cancellations`. SQL unverändert, Snapshots neu verkettet, `drizzle-kit generate` meldet „No schema changes“.
- Alle vier sind additiv (`CREATE … IF NOT EXISTS`), schreiben keine Bestandsdaten um.
- Vor einem Release muss auf Produktion zuerst **0023** (aus #162) und dann **0024–0027** laufen.

## Fertiggestellt

- „Händler“ und „Konto“ (vorher „Wirtschaft“) sind nicht mehr „im Aufbau“. Händler stehen in der Weltleiste.
- SL: Ein Händler aus einer Vorlage übernimmt das passende Katalogsortiment mit einem Klick (Entwurf oder sofort freigeben; nur bewertete Angebote werden freigegeben). Jedes Angebot läuft über den bestehenden, geprüften Speicherweg.
- Demo-Startskript: Inventar-Testdaten scheiterten am neuen Feld `sold`.
- Leere Inventarseite: Charakterauswahl war dunkel auf dunkel.

## Neu gestaltet

- Händler: Kontaktkarten mit Porträt (Datei `public/images/merchants/<name>.webp`, sonst Monogramm), Theke mit Kategorien, Suche, Detailansicht, Mengenwähler und Restguthaben.
- Konto: Kopf mit Guthaben, Belegbuch mit farbigen Beträgen; Altübernahme eingeklappt.
- Gefallen & Schulden: Kopf mit Zählern, Verpflichtungen als Karten getrennt nach Richtung, ∆-Marker als Rauten, Vorschlagsformular eingeklappt.

## Offen (aus den Codex-Übergaben, unverändert)

Rückkaufbewertung für Altbestände und lange Handelsketten, Reparatur beschädigter Altbestände, 20 Katalogobjekte ohne Bild, endgültige Regel- und Preisabnahme, Prüfung auf echtem Mobilgerät, Produktions-Wiederherstellungsnachweis D1/R2.
