/**
 * „Die Jagd nach Lukas Weber“ · Intro „Die Saat des Zweifels“ und Kapitel 1 „Der Ruf des Richters“.
 * Textquelle (verbindlich): 11 SPIELSKRIPT - Regiefassung 04.md, Wahlfolgen nach 10 SPIELLOGIK (0.4),
 * Bilder nach 13 BILDREGIE - Einsatzplan 04.md / 12 BILDMANIFEST.tsv (lokaler PC-Ordner, nicht im Repo).
 * Eckige Klammern des Skripts sind Bühnen-Schritte (stage) und werden nicht als Text eingeblendet.
 * Zeilen, die NICHT wörtlich aus dem Skript stammen, sind mit // ERGÄNZT markiert und in der Übergabe aufgelistet.
 */
import type { CastMember, Cond, Layers, NovelDef, Step } from '../types.ts';
import { HEROES } from './heroes.ts';

const L = (who: string, text: string, cond?: Cond): Step => ({ t: 'line', who, text, cond });
/** Erzählzeile ohne Sprecher (für Regie, die ohne eigenes Bild sichtbar werden muss). */
const R = (text: string): Step => ({ t: 'line', who: 'regie', text });
const go = (scene: string): Step => ({ t: 'goto', scene });
const set = (flag: string): Step => ({ t: 'set', flag });
const hero3 = (who: string) => ({ who, pose: 'neutral' });
/** Bildwechsel ohne Text (Nahaufnahme an/aus). Paket 05: Gesten und Nahaufnahmen an den vorgesehenen Stellen. */
const cut = (id: string | null): Step => ({ t: 'stage', cut: id });
const cast = (...c: CastMember[]): Step => ({ t: 'stage', cast: c });

// ---------- Diorama (Bildregie 0.5): Rückraum · Mittelgrund · Figuren · Greifbares · Sichtkante ----------
const D = {
  villa: { mid: [{ asset: 'shade-gast-sitzend', x: 2, h: 56, b: 4, opacity: 0.72 }], props: [{ asset: 'prop-banklampe', x: 22, w: 9, b: 22 }], front: [{ asset: 'fg-villa-schreibtisch', x: 26, w: 70, b: -24 }] },
  villaGegen: { props: [{ asset: 'prop-karte-gerollt', x: 22, w: 15, b: 6 }], front: [{ asset: 'fg-villa-schreibtisch', x: 30, w: 68, b: -25 }] },
  wald: { front: [{ asset: 'fg-wald-zweige', x: -9, w: 28, b: -8 }] },
  atelier: { props: [{ asset: 'prop-farblappen', x: 2, w: 15, b: 1 }] },
  hafen: { props: [{ asset: 'prop-bandagen', x: 2, w: 14, b: 1 }] },
  vorplatz: { mid: [{ asset: 'shade-passerby', x: 3, h: 34, b: 22, opacity: 0.55 }], front: [{ asset: 'fg-steinbogen-links', x: -2, h: 102, b: 0 }] },
  pforte: { front: [{ asset: 'fg-pforte-tresen', x: 28, w: 66, b: -14 }, { asset: 'prop-telefon', x: 78, w: 12, b: 18 }] },
  pforteBecher: { front: [{ asset: 'fg-pforte-tresen', x: 28, w: 66, b: -14 }, { asset: 'prop-pappbecher', x: 42, w: 6, b: 20 }] },
  audienz: { front: [{ asset: 'fg-richter-tisch', x: 30, w: 66, b: -12 }] },
  tuer: { front: [{ asset: 'fg-holztuervorderkante', r: -3, h: 104, b: -2 }] },
  flur: { front: [{ asset: 'fg-kaserne-tuer', x: -5, h: 98, b: 0 }] },
  flurSchluessel: { props: [{ asset: 'prop-schluesselbund', x: 30, w: 12, b: 6 }], front: [{ asset: 'fg-kaserne-tuer', x: -5, h: 98, b: 0 }] },
  uebung: { front: [{ asset: 'fg-stahlrahmen-rechts', r: 0, h: 100, b: 0 }] },
  aufenthalt: { props: [{ asset: 'prop-wasserflasche', x: 44, w: 3.4, b: 24 }], front: [{ asset: 'fg-gaestestuhl-ruecken', x: -6, w: 26, b: -18 }] },
  // Elara sitzt hinter dem Tisch: Die Sichtkante ist die Hintergrundplatte selbst, unten zugeschnitten, damit kein zweiter Tisch entsteht.
  elara: { front: [{ asset: 'bg-elara-auftrag', b: 0, plate: 'polygon(0 76%, 29% 78%, 51% 79%, 73% 80%, 92% 78%, 100% 89%, 100% 100%, 0 100%)' }] },
} satisfies Record<string, Layers>;
const KON = (pose: string): CastMember[] => [{ who: 'konstantin', pose, place: { x: 56, h: 70, b: 10 } }, { who: 'elara', place: { x: 18, h: 92, b: 0 } }];

