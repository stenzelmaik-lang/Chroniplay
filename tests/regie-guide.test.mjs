// CP-001 / CP-002: Rücksprung in die Werkbank, Abendstatus, Materialzustände, Pager-Zielgruppe, Vorschau „In der Regie“.
import test from 'node:test';
import assert from 'node:assert/strict';
import { audienceButtonText, materialStage, materialStageText, regieEditTarget, regieReadiness, regieStatusLines, sceneMaterialHref } from '../domain/regie-guide.ts';
import { emptyScene, sceneDocumentSchema } from '../domain/story-scene.ts';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const names = x => ({ a: 'Anna', b: 'Ben' })[x] || '?';
const query = href => new URL(href, 'https://chroniplay.invalid').searchParams;

test('geplante Szene: Rücksprung trägt Buch, Abend und Szene (überlebt Neuladen)', () => {
  const t = regieEditTarget({ sceneId: 's1', sessionId: 'abend-1', planned: [{ id: 's1', title: 'Eins', storyId: 'buch-1' }], more: [] });
  assert.equal(t.kind, 'scene');
  const q = query(t.href);
  assert.equal(q.get('bereich'), 'sitzung');
  assert.equal(q.get('buch'), 'buch-1');
  assert.equal(q.get('abend'), 'abend-1');
  assert.equal(q.get('szene'), 's1');
  assert.equal(q.get('scene'), null, 'der alte, von der Werkbank ignorierte Parameter wird nicht mehr gesendet');
});

test('spontane Szene mit Arbeitsfassung öffnet die Szene ohne fremden Abend', () => {
  const t = regieEditTarget({ sceneId: 's9', sessionId: 'abend-1', planned: [], more: [{ id: 's9', title: 'Spontan', storyId: 'buch-2' }] });
  assert.equal(t.kind, 'scene');
  assert.equal(t.planned, false);
  const q = query(t.href);
  assert.equal(q.get('szene'), 's9');
  assert.equal(q.get('buch'), 'buch-2');
  assert.equal(q.get('abend'), null);
});

test('Szene ohne Buch: kein leerer Parameter', () => {
  const t = regieEditTarget({ sceneId: 's2', sessionId: 'abend-1', planned: [{ id: 's2', title: 'Ohne Buch' }], more: [] });
  assert.equal(query(t.href).has('buch'), false);
});

test('fehlendes Ziel: Erklärung und beschrifteter Rückweg zum Abend, keine Szenendaten', () => {
  const t = regieEditTarget({ sceneId: 'weg', sessionId: 'abend-1', planned: [{ id: 's1', title: 'Eins', storyId: 'b' }], more: [] });
  assert.equal(t.kind, 'missing');
  assert.match(t.reason, /keine bearbeitbare Fassung/);
  assert.equal(t.label, 'Zum Abend in der Werkbank');
  const q = query(t.href);
  assert.equal(q.get('abend'), 'abend-1');
  assert.equal(q.has('szene'), false);
});

test('Abendstatus: vorbereitet, verbunden und läuft sind getrennte Aussagen; kein erfundener Termin', () => {
  const lines = regieStatusLines({ evening: { prepared: { title: 'Abend 1', date: '', status: 'ready', ready: 6, total: 6 }, appointment: null, startedAt: '2026-12-05T18:00:00.000Z' }, connected: true, tableScene: 'Szene 1', viewedScene: 'Szene 2', viewedIsTable: false, sharedNarration: '' });
  const by = Object.fromEntries(lines.map(l => [l.id, l]));
  assert.equal(by.table.value, 'Szene 1');
  assert.match(by.viewed.value, /Szene 2.*noch nicht am Tisch/);
  assert.match(by.prepared.value, /6\/6 Szenen spielbereit/);
  assert.equal(by.connection.value, 'Verbunden');
  assert.match(by.live.value, /^Läuft seit/);
  assert.equal(by.date.value, 'Noch kein Termin eingetragen');
  assert.match(by.appointment.value, /^Nicht zugeordnet/);
  assert.match(by.rehearsal.value, /keinen getrennten Probelauf/);
  assert.match(by.narration.value, /privat/);
});

test('Abendstatus: zugeordneter Termin und Tisch ohne Vorbereitung', () => {
  const lines = regieStatusLines({ evening: { prepared: null, appointment: { title: 'Erster Abend', date: '2027-01-09T18:00:00.000Z' }, startedAt: '' }, connected: false, tableScene: '', viewedScene: 'X', viewedIsTable: true, sharedNarration: 'X' });
  const by = Object.fromEntries(lines.map(l => [l.id, l]));
  assert.equal(by.table.value, 'Keine Szene gestartet');
  assert.equal(by.viewed, undefined, 'die betrachtete Szene läuft schon am Tisch');
  assert.match(by.appointment.value, /^Erster Abend · 09\.01\.2027/);
  assert.match(by.prepared.value, /Kein vorbereiteter Spielabend/);
  assert.equal(by.connection.tone, 'warn');
  assert.equal(by.date, undefined);
});

