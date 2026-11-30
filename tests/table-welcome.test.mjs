// Szene 00 · Begrüßung (30.11.2026): what the empty stage shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tableWelcome, welcomeCommandSchema, welcomeDocumentSchema, welcomeId, welcomeLimits } from '../domain/table-welcome.ts';

test('a welcome holds a short headline, a plain text and an image id', () => {
  assert.equal(welcomeDocumentSchema.safeParse({ title: 'Willkommen', text: 'Hallo', imageFileId: 'file_1' }).success, true);
  assert.equal(welcomeDocumentSchema.safeParse({ title: 'x'.repeat(welcomeLimits.title + 1), text: '', imageFileId: '' }).success, false);
  assert.equal(welcomeDocumentSchema.safeParse({ title: '', text: 'x'.repeat(welcomeLimits.text + 1), imageFileId: '' }).success, false);
  assert.equal(welcomeDocumentSchema.safeParse({ title: '', text: '', imageFileId: '../x' }).success, false, 'image id format');
  assert.equal(welcomeDocumentSchema.safeParse({ title: '', text: '', imageFileId: '', html: '<b>' }).success, false, 'strict');
  assert.equal(welcomeCommandSchema.safeParse({ action: 'save', sessionId: 'session 1', version: 0, document: {} }).success, false, 'session format');
  assert.equal(welcomeId('session-1'), 'welcome-session-1');
});

test('without preparation the table shows the evening title only', () => {
  assert.deepEqual(tableWelcome(null, 'Abend 3'), { title: 'Abend 3', text: '', image: false, prepared: false });
  assert.deepEqual(tableWelcome({ title: ' ', text: '', imageFileId: '' }, 'Abend 3'), { title: 'Abend 3', text: '', image: false, prepared: false });
  assert.equal(tableWelcome(null, '').title, 'Spielabend');
});

test('a prepared welcome replaces the title and carries text and image', () => {
  assert.deepEqual(tableWelcome({ title: 'Willkommen in Kleve', text: ' Es regnet. ', imageFileId: 'f1' }, 'Abend 3'), { title: 'Willkommen in Kleve', text: 'Es regnet.', image: true, prepared: true });
  assert.equal(tableWelcome({ title: '', text: '', imageFileId: 'f1' }, 'Abend 3').title, 'Abend 3', 'an image alone keeps the evening title');
});