const intro: NovelDef['scenes'] = {
  I01: { id: 'I01', title: 'Die Villa', steps: [
    { t: 'stage', bg: 'bg-villa-aussen', cut: null, cast: [], chapter: { label: 'Intro', title: 'Die Saat des Zweifels', image: 'roman-prolog' }, caption: 'Zuschauerwissen: Was du hier siehst, wissen die Heldinnen nicht.' },
    { t: 'stage', bg: 'bg-intro-hardenberg-arbeitszimmer', cut: null, cast: [{ who: 'hardenberg', pose: 'pose-hardenberg-hand-karte', place: { x: 54, h: 80, b: 6 } }], layers: D.villa },
    L('stimme', '„Haben Sie mit von Straeten gesprochen?“'),
    L('hardenberg', '„Gestern.“'),
    cut('hand-hardenberg-glas'),
    L('stimme', '„Und er ist einverstanden?“'),
    cut(null),
    L('hardenberg', '„Er weiß, dass drei Leute kommen.“'),
    L('stimme', '„Das war nicht meine Frage.“'),
    L('hardenberg', '„Nein.“'),
    go('I02'),
  ] },
  I02: { id: 'I02', title: 'Vance', steps: [
    { t: 'stage', bg: 'cam-villa-gegen', cast: [{ who: 'hardenberg', pose: 'pose-hardenberg-wendet-sich', place: { x: 55, h: 80, b: 6 } }], layers: D.villaGegen },
    L('stimme', '„Wenn Vance nachfragt, was soll ich ihm sagen?“'),
    L('hardenberg', '„Was hat er Sie bisher gefragt?“'),
    cut('detail-glas-karte'),
    L('stimme', '„Nichts. Ich hab ihn heute auf der Treppe gesehen. Ich glaube, er wartet.“'),
    { t: 'stage', cut: null, cast: [{ who: 'hardenberg', pose: 'pose-hardenberg-rollt', place: { x: 55, h: 80, b: 6 } }] },
    L('hardenberg', '„Dann gehen Sie morgen nicht eigens zu ihm.“'),
    L('stimme', '„Er war schon in Kleve, als wir angefangen haben.“'),
    L('hardenberg', '„Ja. Ich weiß.“'),
    go('I03'),
  ] },
  I03: { id: 'I03', title: 'Drei Umschläge', steps: [
    cut('detail-drei-briefe'),
    L('stimme', '„Die in Berlin wird Ihnen eine Antwort schreiben.“'),
    L('hardenberg', '„Wahrscheinlich.“'),
    L('stimme', '„Soll ich sie abfangen?“'),
    L('hardenberg', '„Wozu? Ist doch schön, wenn einer antwortet.“'),
    { t: 'stage', cut: null, caption: null, cast: [], layers: null },
    { t: 'choice', id: 'held', prompt: 'Drei Umschläge, drei Empfängerinnen. Mit wem beginnt die Geschichte?', // ERGÄNZT (Auswahl-Überschrift)
      options: [
        { id: 'held-mara', label: 'Mara Fenn', intent: 'entscheidung', steps: [{ t: 'set', var: { hero: 'mara' } }, go('K01')] },
        { id: 'held-toreador', label: 'Romy Dorn', intent: 'entscheidung', steps: [{ t: 'set', var: { hero: 'toreador' } }, go('K02')] },
        { id: 'held-elisa', label: 'Elisa', intent: 'entscheidung', steps: [{ t: 'set', var: { hero: 'elisa' } }, go('K03')] },
      ] },
  ] },
};

/** Nahansicht des Briefs. Der Wortlaut ist im Skript nicht ausformuliert: nur die drei Stichworte. */
const vorladung: Step = { t: 'closeup', id: 'vorladung', title: 'Vorladung', seal: 'ULTIO', lines: ['Kleve', 'Ultio', 'Frist'] };

