// Regie-Lesemodell für Szene 2.0: was die Werkbank vorbereitet, kommt in der Regie an, und nur dort.
import test from 'node:test';
import assert from 'node:assert/strict';
import { castHasRegieContent, moodBackdropIds, moodCommands, regieCast, regieMaterialUses, regieMoods, regieOverview, regiePassages, regiePlaceNotes } from '../domain/regie-workshop.ts';
import { emptyScene, sceneDocumentSchema } from '../domain/story-scene.ts';
import { passagesToNarration, takeOverDialogue, takeOverPerson, takeOverPlace } from '../domain/scene-workshop.ts';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const role = over => ({ why: '', wants: '', knows: '', hides: '', reacts: '', intervenes: '', leaves: '', ...over });

function scene() {
  return sceneDocumentSchema.parse({
    ...emptyScene(),
    title: 'Der Keller',
    context: { situation: 'Kälte im Gewölbe', purpose: 'Den Jungen finden', prerequisites: '', entries: ['Über die Treppe'], tone: 'still', ending: 'open' },
    moods: [
      { id: id(1), name: 'Dunkel', backdropFileId: 'file-dark', youtube: [{ id: id(2), title: 'Tropfen', videoId: 'abcdefghijk' }], effects: ['darkness'], isDefault: true },
      { id: id(3), name: 'Fackel', backdropFileId: 'file-missing', youtube: [], effects: [], isDefault: false },
    ],
    passages: [
      { id: id(4), title: 'Ankunft', text: '<p>Die Tür knarrt.</p>', direction: 'SL_DIRECTION_SECRET: Pause, dann Geräusch.', moodId: id(1) },
      { id: id(5), title: '', text: '<p>Stille.</p>', direction: '', moodId: id(99) },
    ],
    cast: [{ id: id(6), npcId: 'npc-1', presence: 'later', role: role({ hides: 'Er kennt den Jungen.', wants: 'Geld' }), dialogue: '<p>„Ich hab nichts gesehen.“</p>', cardNote: '' }],
    places: [{ id: id(7), placeId: 'place-1', main: true, note: 'Nur mit Licht betreten.', unlockable: true }],
    materialUses: [{ id: id(8), materialId: 'mat-1', how: 'handover', byNpcId: 'npc-1', condition: 'Wenn sie zahlen', audience: 'Nur Emil', takeable: false }],
  });
}

test('overview is shown only when something was written', () => {
  assert.equal(regieOverview(sceneDocumentSchema.parse(emptyScene())), null);
  const o = regieOverview(scene());
  assert.equal(o.situation, 'Kälte im Gewölbe');
  assert.deepEqual(o.entries, ['Über die Treppe']);
});

test('passages keep order, carry the SL direction and resolve only known moods', () => {
  const p = regiePassages(scene());
  assert.deepEqual(p.map(x => x.id), [id(4), id(5)]);
  assert.match(p[0].direction, /SL_DIRECTION_SECRET/);
  assert.deepEqual([p[0].moodId, p[0].moodName], [id(1), 'Dunkel']);
  assert.deepEqual([p[1].moodId, p[1].moodName], ['', ''], 'an unknown mood is not offered');
});

test('the released narration never contains the SL direction', () => {
  const narration = passagesToNarration(scene().passages);
  assert.match(narration, /Die Tür knarrt/);
  assert.ok(!narration.includes('SL_DIRECTION_SECRET'));
});

test('moods offer a backdrop only for an existing image file', () => {
  const files = new Map([['file-dark', { name: 'keller.jpg', mime: 'image/jpeg' }]]);
  const [dark, torch] = regieMoods(scene(), files);
  assert.deepEqual(dark.backdrop, { fileId: 'file-dark', name: 'keller.jpg' });
  assert.equal(torch.backdrop, null, 'missing file: no picture, but the mood stays');
  assert.deepEqual(regieMoods(scene(), new Map([['file-dark', { name: 'x.pdf', mime: 'application/pdf' }]]))[0].backdrop, null, 'non-images are never a backdrop');
});

test('mood backdrops are allowed stage pictures of the scene', () => {
  assert.deepEqual(moodBackdropIds(scene()), ['file-dark', 'file-missing']);
  assert.deepEqual(moodBackdropIds({}), []);
});

