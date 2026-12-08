/** Immobilien des Maklers: Mieten oder Kaufen, von einfach bis Luxus. Beträge in Cent, Preise sind Vorschläge für die Spielleitung. */
export type EstateKind = 'zimmer' | 'apartment' | 'wohnung' | 'loft' | 'haus' | 'villa' | 'penthouse' | 'gewerbe' | 'lager' | 'gewoelbe' | 'salon';
export type EstateProperty = {
  id: string; title: string; kind: EstateKind; place: string; description: string; rooms: number; areaSqm: number;
  tier: 1 | 2 | 3 | 4 | 5; rentMinor: number | null; priceMinor: number | null; image?: string;
};
export const ESTATE_KIND_LABEL: Record<EstateKind, string> = {
  zimmer: 'Zimmer', apartment: 'Apartment', wohnung: 'Wohnung', loft: 'Loft', haus: 'Haus', villa: 'Villa', penthouse: 'Penthouse',
  gewerbe: 'Gewerbe', lager: 'Lager', gewoelbe: 'Gewölbe', salon: 'Salon',
};
export const ESTATE_TIER_LABEL = ['', 'Einfach', 'Solide', 'Gehoben', 'Exklusiv', 'Luxus'] as const;

const e = (slug: string, title: string, kind: EstateKind, place: string, description: string, rooms: number, areaSqm: number, tier: EstateProperty['tier'], rent: number | null, price: number | null, image = false): EstateProperty =>
  ({ id: 'estate.' + slug, title, kind, place, description, rooms, areaSqm, tier, rentMinor: rent === null ? null : rent * 100, priceMinor: price === null ? null : price * 100,
    ...(image ? { image: `/images/immobilien/${slug}.webp` } : {}) });

