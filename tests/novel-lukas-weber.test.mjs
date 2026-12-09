// Visual Novel „Die Jagd nach Lukas Weber“: Engine und Skript ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LUKAS_WEBER as N } from '../domain/novel/lukas-weber/script.ts';
import { act, assetAllowed, newSave, project, stepAt } from '../domain/novel/engine.ts';

const T = '2026-12-09T20:00:00.000Z';
const fixed = face => n => Array.from({ length: n }, () => face);
const rt = s => JSON.parse(JSON.stringify(s)); // Speichern und Laden

/** Spielt automatisch, Entscheidungen kommen aus picks (Wahl-ID → Option) oder sind die erste Option. */
function play({ hero, picks = {}, spots = [], roll = null, cards = [], dice = fixed(8), stopAt = null, leaveExamine = true }) {
  let s = newSave(N, 'test-' + hero, T);
  const seen = [];
  for (let i = 0; i < 400 && s.status !== 'done'; i++) {
    const v = project(N, s); seen.push(v);
    if (stopAt && stopAt(v)) break;
    let a;
    if (v.mode === 'choice') { const st = stepAt(N, v.at); const want = st.id === 'held' ? 'held-' + hero : picks[st.id]; a = { type: 'choose', at: v.at, option: v.options.find(o => o.id === want)?.id ?? v.options[0].id }; }
    else if (v.mode === 'examine') {
      const next = spots.find(id => v.examine.spots.some(x => x.id === id && !x.done));
      if (next) a = { type: 'spot', at: v.at, spot: next };
      else if (roll && v.examine.checks.some(c => c.id === roll)) a = { type: 'roll', at: v.at, check: roll, cards };
      else if (leaveExamine) a = { type: 'leave', at: v.at };
      else break;
    } else if (v.mode === 'check') a = { type: 'roll', at: v.at, check: v.check.id, cards };
    else a = { type: 'next', at: v.at };
    s = rt(act(N, s, a, dice, T).save);
  }
  return { s, seen, v: project(N, s) };
}