const origins: NovelDef['scenes'] = {
  K01: { id: 'K01', title: 'Alaric im Schwarzwald', steps: [
    { t: 'stage', bg: 'bg-intro-mara-wald', cast: [{ who: 'mara', pose: 'hockend' }], chapter: null, caption: null, layers: D.wald },
    R('Ein Zweig knackt.'),
    { t: 'stage', cast: [{ who: 'mara', pose: 'wachsam' }, { who: 'alaric' }] },
    L('mara', '„Hast du mich gesucht?“'),
    L('alaric', '„Unten am Bach war ich schon.“'),
    L('mara', '„Hättest rufen können.“'),
    L('alaric', '„Ich wollte dir das nicht über den Bach zurufen.“'),
    cut('hand-alaric-umschlag'),
    vorladung,
    cut(null),
    L('mara', '„Hast du\'s gelesen?“'),
    L('alaric', '„Nein. Ich hab gefragt, von wem es kommt.“'),
    L('mara', '„Und jetzt soll ich da hin.“'),
    { t: 'choice', id: 'k01', options: [
      { id: 'frage', label: '„Was verschweigst du mir?“', intent: 'nachfragen', hint: 'Alaric auf das ansprechen, was er nicht sagt.', steps: [
        L('alaric', '„Ich hab versucht, dir mehr Zeit zu verschaffen. Zwei Nächte vielleicht. Hat nichts gebracht.“'),
        L('mara', '„Du hättest es mir trotzdem sagen können.“'), set('vertraut_alaric')] },
      { id: 'weigern', label: '„Und wenn ich nicht hingehe?“', intent: 'nachfragen', hint: 'Abwägen, was eine Weigerung kostet.', steps: [
        L('alaric', '„Dann suchen sie nach dir.“'), L('mara', '„Hier?“'), L('alaric', '„Hier zuerst, ja.“'), set('misstraut_befehl')] },
    ] },
    L('alaric', '„Ich bring dich zum Wagen.“'),
    L('mara', '„Warte noch kurz.“'),
    go('K04'),
  ] },
  K02: { id: 'K02', title: 'Vivienne im Atelier', steps: [
    { t: 'stage', bg: 'bg-intro-elise-atelier', cast: [{ who: 'toreador', pose: 'neutral' }, { who: 'vivienne' }], chapter: null, caption: null, layers: D.atelier },
    cut('hand-romy-musik'),
    L('vivienne', '„Kannst du die Musik ausmachen? Nur kurz.“'),
    cut(null),
    L('toreador', '„Du sagst immer nur kurz.“'),
    L('toreador', '„Was ist?“'),
    L('vivienne', '„Ich hab dich für morgen abgemeldet.“'),
    L('toreador', '„Bei wem?“'),
    L('vivienne', '„In der Galerie.“'),
    L('toreador', '„Warum rufst du in meiner Galerie an?“'),
    vorladung,
    L('vivienne', '„Weil ich wusste, dass du es heute nicht tun würdest.“'),
    { t: 'stage', cast: [{ who: 'toreador', pose: 'nachdenken' }, { who: 'vivienne' }] },
    { t: 'choice', id: 'k02', options: [
      { id: 'zweck', label: '„Wofür brauchen die mich?“', intent: 'nachfragen', hint: 'Den Zweck des Auftrags erfragen.', steps: [
        L('vivienne', '„Das steht nicht drin.“'), L('toreador', '„Ich frage dich, nicht den Brief.“'), L('vivienne', '„Ich weiß es nicht. Und das sag ich nicht gern.“'), set('zweck_berlin')] },
      { id: 'bild', label: '„Fass das Bild nicht an, wenn ich weg bin.“', intent: 'gespraech', hint: 'Etwas Eigenes in Berlin festhalten.', steps: [
        L('vivienne', '„Mach ich nicht.“'), L('toreador', '„Auch nicht wegräumen.“'), L('vivienne', '„Es bleibt hier.“'), set('bindung_berlin'),
        // Sichtbare Folge laut Spiellogik: letzter Blick auf der unfertigen Leinwand.
        { t: 'stage', cast: [{ who: 'toreador', pose: 'nachdenken' }] }, R('Beim Gehen bleibt Romys letzter Blick auf der unfertigen Leinwand.')] }, // ERGÄNZT (Erzählzeile statt eigenem Motiv)
    ] },
    go('K04'),
  ] },
  K03: { id: 'K03', title: 'Stahl am Hafen', steps: [
    { t: 'stage', bg: 'bg-intro-jette-hafen', cast: [{ who: 'elisa', pose: 'druck' }, { who: 'stahl' }], chapter: null, caption: null, layers: D.hafen },
    L('stahl', '„Ich wollte bis nach der Übung warten. Du ziehst das heute aber ziemlich in die Länge.“'),
    L('elisa', '„Ich wollte hören, ob du gehst.“'),
    cut('hand-elisa-bandagen'),
    L('stahl', '„Nein.“'),
    cut(null),
    vorladung,
    { t: 'stage', cast: [{ who: 'elisa', pose: 'neutral' }, { who: 'stahl' }] },
    L('elisa', '„Musstest du da auch mal hin?“'),
    L('stahl', '„Nach Kleve nicht.“'),
    L('elisa', '„Ich mein zu Leuten, die einem nicht mal sagen, was sie von einem wollen.“'),
    L('stahl', '„Ja. Und ich hab am ersten Abend zu viel geredet.“'),
    { t: 'choice', id: 'k03', options: [
      { id: 'urteil', label: '„Würdest du mich hinschicken?“', intent: 'nachfragen', hint: 'Stahls ehrliches Urteil hören wollen.', steps: [
        L('stahl', '„Nicht heute.“'), L('stahl', '„Das ist kein Urteil über dich. Ich hätte nur gern Zeit, dich drauf vorzubereiten.“'), set('sucht_stahls_urteil')] },
      { id: 'ultio', label: '„Was hast du über Ultio gehört?“', intent: 'nachfragen', hint: 'Den Absender hinterfragen.', steps: [
        L('stahl', '„Zu viel über Leute, die behaupten, sie wüssten Bescheid. Wenn du einen Namen hörst, schau erst mal, wer ihn sagt.“'), set('hinterfragt_ultio')] },
    ] },
    go('K04'),
  ] },
};