test('Materialzustände: hinterlegt, eingeplant, nur SL, sichtbar für wen', () => {
  assert.equal(materialStage(null, false), 'stored');
  assert.equal(materialStage(undefined, true), 'planned');
  assert.equal(materialStage({ visibility: 'sl', recipients: null }, true), 'gm');
  assert.equal(materialStage({ visibility: 'group', recipients: ['a'] }, false), 'visible');
  assert.equal(materialStageText(null, false, names), 'Hinterlegt · privat');
  assert.equal(materialStageText(null, true, names), 'Zum Ausspielen eingeplant · privat');
  assert.equal(materialStageText({ visibility: 'sl', recipients: null }, true, names), 'Auf dem Tisch · nur für dich sichtbar', 'ein privater Entwurf liest sich nie als ausgespielt');
  assert.equal(materialStageText({ visibility: 'group', recipients: null }, false, names), 'Sichtbar für die ganze Runde');
  assert.equal(materialStageText({ visibility: 'group', recipients: ['a', 'b'] }, false, names), 'Sichtbar für Anna, Ben');
  assert.equal(sceneMaterialHref('s 1'), '/sl/command-center?bereich=vorbereitung&material=szenen&szene=s%201');
});

test('Pager-Knopf nennt die Zielgruppe vor dem Klick und fällt nie still auf alle zurück', () => {
  assert.equal(audienceButtonText('Ausspielen', null, names), 'Ausspielen · an alle');
  assert.equal(audienceButtonText('Ausspielen', ['a'], names), 'Ausspielen · an Anna');
  assert.equal(audienceButtonText('Pager senden', [], names), 'Pager senden · Empfänger wählen');
});

test('Vorschau „In der Regie“: leere Szene ist leer, nicht falsch', () => {
  const rows = regieReadiness(emptyScene());
  assert.deepEqual(rows.map(r => r.id), ['narration', 'atmosphere', 'npcs', 'places', 'material', 'pager', 'whispers', 'checks', 'private']);
  assert.ok(rows.every(r => r.state === 'missing'));
  assert.ok(rows.every(r => r.regie && r.table), 'jeder Baustein sagt, wo er in der Regie steht und was der Tisch sieht');
  assert.equal(rows.find(r => r.id === 'private').table, 'Nie am Tisch.');
});

test('Vorschau „In der Regie“: vorbereitete Szene, eingeplantes Material, Pager ohne Text', () => {
  const doc = sceneDocumentSchema.parse({
    ...emptyScene(), title: 'Referenz', npcIds: [], clueIds: [], placeId: 'ort-1', dialogueNotes: 'Nur eine Notiz',
    secrets: 'Geheim', passages: [{ id: id(1), title: 'Anfang', text: 'Es ist Nacht.', direction: 'Leise sprechen', moodId: '' }],
    elements: [
      { id: id(2), kind: 'image', title: 'Foto', text: '', referenceId: '', fileId: '' },
      { id: id(3), kind: 'image', title: 'Karte', text: '', referenceId: '', fileId: '' },
      { id: id(4), kind: 'pager', title: 'Rückruf', text: '', referenceId: '', fileId: '', pager: { sender: '', text: 'RUF AN', priority: 'normal', recipientIds: [] } },
      { id: id(5), kind: 'pager', title: 'Leer', text: '', referenceId: '', fileId: '', pager: { sender: '', text: '', priority: 'normal', recipientIds: [] } },
    ],
    materialUses: [{ id: id(6), materialId: id(2), how: 'open', byNpcId: '', condition: '', audience: '', takeable: false }],
  });
  const by = Object.fromEntries(regieReadiness(doc).map(r => [r.id, r]));
  assert.equal(by.narration.state, 'ready');
  assert.match(by.narration.detail, /1 Abschnitt · 1 Regiehinweis/);
  assert.equal(by.npcs.state, 'unassigned', 'Dialoghilfe ohne verknüpften NSC ist nicht zugeordnet');
  assert.equal(by.places.state, 'ready');
  assert.match(by.material.detail, /2 Materialien hinterlegt · 1 zum Ausspielen eingeplant/);
  assert.equal(by.pager.state, 'ready');
  assert.match(by.pager.detail, /1 Pager mit Text · 1 ohne Text/);
  assert.match(by.private.detail, /Geheimnisse · Regiehinweise/);
});