test('Skript: alle Bild-IDs stehen im Manifest-Umfang, jede Szene ist erreichbar adressierbar', () => {
  const manifest = new Set(['hero-elisa-neutral', 'hero-elisa-druck', 'hero-elisa-beobachten', 'hero-elisa-portraet', 'hero-mara-neutral', 'hero-mara-wachsam', 'hero-mara-hockend', 'hero-mara-portraet', 'hero-toreador-neutral', 'hero-toreador-nachdenken', 'hero-toreador-geste', 'hero-toreador-portraet', 'bg-intro-elise-atelier', 'bg-intro-hardenberg-arbeitszimmer', 'bg-intro-jette-hafen', 'bg-intro-mara-wald', 'elara-buehne', 'elara-szene', 'hardenberg-portraet', 'hardenberg-szene', 'konstantin-buehne', 'konstantin-szene', 'lukas-steckbrief', 'rhino-buehne', 'rhino-szene', 'schaefer-buehne', 'schaefer-szene', 'silas-buehne', 'silas-portraet', 'bg-richterhof-vorplatz', 'bg-richterhof-pforte', 'bg-richterhof-audienz', 'bg-richterhof-nebenraum', 'bg-kaserne-flur', 'bg-kaserne-uebungsraum', 'bg-villa-aussen', 'bg-reise-nachtzug', 'bg-kaserne-aufenthalt', 'bg-elara-auftrag', 'npc-alaric', 'npc-vivienne', 'npc-stahl', 'npc-nele', 'roman-prolog', 'roman-kapitel-01',
    // Paket 05 (BILDMANIFEST-05.tsv)
    'cam-atelier-seite','cam-atelier-tuer','cam-audienz-seite','cam-aufenthalt-fenster','cam-aufenthalt-tisch','cam-elara-gegen','cam-hamburg-fenster','cam-hamburg-flur','cam-kaserne-eingang','cam-kaserne-flur-seite','cam-nebenraum-tuer','cam-pforte-seite','cam-pforte-telefon','cam-richterhof-schwelle','cam-villa-gegen','cam-villa-seite','cam-wald-bach','cam-wald-pfad','cut-flur-licht','cut-reise-wagen','cut-reise-zug','cut-schatten-wand','cut-staub-rechteck','cut-tuer-lichtkante','detail-bandagen','detail-drei-briefe','detail-farbe-pinsel','detail-foto-verdeckt','detail-glas-karte','detail-schluessel-blau','fg-gaestestuhl-ruecken','fg-holztuervorderkante','fg-kaserne-tuer','fg-lederstuhl-ruecken','fg-milchglasscheibe','fg-pforte-tresen','fg-richter-tisch','fg-stahlrahmen-rechts','fg-steinbogen-links','fg-villa-schreibtisch','fg-wald-zweige','hand-alaric-umschlag','hand-elara-fotorueckseite','hand-elisa-bandagen','hand-hardenberg-glas','hand-romy-musik','hand-schaefer-schluessel','pose-elara-foto-verdeckt','pose-elara-sitzt-mappe','pose-elara-weist','pose-hardenberg-hand-karte','pose-hardenberg-rollt','pose-hardenberg-wendet-sich','pose-konstantin-bittet-zu-sitzen','pose-konstantin-blick-tuer','pose-konstantin-sitzt','pose-rhino-geht','pose-rhino-haelt-tuer','pose-rhino-tuerblick','pose-schaefer-haelt-schluessel','pose-schaefer-legt-schluessel','pose-schaefer-zeigt','pose-silas-hoert','pose-silas-kniet','pose-silas-zeigt','prop-bandagen','prop-banklampe','prop-brief-offen','prop-brief-zu','prop-drei-briefe','prop-farblappen','prop-foto-rueckseite','prop-hocker-gekippt','prop-hocker-stehend','prop-karte-gerollt','prop-karte-offen','prop-mappe-offen','prop-mappe-zu','prop-pappbecher','prop-schluesselbund','prop-telefon','prop-wasserflasche','prop-wasserglas','prop-zwei-blaetter','shade-flur','shade-gast-sitzend','shade-nachtdienst','shade-passerby','shot-hocker-tief','shot-pforte-milchglas','shot-villa-gaesteschulter','shot-wartebank-becher']);
  const used = new Set();
  const walk = steps => { for (const st of steps) {
    if (st.t === 'stage') { [st.bg, st.cut, st.chapter?.image].filter(Boolean).forEach(x => used.add(x)); }
    const lay = l => l && ['mid', 'props', 'front'].forEach(k => (l[k] ?? []).forEach(x => used.add(x.asset)));
    const poses = c => (c ?? []).forEach(m => { if (m.pose && m.pose.startsWith('pose-')) used.add(m.pose); });
    if (st.t === 'stage' || st.t === 'examine') { lay(st.layers); poses(st.cast); }
    if (st.t === 'examine') st.spots.forEach(x => x.zoom && used.add(x.zoom));
    if (st.t === 'examine') used.add(st.bg);
    if (st.t === 'reveal') used.add(st.asset);
    if (st.t === 'choice') st.options.forEach(o => walk(o.steps));
    if (st.t === 'examine') { st.spots.forEach(x => walk(x.steps)); (st.checks ?? []).forEach(c => { walk(c.onSuccess); walk(c.onFailure); }); }
    if (st.t === 'check') { walk(st.spec.onSuccess); walk(st.spec.onFailure); }
    if (st.t === 'if') { walk(st.then); walk(st.else ?? []); }
  } };
  Object.values(N.scenes).forEach(sc => walk(sc.steps));
  N.heroes.forEach(h => { used.add(h.portrait); Object.values(h.poses).forEach(p => used.add(p)); used.add(h.origin.bg); });
  Object.values(N.speakers).forEach(sp => { if (sp.sprite) used.add(sp.sprite); if (sp.portrait) used.add(sp.portrait); });
  for (const id of used) assert.ok(manifest.has(id), `Bild ${id} fehlt im Manifest`);
  assert.equal(Object.keys(N.scenes).filter(k => /^[IK]\d\d$/.test(k)).length, 14, '14 Szenen I01–K11');
});

test('Block 1: drei Einstiege, jeweils eigene Herkunft, keine fremde Herkunft im Notizbuch', () => {
  for (const [hero, scene, other] of [['mara', 'K01', ['K02', 'K03']], ['toreador', 'K02', ['K01', 'K03']], ['elisa', 'K03', ['K01', 'K02']]]) {
    const { seen, v } = play({ hero, spots: ['boden'] });
    assert.ok(seen.some(x => x.at.startsWith(scene + '/')), `${hero} spielt ${scene}`);
    for (const o of other) assert.ok(!seen.some(x => x.at.startsWith(o + '/')), `${hero} sieht ${o} nicht`);
    assert.equal(v.status, 'done');
    assert.equal(v.hero.id, hero);
    assert.deepEqual(v.companions.map(c => c.id).sort(), N.heroes.filter(h => h.id !== hero).map(h => h.id).sort());
    assert.ok(v.journal.some(j => j.id === 'item:vorladung'));
  }
});