/** Grundbestand: 27 Objekte mit Bildern aus Panos Ortsentwürfen (public/images/immobilien) und einige ohne Bild. Sortiert nach Miete. */
export const ESTATE_CATALOG: readonly EstateProperty[] = [
  e('lager-feldbett', "Notquartier in der Hafenhalle", 'lager', "Emmerich", "Feldbett in einer leeren Industriehalle, daneben Laterne, Bücherkisten, Ölfass und ein Schachspiel. Ein Unterschlupf für ein paar Nächte.", 1, 300, 1, 120, null, true),
  e('gewoelbe-tunnellager', "Schlafplatz im alten Versorgungstunnel", 'gewoelbe', "Emmerich", "Feuchter, gewölbter Tunnel mit Rohren und Kabeln, in dem eine Matratze und eine Laterne stehen. Billig, versteckt und ungemütlich.", 1, 20, 1, 140, null, true),
  e('zimmer-kahl', "Einfaches Zimmer", 'zimmer', "Goch", "Kahler Raum mit fleckigen Wänden, altem Sessel, Bett und kleinem Tisch. Zweckmäßig und günstig.", 1, 14, 1, 190, null, true),
  e('lager-tresorkeller', "Kellerlager mit Tresortür", 'lager', "Emmerich", "Rauer Kellerraum mit schwerer Stahltür, Rohrleitungen, Werkbank und Feuerkorb. Pfützen auf dem Boden, nichts für Empfindliche.", 1, 45, 1, 210, 38000, true),
  e('zimmer-dreifenster', "Möbliertes Zimmer mit drei Fenstern", 'zimmer', "Goch", "Schlichtes Zimmer mit Sofa, Bett, kleinem Esstisch und alter Röhrenkiste. Eine nackte Glühbirne hängt von der Decke.", 1, 22, 1, 240, null, true),
  e('zimmer-buecherkaefige', "Zimmer unterm Dach mit Bücherbergen", 'zimmer', "Kevelaer", "Überladenes Zimmer mit Bücherstapeln, alten Karten an den Wänden und vielen Vogelkäfigen. Schirmlampen und ein roter Vorhang geben warmes Licht.", 1, 26, 2, 290, null, true),
  e('gewoelbe-neonversteck', "Neon-Unterschlupf im Kellergewölbe", 'gewoelbe', "Emmerich", "Gemütlich vollgestopftes Tunnelgewölbe mit Neonzeichen, Lichterketten, Vogelkäfig und Eisenbett. Auf dem Tisch liegen Karten neben einer Eule.", 2, 40, 2, 320, 62000, true),
  e('loft-fabrikhalle', "Unsaniertes Fabrikloft am Hafen", 'loft', "Emmerich", "Weite Industrieetage mit Sprossenfenstern und Neonröhren, in der ein improvisiertes Schlaflager auf dem Boden liegt. Pflanzen, Boxsack und Werkzeug verraten die Bewohner.", 1, 220, 2, 380, 98000, true),
  e('altbau-verfallen', "Verfallene Herrschaftswohnung", 'wohnung', "Kleve-Unterstadt", "Ehemals prächtiger Raum mit Kamin, Kronleuchter und Bogenfenstern, dessen Putz von Decke und Wänden blättert. Schreibtisch und Eisenbett stehen mitten im Raum.", 3, 95, 2, 420, 135000, true),
  e('wohnung-rechnerplatz', "Dunkle Altbauwohnung mit Rechnerplatz", 'wohnung', "Emmerich", "Spärlich beleuchtete Wohnung mit Kabelgewirr, Mehrfachbildschirmen und vollen Regalen. Durch die Fenster flackert Neonlicht von der Straße.", 2, 55, 2, 460, 115000, true),
  e('lager-boxhalle', "Lagerhalle mit Trainingsecke", 'lager', "Emmerich", "Halle mit Boxsack, Hantelbank, Graffitiwand und Ledersofa. Kisten und Werkzeug stapeln sich auf dem Betonboden.", 2, 260, 2, 520, 145000, true),
  e('gewerbe-hinterzimmerpraxis', "Gewerberaum mit Behandlungsstühlen", 'gewerbe', "Emmerich", "Grünstichiger Raum mit Liegen, Behandlungsstuhl und Neonschildern, halb Praxis, halb Tätowierstudio. Am Boden liegen Papiere und Werkzeug.", 3, 90, 2, 640, 170000, true),
  e('apartment-rheinblick', "Studio-Apartment „Rheinblick“", 'apartment', "Goch", "Wohnraum mit Backsteinwänden, Wandteppichen mit Wappentieren, Polstersofas und hohem Sprossenfenster. Warme Lampen und Perserteppich.", 2, 48, 3, 690, 169000, true),
  e('ladenlokal', 'Ladenlokal mit Hinterzimmer', 'gewerbe', 'Goch', 'Schaufenster zur Straße, dahinter ein Raum ohne Fenster und ein Hof mit eigener Zufahrt.', 3, 95, 3, 750, 185000),
  e('blockhaus-kamin', "Blockhaus am Reichswald", 'haus', "Kranenburg", "Rustikales Holzhaus mit offenem Dachstuhl und mächtigem Natursteinkamin. Fellteppich, Schreibtisch und Laterne sorgen für Hüttenstimmung.", 3, 110, 3, 850, 245000, true),
  e('gewoelbe-ritualbibliothek', "Gewölbebibliothek mit Spitzbogenfenster", 'gewoelbe', "Kalkar", "Hohe gotische Halle voller Bücherregale, Kerzen und eines in den Boden eingelassenen Zeichenkreises. Auf dem Tisch stehen Phiolen und Schädel.", 2, 180, 3, 980, 310000, true),
  e('loft-backstein', "Backsteinloft mit Bogenfenstern", 'loft', "Rees", "Weitläufiges Loft mit Backsteinwänden, hohen Bogenfenstern, Chesterfield-Sofa und Flügel. Spinnweben und Laternen verleihen ihm eine verwunschene Note.", 3, 160, 3, 1100, 330000, true),
  e('reihenhaus-garten', 'Reihenhaus mit Garten', 'haus', 'Bedburg-Hau', 'Drei Etagen, Garage, ein kleiner Garten mit hoher Hecke. Bürgerlich und unauffällig.', 5, 135, 3, 1150, 289000),
  e('apartment-grenzflair', "Designer-Apartment „Grenzflair“", 'apartment', "Kranenburg", "Dunkler Wohnraum mit Kamin, Ledersofas und leuchtenden Sigillen an den Wänden. Schlicht, edel und ein wenig unheimlich.", 2, 75, 4, 1400, 385000, true),
  e('altbau-gruenzimmer', "Altbauwohnung mit Kaminzimmer", 'wohnung', "Goch", "Grün tapeziertes Arbeitszimmer mit Marmorkamin, schwerem Schreibtisch samt Bildschirmen und dunklem Samtsofa. Hohe Fenster mit roten Vorhängen.", 4, 125, 4, 1450, 395000, true),
  e('apartment-rotsalon', "Apartment „Roter Salon“", 'apartment', "Kleve", "Rot tapezierter Wohnraum mit Chesterfield-Sofas, Goldspiegel und Perserteppich. Hinter den Vorhängen leuchtet die Stadt in Neonfarben.", 3, 95, 4, 1500, 410000, true),
  e('altbau-bogenfenster', "Altbauwohnung mit Bogenfenstern", 'wohnung', "Kleve", "Großzügiger Wohnraum mit grüner Tapete, Marmorkamin, Chaiselongue und Perserteppich. Hohe Bogenfenster geben den Blick auf die nächtliche Stadt frei.", 4, 140, 4, 1650, 450000, true),
  e('loft-stadtgruen', "Familienloft „Stadtgrün“", 'loft', "Kleve-Zentrum", "Großer Wohnsaal mit Kronleuchtern, Flügel, Samtsofas und vielen Pflanzen. Hohe Fenster mit roten Vorhängen.", 5, 210, 4, 2200, 640000, true),
  e('penthouse-nachtblick', "Penthouse „Nachtblick“", 'penthouse', "Goch", "Kühles, modernes Apartment mit Glasfront über Eck, offener Küche und niedrigem Sofa. Nachts liegt die beleuchtete Stadt zu Füßen.", 4, 150, 4, 2600, 760000, true),
  e('bibliothek-alchemie', "Gelehrtenbibliothek mit Galerie", 'salon', "Kalkar", "Zweigeschossige Bibliothek mit umlaufender Galerie, Buntglasfenstern und einem langen Arbeitstisch voller Destillierkolben. Kerzen und Tiffanylampen tauchen alles in warmes Licht.", 6, 320, 4, 2900, 880000, true),
  e('stadtvilla-forstgarten', 'Stadtvilla am Forstgarten', 'villa', 'Kleve', 'Freistehend hinter alten Bäumen, Salon, Wintergarten und ein Keller mit Weinregal.', 8, 290, 4, 2900, 820000),
  e('penthouse-glasfront', "Luxus-Penthouse „Niederrhein“", 'penthouse', "Kleve-Materborn", "Minimalistischer Wohnraum mit raumhoher Glasfront und weitem Blick über die Dächer. Graues Sofa, Arbeitsplatz und dunkle Einbauwände.", 5, 230, 5, 4800, 1450000, true),
  e('penthouse-freskodecke', "Penthouse mit Freskendecke", 'penthouse', "Kleve", "Prunkvoller Wohnraum mit bemalter Kassettendecke, Kristalllüster, blauem Samtsofa und Flügel. Hinter den Vorhängen glitzert die Stadt bei Nacht.", 6, 260, 5, 5600, 1750000, true),
  e('salon-zahnradtisch', "Großbürgerlicher Salon mit Kamin", 'salon', "Kleve", "Hoher Salon mit Marmorkamin, Kronleuchter, Bogenfenstern und Vitrinen voller Kuriositäten. Der Esstisch ruht auf einem gewaltigen Zahnrad.", 8, 340, 5, 6200, 1950000, true),
  e('salon-rotgold', "Roter Prunksalon mit Flügel", 'salon', "Kleve", "Salon mit Deckenfresken, Kristalllüster, roten Samtmöbeln und Gemäldewand. Staffelei, Flügel und Büsten machen ihn zum Künstlerrefugium.", 9, 380, 5, 7500, 2400000, true),
  e('herrenhaus-nuetterden', 'Herrenhaus mit Park', 'villa', 'Kranenburg-Nütterden', 'Altes Herrenhaus mit Personaltrakt, Remise und einem Park, in den kein Nachbar sieht.', 14, 620, 5, 7900, 2900000),
  e('wasserburg', 'Anwesen mit Wassergraben', 'villa', 'Niederrhein', 'Ein kleines Wasserschloss mit Nebengebäuden. Nur zu kaufen, und nur über Umwege.', 22, 1400, 5, null, 6500000),
];

export function estateProperty(id: string) {
  const p = ESTATE_CATALOG.find(x => x.id === id);
  return p ? { ...p } : undefined;
}
export const estateCatalog = () => ESTATE_CATALOG.map(p => ({ ...p }));
/** Rückkaufquote des Maklers beim Verkauf einer eigenen Immobilie. */
export const ESTATE_BUYBACK_BASIS_POINTS = 7_000;