const chapter1: NovelDef['scenes'] = {
  K04: { id: 'K04', title: 'Ankommen', steps: [
    { t: 'stage', bg: 'bg-richterhof-vorplatz', cut: null, cast: [], chapter: { label: 'Kapitel 1', title: 'Der Ruf des Richters', image: 'roman-kapitel-01' }, caption: null, layers: null },
    // Reise: Nachtzug nur bei Elisa. Mara: direkter Schnitt (kein Motiv), Romys Anreise bleibt außerhalb des Bildes.
    { t: 'if', cond: { hero: 'elisa' }, then: [
      { t: 'stage', bg: 'bg-reise-nachtzug', cast: [{ who: 'elisa', pose: 'neutral' }], caption: null },
      { t: 'if', cond: { flag: 'sucht_stahls_urteil' }, then: [{ t: 'stage', cast: [{ who: 'elisa', pose: 'beobachten' }] }, R('Im Nachtzug versucht Elisa, dieselbe Ruhe zu finden wie auf der Matte.')], // ERGÄNZT (Erzählzeile statt eigenem Motiv)
        else: [R('Nachtzug nach Kleve.')] }, // ERGÄNZT
    ] },
    { t: 'if', cond: { hero: 'mara', flag: 'vertraut_alaric' }, then: [{ t: 'stage', bg: 'bg-richterhof-vorplatz', cast: [{ who: 'mara', pose: 'neutral' }] }, R('Im Lieferwagen liegt der Umschlag neben Mara auf dem Sitz. Sie hält ihn nicht fest.')] }, // ERGÄNZT (kein Motiv für den Lieferwagen)
    { t: 'stage', bg: 'bg-richterhof-vorplatz', cast: [hero3('@hero'), hero3('@c1'), hero3('@c2')], caption: null, layers: D.vorplatz },
    L('toreador', '„Habt ihr auch so einen Brief?“'),
    L('elisa', '„Bei mir steht nur, bis wann ich hier sein muss.“'),
    L('mara', '„Zeig mal.“'),
    { t: 'stage', cast: [{ who: 'mara', pose: 'wachsam' }, hero3('toreador'), hero3('elisa')] },
    L('toreador', '„Okay. Ich dachte, ich hätte allein irgendwas falsch gemacht.“'),
    go('K05'),
  ] },
  K05: { id: 'K05', title: 'Beim Richter', steps: [
    // Nele hinter der Theke: Tresen und Telefon sind Sichtkante, keine Maske im Figurenbild.
    { t: 'stage', bg: 'bg-richterhof-pforte', cast: [{ who: 'nele', place: { x: 56, h: 92, b: -8 } }], caption: null, layers: D.pforte },
    L('nele', '„Sind Sie die drei für Frau Bosch?“'),
    L('toreador', '„Wahrscheinlich. Uns hat keiner gesagt, bei wem wir uns melden sollen.“'),
    cut('cam-pforte-telefon'),
    L('nele', '„Na gut. Ich ruf an. Bleiben Sie bitte hier, die Tür fällt sonst zu.“'),
    cut(null),
    { t: 'choice', id: 'k05-pforte', options: [
      { id: 'ausgang', label: '„Wo geht\'s raus?“', intent: 'gespraech', hint: 'Optional. Nele ist die Pförtnerin, sie kennt nur ihre Tür.', steps: [
        R('Nele zeigt den Weg zurück zum Vorplatz: dieselbe Tür, durch die ihr gekommen seid.'), set('saw_exit')] }, // ERGÄNZT (Skript hat hier keine Dialogzeile)
      { id: 'warten', label: 'Warten, bis jemand kommt', intent: 'ruhe', hint: 'Nichts fragen.', steps: [] },
    ] },
    { t: 'stage', cast: [{ who: 'elara', place: { x: 50, h: 94, b: -4 } }], caption: null },
    L('elara', '„Guten Abend. Entschuldigen Sie das Warten. Kommen Sie mit.“'),
    // Konstantin sitzt tatsächlich. Hand und Blick zur Tür wechseln erst an der jeweiligen Reaktion.
    { t: 'stage', bg: 'bg-richterhof-audienz', cast: KON('pose-konstantin-sitzt'), layers: D.audienz },
    { t: 'choice', id: 'k05', prompt: 'Vor dem Prinzen.', options: [ // ERGÄNZT (Überschrift)
      { id: 'anmelden', label: 'Sich anmelden', intent: 'anmelden', hint: 'Höflich, mit Namen.', steps: [
        L('@hero', '„Mein Name ist {spielfigur.name}.“'), cast(...KON('pose-konstantin-bittet-zu-sitzen')), L('konstantin', '„Danke. Setzen Sie sich ruhig.“'), { t: 'set', var: { approach: 'anmelden' } }] },
      { id: 'nachfragen', label: 'Nachfragen, wozu ihr hier seid', intent: 'nachfragen', hint: 'Direkt, mit dem Risiko, abgewiesen zu werden.', steps: [
        L('@hero', '„Wofür wurden wir herbestellt?“'), L('konstantin', '„Das kann ich Ihnen heute noch nicht sagen.“'),
        L('@hero', '„Können Sie nicht, oder wollen Sie nicht?“'), cast(...KON('pose-konstantin-blick-tuer')), L('konstantin', '„Frau Bosch spricht später mit Ihnen darüber.“'), { t: 'set', var: { approach: 'nachfragen' } }] },
      { id: 'zuhoeren', label: 'Erst zuhören', intent: 'zuhoeren', hint: 'Nichts sagen, beobachten.', steps: [
        R('Elara hält ihm die Mappe hin. Er braucht sie nicht, um alle drei Namen auszusprechen.'), { t: 'set', var: { approach: 'zuhoeren' } }] }, // Regiezeile des Skripts als Erzählzeile
    ] },
    // Optionales Nachhaken aus den Herkunftswahlen (Spiellogik K01/K03 → K05).
    { t: 'choice', id: 'k05-nachhaken', cond: { flag: 'misstraut_befehl' }, options: [
      { id: 'ausgang', label: 'Fragen, ob ihr den Richterhof wieder frei verlassen dürft', intent: 'nachfragen', hint: 'Maras Misstrauen aus dem Wald.', steps: [L('konstantin', '„Der Vorplatz ist dort, wo Sie hergekommen sind.“')] },
      { id: 'still', label: 'Nichts weiter sagen', intent: 'ruhe', steps: [] },
    ] },
    { t: 'choice', id: 'k05-absender', cond: { flag: 'hinterfragt_ultio' }, options: [
      { id: 'absender', label: 'Fragen, wer den Auftrag genau erteilt hat', intent: 'nachfragen', hint: 'Stahls Rat: erst schauen, wer einen Namen sagt.', steps: [L('konstantin', '„Das Schreiben kam vom Justikariat. Was hier geschieht, läuft über Frau Bosch.“')] },
      { id: 'still', label: 'Nichts weiter sagen', intent: 'ruhe', steps: [] },
    ] },
    cast(...KON('pose-konstantin-blick-tuer')),
    L('konstantin', '„Herr Gruber und Herr Vance warten noch nebenan. Morgen übernimmt Vance.“'),
    go('K06'),
  ] },
  K06: { id: 'K06', title: 'Wer steht eigentlich auf unserer Seite?', steps: [
    // Rhino schaut hinter der Tür hervor: Die Türkante ist Sichtkante und verdeckt ihn teilweise.
    { t: 'stage', bg: 'bg-richterhof-nebenraum', cast: [{ who: 'elara', place: { x: 20, h: 92, b: 0 } }, { who: 'rhino', pose: 'pose-rhino-haelt-tuer', place: { x: 78, h: 88, b: -4 } }], layers: D.tuer },
    L('elara', '„Herr Gruber?“'),
    L('rhino', '„Ich dachte, die Vorstellung wäre vor einer Stunde gewesen.“'),
    L('elara', '„Jetzt sind sie da.“'),
    cast({ who: 'elara', place: { x: 20, h: 92, b: 0 } }, { who: 'rhino', pose: 'pose-rhino-geht', place: { x: 80, h: 92, b: -2 } }),
    L('rhino', '„Gut. Dann bis morgen.“'),
    { t: 'stage', cast: [hero3('@hero'), { who: 'silas', pose: 'pose-silas-hoert', place: { x: 64, h: 94, b: -4 } }], fx: 'flicker', layers: D.tuer },
    L('toreador', '„Muss man den kennen?“'),
    L('silas', '„Er ist der Sheriff.“'),
    L('toreador', '„Und Sie?“'),
    L('silas', '„Vance. Nehmen Sie morgen Sachen mit, in denen Sie sich bewegen können.“'),
    { t: 'stage', fx: null },
    go('K07'),
  ] },
  K07: { id: 'K07', title: 'Schlüssel und Türen', steps: [
    // Schäfer hebt die Schlüssel, dann legt er sie ab. Das Blau gehört zum Ring.
    { t: 'stage', bg: 'bg-kaserne-flur', cast: [{ who: 'schaefer', pose: 'pose-schaefer-haelt-schluessel', place: { x: 60, h: 90, b: -4 } }], layers: D.flur, prop: null },
    cut('hand-schaefer-schluessel'),
    L('schaefer', '„Der klemmende ist meiner. Nicht den mitnehmen.“'),
    cut(null),
    L('elisa', '„Können wir von innen abschließen?“'),
    L('schaefer', '„Ja. Haben vor Ihnen auch alle gefragt.“'),
    { t: 'stage', cast: [{ who: 'schaefer', pose: 'pose-schaefer-legt-schluessel', place: { x: 60, h: 90, b: -4 } }], layers: D.flurSchluessel },
    L('mara', '„Wer denn?“'),
    { t: 'stage', cast: [{ who: 'schaefer', pose: 'pose-schaefer-zeigt', place: { x: 62, h: 94, b: -3 } }] },
    L('schaefer', '„Ich bin noch eine halbe Stunde unten. Falls bei Ihnen was nicht geht.“'),
    { t: 'choice', id: 'k07', options: [
      { id: 'gitter', label: 'Nach dem Gitterfenster fragen', intent: 'nachfragen', hint: 'Optional. Ein Detail, kein Beweis.', steps: [L('schaefer', '„Das bleibt dran.“')] },
      { id: 'schluessel', label: 'Einen Schlüssel nehmen (nicht den mit dem blauen Ring)', intent: 'weiter', hint: 'Auch direkt am Schlüsselbund in der Szene.', hotspot: { box: [30, 66, 12, 26], label: 'Schlüsselbund' }, steps: [] },
    ] },
    go('K08'),
  ] },
  K08: { id: 'K08', title: 'Ein Raum, der zu ordentlich ist', steps: [
    { t: 'stage', bg: 'bg-kaserne-uebungsraum', cast: [{ who: 'silas', pose: 'pose-silas-zeigt', place: { x: 80, h: 92, b: -3 } }], layers: D.uebung },
    L('silas', '„Sagen Sie mir, was Sie hier als Erstes notieren würden.“'),
    L('mara', '„Ob Sie wollen, dass wir den Hocker sehen.“'),
    L('silas', '„Ich will wissen, was Sie sehen. Das ist nicht dasselbe.“'),
    { t: 'choice', id: 'k08-absicht', cond: { hero: 'toreador', flag: 'zweck_berlin' }, options: [
      { id: 'absicht', label: '„Was wollten Sie uns hier eigentlich zeigen?“', intent: 'nachfragen', hint: 'Erst nach der Absicht fragen, wie in Berlin.', steps: [L('silas', '„Das weiß ich erst, wenn Sie mir zeigen, worauf Sie geachtet haben.“')] },
      { id: 'hinsehen', label: 'Gleich hinsehen', intent: 'weiter', steps: [] },
    ] },
    // Silas kniet neben der Spur, sobald sie gefunden ist. Hocker und Boden sind zwei getrennte, würfelfreie Ziele.
    { t: 'examine', id: 'raum', bg: 'bg-kaserne-uebungsraum', layers: D.uebung,
      cast: [{ who: 'silas', pose: 'pose-silas-zeigt', place: { x: 82, h: 90, b: -3 }, cond: { notFlag: 'basic_clue' } }, { who: 'silas', pose: 'pose-silas-kniet', place: { x: 82, h: 64, b: 2 }, cond: { flag: 'basic_clue' } }], prompt: 'Betrachte den Raum. Die Grundspur ist ohne Probe erreichbar; Werkzeug, Sinne oder ein Wurf können ein Zusatzdetail freilegen.', // ERGÄNZT (Bedienhinweis)
      spots: [
        { id: 'hocker', label: 'Hocker näher ansehen', intent: 'untersuchen', hint: 'Die naheliegende Stelle. Keine Probe.', box: [32, 68, 21, 26], crop: [26, 60, 32, 40], zoom: 'shot-hocker-tief', steps: [] },
        { id: 'boden', label: 'Boden daneben prüfen', intent: 'untersuchen', hint: 'Randdetail. Keine Probe, immer erreichbar.', box: [54, 83, 18, 12], crop: [46, 74, 32, 26], zoom: 'cut-staub-rechteck', steps: [
          set('basic_clue'),
          { t: 'journal', entry: { id: 'k08-grundspur', kind: 'spur', title: 'Grundspur: Rechteck im Staub', text: 'Direkt neben dem umgedrehten Hocker liegt auf dem staubigen Boden ein fast sauberes Rechteck.' } }] },
        { id: 'auspex', label: 'Sinne schärfen (Auspex 1)', intent: 'untersuchen', hint: 'Nur mit Auspex im Novel-Bogen. Stufe 1 kostet nach V20 nichts. Zeigt eine Nahansicht, keine Regelinfo.', box: [64, 63, 28, 15], crop: [52, 60, 44, 36],
          cond: { discipline: { name: 'Auspex', min: 1 }, flag: 'basic_clue', notFlag: 'detail_clue' }, steps: [{ t: 'set', var: { detail_via: 'auspex' } }, { t: 'goto', scene: 'K08D' }] },
        { id: 'lupe', label: 'Mit der Lupe an die Kante des Rechtecks', intent: 'untersuchen', hint: 'Lupe aus dem Novel-Inventar. Schaltet die Detailansicht frei, keine Probe.', box: [54, 83, 9, 12], crop: [53, 82, 14, 12],
          cond: { item: 'lupe', flag: 'basic_clue', notFlag: 'detail_clue' }, steps: [{ t: 'set', var: { detail_via: 'lupe' } }, { t: 'goto', scene: 'K08D' }] },
      ],
      checks: [{
        id: 'detail', label: 'Detail untersuchen', pool: { attr: 'Wahrnehmung', ability: 'Aufmerksamkeit' }, difficulty: 7, cards: ['notizstreifen'],
        cond: { flag: 'basic_clue', notFlag: ['detail_clue', 'detail_fehlwurf'] },
        risk: 'Probe. Ein Fehlschlag kostet nur das Zusatzdetail. Die Grundspur bleibt im Notizbuch, kein Schaden.',
        onSuccess: [{ t: 'set', var: { detail_via: 'wurf' } }, { t: 'goto', scene: 'K08D' }],
        onFailure: [set('detail_fehlwurf'), L('silas', '„Streichen Sie den letzten Satz. Bis dahin stimmt\'s.“'),
          { t: 'journal', entry: { id: 'k08-arbeitsweise', kind: 'arbeitsweise', title: 'Arbeitsweise', text: 'Nur notieren, was belegt ist. Bis zur Grundspur stimmt der Befund.' } }],
      }],
      leave: { label: 'Silas den Befund nennen', cond: { flag: 'basic_clue' } } },
    { t: 'stage', cast: [{ who: 'silas', pose: 'pose-silas-kniet', place: { x: 82, h: 64, b: 2 } }] },
    go('K09'),
  ] },
  /** Zusatzdetail: Figurenvariante, kein anderer Tatort. Erreichbar per Wurf, Lupe (Elisa) oder Auspex (Romy). */
  K08D: { id: 'K08D', title: 'Ein Raum, der zu ordentlich ist', steps: [
    set('detail_clue'),
    { t: 'stage', cast: [{ who: '@hero', pose: 'neutral' }, { who: 'silas', pose: 'pose-silas-kniet', place: { x: 78, h: 64, b: 2 } }] },
    { t: 'if', cond: { hero: 'mara' }, then: [L('mara', '„Hier ist der Staub anders aufgewirbelt. Nicht da, wo der Hocker liegt.“'), L('silas', '„Zeigen.“'),
      { t: 'journal', entry: { id: 'k08-detail', kind: 'spur', title: 'Zusatzdetail: aufgewirbelter Staub', text: 'Der Staub ist anders aufgewirbelt, nicht da, wo der Hocker liegt.' } }] },
    { t: 'if', cond: { hero: 'toreador' }, then: [L('toreador', '„Ich hab erst ganz automatisch auf den Hocker gesehen. Genau da fällt das Licht hin.“'), L('silas', '„Und wenn Sie daneben schauen?“'),
      { t: 'journal', entry: { id: 'k08-detail', kind: 'spur', title: 'Zusatzdetail: Blickführung', text: 'Das Licht fällt genau auf den Hocker. Der Raum lenkt den Blick weg vom Rechteck.' } }] },
    { t: 'if', cond: { hero: 'elisa' }, then: [L('elisa', '„Wenn der Hocker da stand, sollte der Abdruck darunter sein. Also ist eins davon später dazugekommen.“'), L('silas', '„Eins davon, ja. Mehr können Sie noch nicht belegen.“'),
      { t: 'journal', entry: { id: 'k08-detail', kind: 'spur', title: 'Zusatzdetail: Reihenfolge', text: 'Hocker und Abdruck passen nicht zusammen. Eins davon ist später dazugekommen.' } }] },
    { t: 'journal', entry: { id: 'k08-arbeitsweise', kind: 'arbeitsweise', title: 'Arbeitsweise', text: 'Silas lässt den Befund selbst eintragen. Erst zeigen, dann behaupten.' } },
    go('K09'),
  ] },
  K09: { id: 'K09', title: 'Eine Minute ohne Vance', steps: [
    { t: 'stage', bg: 'bg-kaserne-uebungsraum', cast: [{ who: 'silas', near: true }], caption: null, layers: D.uebung },
    { t: 'choice', id: 'k09-uebung', prompt: 'Vance testet eure Deckung. Eine Übung, ein Versuch.', options: [ // ERGÄNZT (Überschrift)
      { id: 'ausweichen', label: 'Ausweichen', intent: 'probe', hint: 'Probe Geschick + Sportlichkeit. Risiko: 1 Stufe Wuchtschaden im Novel-Bogen.', steps: [
        { t: 'check', spec: { id: 'deckung', label: 'Ausweichen', pool: { attr: 'Geschick', ability: 'Sportlichkeit' }, difficulty: 6,
          risk: 'Probe. Bei einem Fehlschlag 1 Stufe Wuchtschaden im Novel-Bogen (nicht im Hauptbogen).',
          onSuccess: [R('Kein Treffer.')], // ERGÄNZT
          onFailure: [{ t: 'vitals', op: 'damage-bashing', once: 'k09-uebung' }, R('Übungstreffer: 1 Stufe Wuchtschaden im Novel-Bogen.')] } }] }, // ERGÄNZT
      { id: 'abstand', label: 'Auf Abstand bleiben', intent: 'ruhe', hint: 'Keine Probe, kein Risiko.', steps: [] },
    ] },
    { t: 'stage', bg: 'bg-kaserne-aufenthalt', cast: [hero3('@hero'), hero3('@c1'), hero3('@c2')], caption: null, layers: D.aufenthalt },
    L('toreador', '„Ich hab überhaupt nicht gemerkt, dass er hinter mir stand.“'),
    L('elisa', '„Bei der Tür?“'),
    L('toreador', '„Nein. Da hab ich\'s noch gemerkt. Danach.“'),
    L('mara', '„Du hast gerade zu mir geschaut.“'),
    L('toreador', '„Na super. Dann warst du\'s wenigstens.“'),
    { t: 'choice', id: 'k09-erholung', cond: { damaged: true }, prompt: 'Die Schulter pocht noch.', options: [ // ERGÄNZT (Überschrift)
      { id: 'blut', label: 'Einen Blutpunkt ausgeben, um den Übungsschaden zu heilen', intent: 'ruhe', hint: 'V20: 1 Blut heilt 1 Stufe Normalschaden. Einmalig in diesem Kapitel, keine Vollheilung.', steps: [{ t: 'vitals', op: 'heal-blood', once: 'k09-erholung' }] },
      { id: 'lassen', label: 'So lassen', intent: 'ruhe', steps: [] },
    ] },
    { t: 'choice', id: 'k09', prompt: 'Bei wem bleibst du?', options: [ // ERGÄNZT (Überschrift)
      { id: 'mara', label: 'Bei Mara bleiben', intent: 'gespraech', cond: { hero: ['toreador', 'elisa'] }, steps: [{ t: 'set', var: { companion: 'mara' } }, L('mara', '„Bleib ruhig. Ich will nur grad nicht reden.“')] },
      { id: 'toreador', label: 'Bei Romy bleiben', intent: 'gespraech', cond: { hero: ['mara', 'elisa'] }, steps: [{ t: 'set', var: { companion: 'toreador' } }, L('toreador', '„Kannst du das große Licht ausmachen? Die kleine reicht.“')] },
      { id: 'elisa', label: 'Bei Elisa bleiben', intent: 'gespraech', cond: { hero: ['mara', 'toreador'] }, steps: [{ t: 'set', var: { companion: 'elisa' } }, L('elisa', '„Wenn ich nach links gegangen wäre, wärst du mit?“'),
        { t: 'choice', id: 'k09-elisa', options: [{ id: 'ja', label: '„Ja.“', intent: 'gespraech', steps: [] }, { id: 'nein', label: '„Nein.“', intent: 'gespraech', steps: [] }] }, // ERGÄNZT (Antwortknöpfe)
        L('elisa', '„Gut, dass ich das jetzt weiß.“')] },
      { id: 'ruhe', label: 'Den anderen etwas Ruhe lassen', intent: 'ruhe', steps: [{ t: 'set', var: { companion: 'none' } }] },
    ] },
    go('K10'),
  ] },
  K10: { id: 'K10', title: 'Rückruf', steps: [
    { t: 'stage', bg: 'bg-kaserne-aufenthalt', cast: [hero3('@hero'), { who: 'rhino', pose: 'pose-rhino-tuerblick', place: { x: 80, h: 84, b: -6 } }], layers: D.tuer },
    L('rhino', '„Sachen an. Wir müssen zurück.“'),
    L('toreador', '„Jetzt? Wir sind gerade erst fertig.“'),
    L('rhino', '„Ja, jetzt. Fragen Sie Bosch, ich weiß nicht mehr als Sie.“'),
    { t: 'if', cond: { flag: 'saw_exit' }, then: [
      { t: 'stage', bg: 'bg-richterhof-pforte', cast: [{ who: 'nele', place: { x: 56, h: 92, b: -8 } }], layers: D.pforteBecher }, R('Dieselbe Pfortentür zum Vorplatz. Nele stellt nur einen Becher ab.')] }, // Regie des Skripts als Erzählzeile
    { t: 'stage', bg: 'bg-richterhof-nebenraum', cast: [hero3('@hero')], caption: null, layers: null },
    { t: 'if', cond: { var: { companion: 'mara' } }, then: [{ t: 'stage', cast: [hero3('@hero'), hero3('mara')] }, L('mara', '„Er hat uns nicht mal gesagt, dass wir uns beeilen sollen.“'), L('@hero', '„Er hat nicht gewartet, bis ich die Jacke zuhatte.“')] },
    { t: 'if', cond: { var: { companion: 'toreador' } }, then: [{ t: 'stage', cast: [hero3('@hero'), hero3('toreador')] }, L('toreador', '„Kannst du morgen noch mal mit mir in den Übungsraum?“'), L('@hero', '„Morgen? Klar. Wenn wir hier irgendwann rauskommen.“')] },
    { t: 'if', cond: { var: { companion: 'elisa' } }, then: [{ t: 'stage', cast: [hero3('@hero'), hero3('elisa')] }, L('elisa', '„Warte, dein Ärmel.“'), L('elisa', '„So. Ich hör sie schon.“')] },
    cut('cut-tuer-lichtkante'),
    R('Einmal Surren im Flur.'),
    { t: 'stage', cut: null, cast: [hero3('@hero'), { who: 'elara' }], caption: null },
    go('K11'),
  ] },
  K11: { id: 'K11', title: 'Das Foto bleibt zuerst umgedreht', steps: [
    // Elara sitzt hinter dem Tisch, das Foto liegt mit der Rückseite nach oben vor ihr.
    { t: 'stage', bg: 'bg-elara-auftrag', cast: [{ who: 'elara', pose: 'pose-elara-sitzt-mappe', place: { x: 56, h: 74, b: 8 } }], prop: 'akte', caption: null, layers: D.elara },
    L('elara', '„Heute Abend, im Forstgarten. Es gab einen Angriff.“'),
    L('elisa', '„Wissen Sie, von wem?“'),
    L('elara', '„Wir haben einen Namen.“'),
    L('mara', '„Woher?“'),
    L('elara', '„Ein Zeuge. Er hat ausgesagt.“'),
    // pose-elara-foto-verdeckt bewusst nicht: Das Foto liegt schon als eigenes, anklickbares Objekt auf dem Tisch (kein doppeltes Foto).
    L('elara', '„Lesen Sie selbst. Ich hab die Stelle markiert.“'),
    L('toreador', '„Ist der Zeuge noch da?“'),
    L('elara', '„Der Kontakt läuft über Jansen. Suchen Sie den Zeugen nicht auf, bevor Sie mit Jansen gesprochen haben.“'),
    { t: 'reveal', asset: 'lukas-steckbrief', name: 'Lukas Weber', hotspot: { box: [26, 64, 12, 22], label: 'Foto umdrehen' } },
    { t: 'stage', cast: [{ who: 'elara', pose: 'pose-elara-weist', place: { x: 56, h: 76, b: 8 } }] },
    L('elara', '„Lukas Weber.“'),
    { t: 'choice', id: 'k11', prompt: 'Womit fängst du an?', options: [ // ERGÄNZT (Überschrift)
      { id: 'statement', label: '„Ich will wissen, was der Zeuge selber gesehen hat.“', intent: 'entscheidung', hint: 'Erstes Vorhaben: die Aussage prüfen.', steps: [
        L('elara', '„Dann fangen Sie mit seiner Aussage an. Das andere Blatt ist unsere Zusammenfassung.“'), { t: 'set', var: { lead: 'statement' } },
        { t: 'journal', entry: { id: 'k11-vorhaben', kind: 'vorhaben', title: 'Startvorhaben: Aussage prüfen', text: 'Journal: Zeugenaussage zuerst. Kein zusätzlicher Kontakt hergestellt.' } }] },
      { id: 'dossier', label: '„Zeigen Sie mir zuerst, was Sie über Weber wissen.“', intent: 'entscheidung', hint: 'Erstes Vorhaben: die Angaben zu Lukas prüfen.', steps: [
        L('elara', '„Hier ist sein Steckbrief. Mehr Gewissheit will ich Ihnen nicht vorspielen.“'), { t: 'set', var: { lead: 'dossier' } },
        { t: 'journal', entry: { id: 'k11-vorhaben', kind: 'vorhaben', title: 'Startvorhaben: Angaben zu Lukas prüfen', text: 'Journal: Steckbrief zuerst.' } }] },
      { id: 'contact', label: '„Wie erreichen wir Jansen?“', intent: 'entscheidung', hint: 'Erstes Vorhaben: den Kontakt vorbereiten.', steps: [
        L('elara', '„Der Vermerk liegt dabei. Benutzen Sie erst den Kontakt, nicht seinen Namen beim Empfang.“'), { t: 'set', var: { lead: 'contact' } },
        { t: 'journal', entry: { id: 'k11-vorhaben', kind: 'vorhaben', title: 'Startvorhaben: Kontakt vorbereiten', text: 'Journal: Kontaktvermerk zuerst.' } }] },
    ] },
    L('mara', '„Und wenn die Aussage nicht stimmt?“'),
    L('elara', '„Dann kommen Sie mit etwas zurück, das ich prüfen kann.“'),
    { t: 'reward', key: 'kapitel-1-abschluss', xp: 1, label: 'Kapitel 1 abgeschlossen (Novel-EP)' },
    { t: 'end', title: 'Ende von Kapitel 1', text: 'Dein erstes Vorhaben steht im Notizbuch. Kapitel 2 beginnt dort. Novel-EP bleiben in diesem Spielstand, nichts geht in die Hauptkampagne.' }, // ERGÄNZT (Abschlusskarte)
  ] },
};