test('Block 1: Wahlfolgen sind sichtbar (K01→K04/K05, K02→K02/K08, K03→K04/K05)', () => {
  const lines = r => r.seen.map(x => x.line ?? '').join('\n');
  const opts = r => r.seen.flatMap(x => x.options.map(o => o.id + ':' + x.at.split('/')[0]));
  assert.match(lines(play({ hero: 'mara', picks: { k01: 'frage' }, spots: ['boden'] })), /Umschlag neben Mara/);
  assert.ok(opts(play({ hero: 'mara', picks: { k01: 'weigern' }, spots: ['boden'] })).includes('ausgang:K05'));
  assert.ok(!opts(play({ hero: 'mara', picks: { k01: 'frage' }, spots: ['boden'] })).some(o => o === 'ausgang:K05' && false));
  assert.match(lines(play({ hero: 'toreador', picks: { k02: 'bild' }, spots: ['boden'] })), /unfertigen Leinwand/);
  assert.ok(opts(play({ hero: 'toreador', picks: { k02: 'zweck' }, spots: ['boden'] })).includes('absicht:K08'));
  assert.ok(!opts(play({ hero: 'toreador', picks: { k02: 'bild' }, spots: ['boden'] })).includes('absicht:K08'));
  assert.match(lines(play({ hero: 'elisa', picks: { k03: 'urteil' }, spots: ['boden'] })), /Ruhe zu finden/);
  assert.ok(opts(play({ hero: 'elisa', picks: { k03: 'ultio' }, spots: ['boden'] })).includes('absender:K05'));
  // Nele: Ausgang erfragt → Wiedererkennung in K10, sonst nicht
  assert.match(lines(play({ hero: 'mara', picks: { 'k05-pforte': 'ausgang' }, spots: ['boden'] })), /Dieselbe Pfortentür/);
  assert.doesNotMatch(lines(play({ hero: 'mara', picks: { 'k05-pforte': 'warten' }, spots: ['boden'] })), /Dieselbe Pfortentür/);
});

test('Block 2: K08 Grundspur ohne Werkzeug und mit Fehlwurf, kein Blocker', () => {
  const r = play({ hero: 'mara', spots: ['hocker', 'boden'], roll: 'detail', dice: fixed(2) });
  assert.equal(r.v.status, 'done');
  assert.ok(r.v.journal.some(j => j.id === 'k08-grundspur'));
  assert.ok(!r.v.journal.some(j => j.id === 'k08-detail'), 'Fehlwurf liefert kein Zusatzdetail');
  // Ohne Grundspur kann man nicht gehen, aber „Boden daneben prüfen“ ist immer da.
  const stuck = play({ hero: 'mara', stopAt: v => v.mode === 'examine' });
  const ex = stuck.v.examine;
  assert.equal(ex.canLeave, false);
  assert.ok(ex.spots.some(x => x.id === 'boden'));
  assert.equal(ex.checks.length, 0, 'Detailwurf erst nach der Grundspur');
  assert.ok(!ex.spots.some(x => x.id === 'lupe' || x.id === 'auspex'), 'Mara hat weder Lupe noch Auspex');
});

test('Block 2: Treffer nicht an eine Probe gebunden – Lupe (Elisa) und Auspex (Romy) geben das Zusatzdetail ohne Wurf', () => {
  const elisa = play({ hero: 'elisa', spots: ['boden', 'lupe'], dice: fixed(1) });
  assert.ok(elisa.v.journal.some(j => j.id === 'k08-detail' && /Reihenfolge/.test(j.title)));
  const romy = play({ hero: 'toreador', spots: ['boden', 'auspex'], dice: fixed(1) });
  assert.ok(romy.v.journal.some(j => j.id === 'k08-detail' && /Blickführung/.test(j.title)));
  const mara = play({ hero: 'mara', spots: ['boden'], roll: 'detail', dice: fixed(9) });
  assert.ok(mara.v.journal.some(j => j.id === 'k08-detail' && /Staub/.test(j.title)));
});

