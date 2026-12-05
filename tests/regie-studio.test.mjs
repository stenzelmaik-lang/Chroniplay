import test from 'node:test';
import assert from 'node:assert/strict';
import {isRegieReadArea,regieAreaLabels,regiePlayGroupOf,regiePlayGroups,regieReadAreas,regieTarget,regieTileId} from '../domain/regie-studio.ts';

test('Live-Regie 3.0: every area lives in exactly one zone and has a label', () => {
  const play = regiePlayGroups.flatMap(group => group.areas);
  assert.equal(new Set(play).size, play.length, 'no area in two play groups');
  for (const id of regieReadAreas) assert.ok(!play.includes(id), id + ' is either read or play');
  for (const id of [...regieReadAreas, ...play]) assert.ok(regieAreaLabels[id], 'label for ' + id);
  assert.equal(new Set(regiePlayGroups.map(group => group.key.toLowerCase())).size, regiePlayGroups.length, 'unique shortcuts');
});

test('material of every kind is one shelf; mood, pager and NPCs have their own group', () => {
  for (const id of ['Szenenmaterial', 'material', 'images', 'pdfs', 'handouts', 'whispers', 'recordings', 'video']) assert.equal(regiePlayGroupOf(id), 'material', id);
  for (const id of ['moods', 'backdrop', 'effects', 'music', 'sound']) assert.equal(regiePlayGroupOf(id), 'mood', id);
  assert.equal(regiePlayGroupOf('Pager · spontan'), 'pager');
  assert.equal(regiePlayGroupOf('figures'), 'figures');
  assert.equal(regiePlayGroupOf('narration'), undefined);
});

test('old saved areas and tiles still land somewhere sensible', () => {
  assert.equal(regieTileId('Hintergrundmusik'), 'music');
  assert.deepEqual(regieTarget('notes'), {zone: 'read', area: 'secrets'});
  assert.deepEqual(regieTarget('milestones'), {zone: 'read', area: 'locations'});
  assert.deepEqual(regieTarget('table'), {zone: 'read', area: 'narration'});
  assert.deepEqual(regieTarget('evening'), {zone: 'read', area: 'narration'});
  assert.deepEqual(regieTarget('Bilder · Polaroids'), {zone: 'play', group: 'material', area: 'images'});
  assert.deepEqual(regieTarget('unbekannt'), {zone: 'read', area: 'narration'});
  assert.ok(isRegieReadArea('dialogue'));
  assert.ok(!isRegieReadArea('checks'));
});
