import test from 'node:test';
import assert from 'node:assert/strict';
import {dialogueLine,dialogueLines,isRegieReadArea,regieAreaLabels,regieCards,regieCardOf,regiePlayGroupOf,regiePlayGroups,regieReadAreas,regieSearch,regieTarget,regieTileId,searchExcerpt} from '../domain/regie-studio.ts';

test('Reaktionspult: every area lives either in a switch card or in one tool group, with a label', () => {
  const play = regiePlayGroups.flatMap(group => group.areas);
  assert.equal(new Set(play).size, play.length, 'no area in two tool groups');
  for (const id of regieReadAreas) assert.ok(!play.includes(id), id + ' is either card or tool');
  for (const id of [...regieReadAreas, ...play]) assert.ok(regieAreaLabels[id], 'label for ' + id);
  assert.equal(new Set(regiePlayGroups.map(group => group.key.toLowerCase())).size, regiePlayGroups.length, 'unique tool shortcuts');
  assert.deepEqual(regieCards.map(card => card.key), ['1', '2', '3', '4']);
});

test('material of every kind is one shelf; mood, pager and NPCs have their own group', () => {
  for (const id of ['Szenenmaterial', 'material', 'images', 'pdfs', 'handouts', 'whispers', 'recordings', 'video']) assert.equal(regiePlayGroupOf(id), 'material', id);
  for (const id of ['moods', 'backdrop', 'effects', 'music', 'sound']) assert.equal(regiePlayGroupOf(id), 'mood', id);
  assert.equal(regiePlayGroupOf('Pager · spontan'), 'pager');
  assert.equal(regiePlayGroupOf('figures'), 'figures');
  assert.equal(regiePlayGroupOf('narration'), undefined);
  assert.equal(regieCardOf('dialogue'), 'dialoge');
  assert.equal(regieCardOf('locations'), 'fuehrung');
});

test('old saved areas and tiles still land somewhere sensible', () => {
  assert.equal(regieTileId('Hintergrundmusik'), 'music');
  assert.deepEqual(regieTarget('notes'), {zone: 'card', card: 'fuehrung', area: 'secrets'});
  assert.deepEqual(regieTarget('milestones'), {zone: 'card', card: 'fuehrung', area: 'locations'});
  assert.deepEqual(regieTarget('table'), {zone: 'card', card: 'erzaehlung', area: 'narration'});
  assert.deepEqual(regieTarget('prepared'), {zone: 'card', card: 'erzaehlung', area: 'narration'});
  assert.deepEqual(regieTarget('Bilder · Polaroids'), {zone: 'tool', group: 'material', area: 'images'});
  assert.deepEqual(regieTarget('unbekannt'), {zone: 'card', card: 'erzaehlung', area: 'narration'});
  assert.ok(isRegieReadArea('dialogue'));
  assert.ok(!isRegieReadArea('checks'));
});

test('dialogue lines come from the prepared dialogue, one per line, with an optional label', () => {
  assert.deepEqual(dialogueLines('Abwehr: „Da unten ist nichts.“\n\n  „Gehen Sie.“  \n'), ['Abwehr: „Da unten ist nichts.“', '„Gehen Sie.“']);
  assert.deepEqual(dialogueLine('Abwehr: „Da unten ist nichts.“'), {label: 'Abwehr', text: '„Da unten ist nichts.“'});
  assert.deepEqual(dialogueLine('„Wer sind Sie: Polizei?“'), {label: '', text: '„Wer sind Sie: Polizei?“'});
});

test('quick search finds titles first, ignores case and umlaut accents, and excerpts the hit', () => {
  const items = [
    {kind: 'material', id: 'm', title: 'Fundfoto Silas', text: 'Polaroid'},
    {kind: 'npc', id: 'n', title: 'Herr Schäfer', text: 'Kennt Silas Vance seit 1994.'},
    {kind: 'passage', id: 'p', title: 'Die Treppe', text: 'Nichts von Bedeutung'},
  ];
  assert.deepEqual(regieSearch(items, 'silas').map(i => i.id), ['m', 'n']);
  assert.deepEqual(regieSearch(items, 'SCHAFER').map(i => i.id), ['n']);
  assert.deepEqual(regieSearch(items, ''), []);
  assert.match(searchExcerpt('a '.repeat(80) + 'Silas lebt noch im Keller und wartet.', 'silas', 40), /^… .*Silas/);
});