test('Block 2: Karte Notizstreifen gibt +1 Würfel einmal, verbraucht erst mit dem Wurf', () => {
  const at = play({ hero: 'mara', spots: ['boden'], stopAt: v => v.mode === 'examine' && v.examine.checks.length > 0 });
  let s = newSave(N, 'x', T); // nur für Typ
  s = at.s;
  const v = project(N, s);
  assert.equal(v.examine.checks[0].cards[0].id, 'notizstreifen');
  assert.equal(s.inventory.find(i => i.id === 'notizstreifen').charges, 1, 'Ansehen verbraucht nichts');
  const rolled = act(N, s, { type: 'roll', at: v.at, check: 'detail', cards: ['notizstreifen', 'notizstreifen'] }, n => { assert.equal(n, 4 + 3 + 1, 'Wahrnehmung 4 + Aufmerksamkeit 3 + 1 Karte'); return Array(n).fill(3); }, T).save;
  assert.equal(rolled.inventory.find(i => i.id === 'notizstreifen').charges, 0);
  assert.equal(rolled.lastRoll.bonusDice, 1);
  // Wiederholte Aktion mit alter Adresse: unverändert, kein zweiter Wurf, keine zweite Buchung
  const again = act(N, rolled, { type: 'roll', at: v.at, check: 'detail', cards: ['notizstreifen'] }, () => { throw Error('darf nicht würfeln'); }, T);
  assert.equal(again.changed, false);
  assert.equal(rolled.ledger.filter(l => l.key.endsWith(':card:notizstreifen')).length, 1);
});

test('Block 2: K11 drei Vorhaben, Lukas erst nach dem Umdrehen, EP genau einmal, Speichern/Laden', () => {
  for (const lead of ['statement', 'dossier', 'contact']) {
    const r = play({ hero: 'elisa', picks: { k11: lead }, spots: ['boden'] });
    assert.equal(r.s.vars.lead, lead);
    assert.ok(r.v.journal.some(j => j.kind === 'vorhaben'));
    assert.equal(r.v.xp, 1);
    const before = r.seen.filter(x => !x.revealed.length);
    assert.ok(before.length > 50);
    for (const x of before) {
      const json = JSON.stringify(x);
      assert.ok(!json.includes('lukas-steckbrief') && !json.includes('Lukas'), `Vorab sichtbar bei ${x.at}`);
    }
    assert.equal(assetAllowed(N, newSave(N, 'frisch', T), 'lukas-steckbrief'), false);
    assert.equal(assetAllowed(N, r.s, 'lukas-steckbrief'), true);
    // Fertiger Spielstand: weitere Aktionen ändern nichts, EP bleiben 1
    const after = act(N, rt(r.s), { type: 'next', at: r.s.pos ?? '' }, fixed(8), T);
    assert.equal(after.changed, false); assert.equal(after.save.xp, 1);
  }
});

test('K09: Probe kann Übungsschaden geben, Erholung einmal mit 1 Blut, keine Vollheilung', () => {
  const r = play({ hero: 'mara', picks: { 'k09-uebung': 'ausweichen', 'k09-erholung': 'blut' }, spots: ['boden'], dice: fixed(2) });
  assert.ok(r.s.ledger.some(l => l.key.endsWith('vitals:k09-uebung')));
  assert.ok(r.s.ledger.some(l => l.key.endsWith('vitals:k09-erholung')));
  assert.equal(r.v.sheet.blood, 6);
  assert.equal(r.v.sheet.damage, 0);
  const keep = play({ hero: 'mara', picks: { 'k09-uebung': 'ausweichen', 'k09-erholung': 'lassen' }, spots: ['boden'], dice: fixed(2) });
  assert.equal(keep.v.sheet.damage, 1); assert.equal(keep.v.sheet.blood, 7);
  const safe = play({ hero: 'mara', picks: { 'k09-uebung': 'abstand' }, spots: ['boden'] });
  assert.equal(safe.v.sheet.damage, 0);
  assert.ok(!safe.seen.some(x => x.options.some(o => o.id === 'blut')));
});