export const LUKAS_WEBER: NovelDef = {
  id: 'lukas-weber', title: 'Die Jagd nach Lukas Weber', chapterId: 'k1',
  speakers: {
    stimme: { name: 'Stimme' },
    hardenberg: { name: 'Hardenberg', portrait: 'hardenberg-portraet' },
    alaric: { name: 'Alaric', sprite: 'npc-alaric' },
    vivienne: { name: 'Vivienne', sprite: 'npc-vivienne' },
    stahl: { name: 'Stahl', sprite: 'npc-stahl' },
    nele: { name: 'Nele Brink', sprite: 'npc-nele' },
    elara: { name: 'Elara Bosch', sprite: 'elara-buehne' },
    konstantin: { name: 'Konstantin von Straeten', sprite: 'konstantin-buehne' },
    rhino: { name: 'Rhino Gruber', sprite: 'rhino-buehne' },
    silas: { name: 'Silas Vance', sprite: 'silas-buehne' },
    schaefer: { name: 'Schäfer', sprite: 'schaefer-buehne' },
  },
  heroes: HEROES,
  items: {
    vorladung: { id: 'vorladung', title: 'ULTIO-Vorladung', text: 'Versiegeltes Schreiben: Kleve, Ultio, Frist. Journalgegenstand ohne Würfelbonus.', kind: 'journal' },
    lupe: { id: 'lupe', title: 'Lupe', text: 'Novel-Startinventar (Elisa). Erkennt materielle Details; in K08 schaltet sie die Detailansicht frei. Kein Würfelbonus.', kind: 'tool' },
    notizstreifen: { id: 'notizstreifen', title: 'Übungskarte „Notizstreifen“', text: 'Nur in diesem Kapitel gültig.', kind: 'card' },
  },
  cards: {
    notizstreifen: { id: 'notizstreifen', title: 'Notizstreifen', trigger: 'Optionaler Detailwurf in K08 („Detail untersuchen“)', effect: '+1 Würfel', consumption: 'Einmal. Verbraucht erst mit dem bestätigten Wurf, nicht beim Ansehen.', window: 'K08 · vor dem Wurf', bonusDice: 1, charges: 1 },
  },
  scenes: { ...intro, ...origins, ...chapter1 },
  start: 'I01',
  gatedAssets: ['lukas-steckbrief'],
};