test('activating a mood uses only existing stage commands, in order', () => {
  const [dark] = regieMoods(scene(), new Map([['file-dark', { name: 'keller.jpg', mime: 'image/jpeg' }]]));
  assert.deepEqual(moodCommands(dark, 'Der Keller'), [
    { action: 'backdrop', fileId: 'file-dark' },
    { action: 'effects', effects: ['darkness'] },
    { action: 'youtubeList', tracks: [{ video: 'abcdefghijk', title: 'Tropfen' }], label: 'Dunkel' },
  ]);
  const quiet = { id: 'm', name: 'Ruhe', isDefault: false, backdrop: null, youtube: [], effects: [] };
  assert.deepEqual(moodCommands(quiet, 'S'), [{ action: 'effects', effects: [] }], 'no picture or music: both stay, effects end');
});

test('cast roles, place notes and material uses reach the Regie', () => {
  const d = scene();
  const c = regieCast(d).get('npc-1');
  assert.equal(c.presence, 'later');
  assert.equal(c.role.hides, 'Er kennt den Jungen.');
  assert.ok(castHasRegieContent(c));
  assert.equal(castHasRegieContent(undefined), false);
  assert.deepEqual(regiePlaceNotes(d).get('place-1'), { note: 'Nur mit Licht betreten.', unlockable: true });
  assert.deepEqual(regieMaterialUses(d, new Map([['npc-1', 'Herr Schäfer']])).get(id(8)), { how: 'handover', byNpc: 'Herr Schäfer', condition: 'Wenn sie zahlen', audience: 'Nur Emil', takeable: false });
});

// Regression: the workshop's "Übernehmen" moved classic element texts into cast and places. The Regie read only the
// elements, so the texts vanished from the Regie. They must stay readable after the takeover.
test('texts taken over in the workshop stay visible in the Regie', () => {
  let d = sceneDocumentSchema.parse({
    ...emptyScene(), title: 'Alt',
    elements: [
      { id: id(20), kind: 'person', title: 'Schäfer', text: 'Wartet am Tor', referenceId: 'npc-1', fileId: '' },
      { id: id(21), kind: 'dialogue', title: 'Begrüßung', text: 'Na, wer seid ihr?', referenceId: '', fileId: '' },
      { id: id(22), kind: 'place', title: 'Tor', text: 'Rostig', referenceId: 'place-1', fileId: '' },
    ],
  });
  d = takeOverPerson(d, id(20), () => id(30));
  d = takeOverDialogue(d, id(21), id(30));
  d = takeOverPlace(d, id(22), () => id(31));
  assert.equal(d.elements.length, 0, 'the elements are gone after the takeover');
  const c = regieCast(d).get('npc-1');
  assert.match(c.role.why, /Wartet am Tor/);
  assert.match(c.dialogue, /Na, wer seid ihr\?/);
  assert.match(regiePlaceNotes(d).get('place-1').note, /Rostig/);
});

test('NSC-Akten: profile, SL blocks and facts reach the Regie in a fixed order', async () => {
  const { regieNpcBlocks, regieNpcFacts, regieNpcSummary } = await import('../domain/regie-workshop.ts');
  const blocks = regieNpcBlocks([
    { kind: 'sl_agenda', content: '<p>Will die Kaserne.</p>', position: 0 },
    { kind: 'biography', content: '<p>Lang</p>', position: 0 },
    { kind: 'short_profile', content: '<p>Wachmann</p>', position: 3 },
    { kind: 'sl_secrets', content: '  ', position: 1 },
  ]);
  assert.deepEqual(blocks.map(b => [b.kind, b.label]), [['short_profile', 'Kurzprofil'], ['sl_agenda', 'Aktuelle Agenda']], 'only Regie kinds, empty dropped, profile first');
  assert.deepEqual(regieNpcFacts({ role: 'Wachmann', affiliation: ['Kaserne', 'Stadt'], generation: 9, title: '' }), [{ label: 'Rolle', value: 'Wachmann' }, { label: 'Zugehörigkeit', value: 'Kaserne · Stadt' }]);
  assert.equal(regieNpcSummary({ summary: 'Kurz', text: 'Alt' }), 'Kurz');
  assert.equal(regieNpcSummary({ summary: ' ', text: 'Alt' }), 'Alt');
  assert.equal(regieNpcSummary({}), '');
});