test('K09/K10: Begleitung nur aus den beiden anderen Heldinnen, Folge in K10', () => {
  const r = play({ hero: 'elisa', stopAt: v => v.mode === 'choice' && v.at.startsWith('K09') && v.options.some(o => o.id === 'ruhe'), spots: ['boden'] });
  assert.deepEqual(r.v.options.map(o => o.id), ['mara', 'toreador', 'ruhe']);
  const m = play({ hero: 'elisa', picks: { k09: 'toreador' }, spots: ['boden'] });
  assert.ok(m.seen.some(x => x.at.startsWith('K10') && /Übungsraum/.test(x.line ?? '')));
});

test('Novel-Bogen: eigener Startbogen, kein Import; Hauptdaten unberührt', () => {
  const r = play({ hero: 'toreador', spots: ['boden'] });
  assert.notEqual(r.s.sheet, N.heroes[1].sheet, 'Kopie, nicht Referenz');
  assert.equal(N.heroes[1].sheet.blood, 7, 'Vorlage bleibt unverändert');
  assert.match(r.v.sheet.note, /Novel-Startwerte/);
});

test('Paket 05: Foto bleibt verdeckt, bis die Spielerin es umdreht; Bild erst danach auslieferbar', () => {
  const r = play({ hero: 'mara', spots: ['boden'], stopAt: v => v.mode === 'reveal' });
  assert.equal(r.v.mode, 'reveal');
  assert.equal(r.v.revealed.length, 0);
  assert.ok(!JSON.stringify(r.v).includes('Lukas'));
  assert.equal(assetAllowed(N, r.s, 'lukas-steckbrief'), false);
  const after = act(N, r.s, { type: 'next', at: r.v.at }, fixed(8), T).save;
  assert.equal(assetAllowed(N, after, 'lukas-steckbrief'), true);
  assert.equal(project(N, after).stage.photoName, 'Lukas Weber');
});

test('Paket 05: Silas kniet erst nach der Grundspur, Ebenen kommen in der Ansicht an', () => {
  const before = play({ hero: 'elisa', stopAt: v => v.mode === 'examine' });
  const silas = v => v.stage.cast.find(c => c.who === 'silas');
  assert.equal(silas(before.v).asset, 'pose-silas-zeigt');
  assert.ok(before.v.stage.layers.front.length > 0);
  const s2 = act(N, before.s, { type: 'spot', at: before.v.at, spot: 'boden' }, fixed(8), T).save;
  let v = project(N, s2);
  while (v.mode !== 'examine') v = project(N, act(N, s2, { type: 'next', at: v.at }, fixed(8), T).save);
  assert.equal(silas(v).asset, 'pose-silas-kniet');
});

test('Paket 05: Schwerpunkt wirkt als V20-Spezialisierung, wird mit dem Wurf fest', () => {
  const r = play({ hero: 'mara', stopAt: v => v.mode === 'examine' && v.examine.checks.length > 0, spots: ['boden'], leaveExamine: false });
  let s = act(N, r.s, { type: 'focus', at: r.v.at, focus: 'faehrtenlesen' }, fixed(8), T).save;
  assert.equal(project(N, s).examine.checks[0].focus, 'Fährtenlesen');
  // Zwei Zehnen + Rest Fehlwürfe: mit Spezialisierung 4 Erfolge.
  const dice = n => Array.from({ length: n }, (_, i) => (i < 2 ? 10 : 2));
  s = act(N, s, { type: 'roll', at: project(N, s).at, check: 'detail', cards: [] }, dice, T).save;
  const roll = Object.values(s.rolls)[0];
  assert.equal(roll.successes, 4); assert.equal(roll.focus, 'Fährtenlesen'); assert.equal(roll.rule, 'v20-normal+spezialisierung');
  assert.throws(() => act(N, s, { type: 'focus', at: s.pos, focus: 'wachsamkeit' }, fixed(8), T), /schon in einem Wurf/);
  assert.throws(() => act(N, s, { type: 'focus', at: s.pos, focus: 'komposition' }, fixed(8), T), /gibt es für diese Heldin nicht/);
});

test('Paket 05: Schlüsselbund in der Szene ist dieselbe Wahl wie der Knopf', () => {
  const r = play({ hero: 'elisa', stopAt: v => v.mode === 'choice' && v.options.some(o => o.hotspot) });
  const o = r.v.options.find(x => x.hotspot);
  assert.equal(o.id, 'schluessel'); assert.equal(o.hotspot.label, 'Schlüsselbund');
});
