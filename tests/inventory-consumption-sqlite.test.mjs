// Tests für implementation/inventory-consumption-plan.ts auf dem ECHTEN Schema:
// alle Migrationen 0000–0020 aus reference/commerce-audit-fixes/drizzle (nur gelesen)
// plus implementation/0021_inventory_operations.sql, inklusive echter Trigger
// records -> entities und records_audit_update. Kein Ersatzschema.
// D1-Batch = BEGIN IMMEDIATE … COMMIT/ROLLBACK (wie audit/commerce-recheck.test.mjs).
// Nur synthetische Akteure (example.invalid). Aufruf: node --test audit/inventory-consumption.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { consumptionPlan } from '../server/inventory-consumption-plan.ts';
import { adjustmentPlan } from '../server/commerce-management-plan.ts';
import { offerPlan } from '../server/character-trade-plan.ts';
import { campaignExport } from '../server/campaign-export.ts';

const DRIZZLE = new URL('../drizzle/', import.meta.url);
const MIGRATION_0021 = new URL('../drizzle/0021_inventory_operations.sql', import.meta.url);
const plain = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
function d1() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys=ON');
  const files = readdirSync(DRIZZLE).filter((f) => f.endsWith('.sql') && f!=='0021_inventory_operations.sql').sort();
  assert.equal(files.at(-1), '0022_purchase_cancellations.sql');
  for (const f of files) raw.exec(readFileSync(new URL(f, DRIZZLE), 'utf8'));
  raw.exec(readFileSync(MIGRATION_0021, 'utf8'));
  const stmt = (sql, params = []) => ({
    sql, params, bind: (...p) => stmt(sql, p),
    first: async () => plain(raw.prepare(sql).get(...params) ?? null),
    all: async () => ({ results: plain(raw.prepare(sql).all(...params)) }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...params).changes) } }),
  });
  return {
    raw, prepare: (sql) => stmt(sql),
    batch: async (list) => {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const out = list.map((s) => {
          const p = raw.prepare(s.sql);
          if (/^\s*(WITH|SELECT)/i.test(s.sql)) return { results: plain(p.all(...s.params)), meta: { changes: 0 } };
          return { results: [], meta: { changes: Number(p.run(...s.params).changes) } };
        });
        raw.exec('COMMIT'); return out;
      } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
}

const C = 'chronik-von-kleve', NOW = '2026-11-19T10:00:00.000Z', LATER = '2026-11-20T10:00:00.000Z';
let seq = 0;
const uid = () => `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}`;
const run = (db, plan) => db.batch(plan.statements.map((s) => db.prepare(s.sql).bind(...s.params)));
const one = (db, sql, ...p) => db.prepare(sql).bind(...p).first();
const all = async (db, sql, ...p) => (await db.prepare(sql).bind(...p).all()).results;

async function world() {
  const db = d1();
  db.raw.exec(`INSERT OR IGNORE INTO campaigns(id,name,created_at) VALUES('${C}','Synthetisch','${NOW}')`);
  db.raw.exec(`INSERT INTO campaigns(id,name,created_at) VALUES('fremde-kampagne','Fremd','${NOW}')`);
  for (const id of ['gm-1', 'spieler-a', 'spieler-b'])
    await db.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,?,?,?,'active',1,?)").bind(id, C, id + '@example.invalid', id, NOW).run();
  await db.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES('spieler-x','fremde-kampagne','x@example.invalid','x','active',1,?)").bind(NOW).run();
  for (const [id, owner, campaign] of [['char-a', 'spieler-a', C], ['char-b', 'spieler-b', C], ['char-x', 'spieler-x', 'fremde-kampagne']])
    await db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,'charaktere','sl',?,'{}','',1,?,?)").bind(id, campaign, owner, id, NOW, NOW).run();
  // Ein Eurokonto, damit „kein Geld berührt“ belegbar ist.
  await run(db, adjustmentPlan({ campaignId: C, actorId: 'gm-1', clientRequestId: uid(), requestHash: 'h-' + uid(), receiptId: 'commerce.' + uid(), now: NOW, characterId: 'char-a', characterRevision: 1, ownerId: 'spieler-a', accountId: 'account.char-a', accountRevision: 0, balanceMinor: 0, deltaMinor: 7000, reason: 'Synthetische Startgutschrift' }));
  // Trageprofil mit Revision 1, wie es writeInventoryItem anlegt und hochzählt.
  await db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES('carry.char-a',?,'spieler-a','inventory_carry','private','char-a','{\"profile\":\"BACKPACK_SMALL\"}','',1,?,?)").bind(C, NOW, NOW).run();
  return db;
}
const baseBody = (characterId, extra = {}) => ({
  acquisition: { kind: 'purchase', receiptId: 'purchase.synthetisch-1' }, characterId, category: 'Medizin', description: 'Verbandpäckchen', quantity: 5,
  status: 'Mitgeführt', tags: ['medizin'], slotCost: 1, unitWeightGrams: 40, catalogItemId: 'item.verbandpaeckchen', location: 'BACKPACK', lifecycleStatus: 'ACTIVE', testData: false,
  legacyUnknown: { keep: ['me', 1] }, ...extra,
});
/** Legt einen Gegenstand so an, wie writeInventoryItem ihn schreibt: Record, Entity ITEM, eine character.owns-Kante. */
async function item(db, id, { characterId = 'char-a', owner = 'spieler-a', visibility = 'private', campaign = C, ...extra } = {}) {
  const body = JSON.stringify(baseBody(characterId, extra));
  await db.batch([
    db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,'inventar',?,?,?,'',1,?,?)").bind(id, campaign, owner, visibility, 'Verbandpäckchen', body, NOW, NOW),
    db.prepare("UPDATE entities SET type='ITEM',visibility=?,title=?,content=? WHERE id=?").bind(visibility, 'Verbandpäckchen', body, id),
    db.prepare("INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) VALUES(?,?,?,?,'character.owns',?,?)").bind(uid(), campaign, characterId, id, visibility, NOW),
  ]);
  return body;
}
/** Serverseitig abgeleiteter Zustand, wie die Route ihn übergeben würde. */
async function state(db, itemId, amount, extra = {}) {
  const r = await one(db, 'SELECT title,body,version FROM records WHERE id=?', itemId);
  const carry = await one(db, "SELECT version FROM records WHERE id='carry.char-a'");
  return { campaignId: C, actorId: 'spieler-a', characterId: 'char-a', characterRevision: 1, carryRevision: carry?.version ?? 0,
    item: { id: itemId, title: r.title, body: r.body, version: r.version }, quantityBefore: JSON.parse(r.body).quantity, amount, reason: 'Wunde versorgt',
    clientRequestId: uid(), requestHash: 'verbrauch-' + uid(), receiptId: 'consumption.' + uid(), now: NOW, ...extra };
}
async function snapshot(db) {
  return {
    records: await all(db, 'SELECT id,body,version,visibility,title,gm_body FROM records ORDER BY id'),
    entities: await all(db, 'SELECT id,content,version,visibility,type,owner_id FROM entities ORDER BY id'),
    relationships: await all(db, 'SELECT * FROM relationships ORDER BY id'),
    events: await all(db, 'SELECT id,type FROM world_events ORDER BY id'),
    ops: await all(db, 'SELECT * FROM inventory_operations ORDER BY id'),
    money: await all(db, 'SELECT * FROM commerce_accounts ORDER BY id'),
    receipts: await all(db, 'SELECT id FROM commerce_receipts ORDER BY id'),
  };
}
async function assertNoMutation(db, before, results) {
  if (results) assert.equal(results[0].meta.changes, 0, 'Belegriegel darf nicht greifen');
  assert.deepEqual(await snapshot(db), before, 'keine Änderung erlaubt');
}

test('Migration 0021 ist additiv: nur neue Tabelle, Indizes und Trigger; bestehende Schemaobjekte unverändert', () => {
  const a = new DatabaseSync(':memory:'), b = d1().raw;
  for (const f of readdirSync(DRIZZLE).filter((f) => f.endsWith('.sql') && f!=='0021_inventory_operations.sql').sort()) a.exec(readFileSync(new URL(f, DRIZZLE), 'utf8'));
  const objects = (db) => db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all().map((r) => JSON.stringify(r));
  const before = objects(a), after = objects(b);
  for (const o of before) assert.ok(after.includes(o), 'verändert: ' + o);
  const added = after.filter((o) => !before.includes(o)).map((o) => JSON.parse(o).name).sort();
  assert.deepEqual(added, ['idx_inventory_operations_actor', 'idx_inventory_operations_item', 'inventory_operations', 'inventory_operations_immutable', 'inventory_operations_no_delete']);
});

test('Teilverbrauch: Menge sinkt, alle übrigen Felder samt Herkunft und Altfeldern bleiben; privater Beleg; kein Geld', async () => {
  const db = await world();
  const original = await item(db, 'item.verband', { parentContainerId: 'item.tasche-x', imageFileId: undefined });
  const moneyBefore = await all(db, 'SELECT * FROM commerce_accounts');
  const s = await state(db, 'item.verband', 2);
  const plan = consumptionPlan(s);
  const r = await run(db, plan);
  assert.equal(r[0].meta.changes, 1);
  const row = await one(db, 'SELECT body,version,visibility,title FROM records WHERE id=?', 'item.verband');
  const body = JSON.parse(row.body), was = JSON.parse(original);
  assert.equal(body.quantity, 3); assert.equal(row.version, 2); assert.equal(row.visibility, 'private');
  assert.deepEqual({ ...body, quantity: was.quantity }, was, 'nur quantity geändert');
  assert.deepEqual(body.acquisition, was.acquisition); assert.deepEqual(body.legacyUnknown, was.legacyUnknown); assert.equal(body.parentContainerId, 'item.tasche-x');
  const e = await one(db, 'SELECT content,version,visibility FROM entities WHERE id=?', 'item.verband');
  assert.equal(e.content, row.body); assert.equal(e.version, 2); assert.equal(e.visibility, 'private');
  assert.equal((await one(db, "SELECT version FROM records WHERE id='carry.char-a'")).version, 2);
  const op = await one(db, 'SELECT * FROM inventory_operations WHERE id=?', s.receiptId);
  const receipt = JSON.parse(op.body);
  assert.equal(op.integrity, 1); assert.equal(op.kind, 'consumption');
  assert.deepEqual([receipt.amount, receipt.quantityBefore, receipt.quantityAfter, receipt.persistedQuantity, receipt.lifecycleAfter, receipt.reason], [2, 5, 3, 3, 'ACTIVE', 'Wunde versorgt']);
  for (const k of Object.keys(receipt)) assert.ok(!/minor|price|balance|currency/i.test(k), 'kein Geldfeld im Beleg: ' + k);
  const ev = await one(db, "SELECT payload,entity_id,actor_id FROM world_events WHERE type='inventory.consumed'");
  assert.equal(ev.entity_id, 'item.verband'); assert.equal(JSON.parse(ev.payload).reason, undefined, 'Freitext nur im privaten Beleg');
  assert.deepEqual(await all(db, 'SELECT * FROM commerce_accounts'), moneyBefore);
  assert.equal((await one(db, "SELECT count(*) n FROM relationships WHERE target_id='item.verband'")).n, 1);
});

test('Vollverbrauch: archiviert mit ursprünglicher positiver Menge, entpackt, gelagert, nichts gelöscht', async () => {
  const db = await world();
  const original = JSON.parse(await item(db, 'item.verband', { parentContainerId: 'item.tasche-x', location: 'BODY', bodySlot: 'JACKET_INNER_LEFT', status: 'Ausgerüstet' }));
  const s = await state(db, 'item.verband', 5);
  const r = await run(db, consumptionPlan(s));
  assert.equal(r[0].meta.changes, 1);
  const body = JSON.parse((await one(db, 'SELECT body FROM records WHERE id=?', 'item.verband')).body);
  assert.equal(body.quantity, 5, 'nie Menge 0 speichern'); assert.equal(body.lifecycleStatus, 'ARCHIVED');
  assert.equal(body.parentContainerId, undefined); assert.equal(body.bodySlot, undefined);
  assert.equal(body.location, 'STORED'); assert.equal(body.status, 'Gelagert');
  const rest=Object.fromEntries(Object.entries(original).filter(([key])=>!['parentContainerId','bodySlot','location','status','lifecycleStatus'].includes(key)));
  for (const [k, v] of Object.entries(rest)) assert.deepEqual(body[k], v, 'Feld erhalten: ' + k);
  assert.ok(await one(db, "SELECT 1 FROM entities WHERE id='item.verband' AND type='ITEM'"));
  assert.ok(await one(db, "SELECT 1 FROM relationships WHERE target_id='item.verband' AND type='character.owns'"));
  const receipt = JSON.parse((await one(db, 'SELECT body FROM inventory_operations WHERE id=?', s.receiptId)).body);
  assert.deepEqual([receipt.quantityAfter, receipt.persistedQuantity, receipt.lifecycleAfter, receipt.unpackedFromContainerId], [0, 5, 'ARCHIVED', 'item.tasche-x']);
  // Archivierter Gegenstand kann nicht erneut verbraucht werden.
  await assert.rejects(async () => consumptionPlan(await state(db, 'item.verband', 1)), /Ausgangszustand/);
});

test('Wiederholung mit derselben Anfragekennung: keine zweite Mutation; neuer Plan leiht keinen alten Operationsriegel', async () => {
  const db = await world();
  await item(db, 'item.verband');
  const s = await state(db, 'item.verband', 1);
  const first = consumptionPlan(s);
  assert.equal((await run(db, first))[0].meta.changes, 1);
  const before = await snapshot(db);
  // Gleiche Anfrage, aktueller Stand (sonst würde schon die CAS greifen), neue Belegkennung.
  const fresh = await state(db, 'item.verband', 1, { clientRequestId: s.clientRequestId, requestHash: s.requestHash });
  const second = consumptionPlan(fresh);
  assert.notEqual(second.operationId, first.operationId);
  await assertNoMutation(db, before, await run(db, second));
  // Vertragswidrig wörtlich wiederholter alter Plan (gleicher Operationsriegel): scheitert geschlossen
  // (Ereignis-ID kollidiert, Batch rollt zurück) – Fehler statt stiller Wirkung, keine Mutation.
  await assert.rejects(run(db, first), /UNIQUE constraint failed: world_events.id|CHECK constraint failed/);
  assert.deepEqual(await snapshot(db), before);
  // Aufrufer findet den Originalbeleg über die Anfragekennung.
  const orig = await one(db, 'SELECT id,request_hash FROM inventory_operations WHERE campaign_id=? AND actor_id=? AND client_request_id=?', C, 'spieler-a', s.clientRequestId);
  assert.deepEqual(orig, { id: s.receiptId, request_hash: s.requestHash });
});

test('Veralteter Charakter, Gegenstand, Inhalt oder Trageprofil: nichts wird geschrieben', async () => {
  const db = await world();
  await item(db, 'item.verband');
  const before = await snapshot(db);
  const s = await state(db, 'item.verband', 1);
  await assertNoMutation(db, before, await run(db, consumptionPlan({ ...s, characterRevision: 2 })));
  await assertNoMutation(db, before, await run(db, consumptionPlan({ ...s, carryRevision: 0, clientRequestId: uid(), receiptId: 'consumption.' + uid() })));
  await assertNoMutation(db, before, await run(db, consumptionPlan({ ...s, item: { ...s.item, version: 2 }, clientRequestId: uid(), receiptId: 'consumption.' + uid() })));
  // Gleiche Revision, aber abweichender Inhalt (z. B. lokal manipulierter Body mit gleicher Menge).
  const tampered = JSON.stringify({ ...JSON.parse(s.item.body), acquisition: { kind: 'authored' } });
  await assertNoMutation(db, before, await run(db, consumptionPlan({ ...s, item: { ...s.item, body: tampered }, clientRequestId: uid(), receiptId: 'consumption.' + uid() })));
  await assertNoMutation(db, before, await run(db, consumptionPlan({ ...s, item: { ...s.item, title: 'Anderer Name' }, clientRequestId: uid(), receiptId: 'consumption.' + uid() })));
});

test('Kernel lehnt ungültige Mengen, Behälter, fremde Charakterzuordnung und Teilidentitäten vorab ab', async () => {
  const db = await world();
  await item(db, 'item.verband');
  const s = await state(db, 'item.verband', 1);
  for (const amount of [0, -1, 1.5, 6, Number.NaN, '2']) assert.throws(() => consumptionPlan({ ...s, amount }), /Verbrauchsmenge/);
  assert.throws(() => consumptionPlan({ ...s, quantityBefore: 4 }), /Ausgangszustand/);
  assert.throws(() => consumptionPlan({ ...s, characterId: 'char-b' }), /Ausgangszustand/);
  assert.throws(() => consumptionPlan({ ...s, item: { ...s.item, id: 'carry.char-a' } }), /einzelner Inventargegenstand/);
  assert.throws(() => consumptionPlan({ ...s, reason: '  ' }), /Verbrauchsgrund/);
  assert.throws(() => consumptionPlan({ ...s, clientRequestId: '' }), /Anfragekennung/);
  const bag = JSON.stringify(baseBody('char-a', { container: { maxContentWeightGrams: 4000 }, quantity: 1 }));
  assert.throws(() => consumptionPlan({ ...s, quantityBefore: 1, item: { ...s.item, body: bag } }), /Behälter/);
});

test('Gefüllte oder leere Behälter und Gegenstände mit Kindverweis werden auch in SQL abgelehnt', async () => {
  const db = await world();
  // Leerer Behälter: Kernel-Vorprüfung.
  await item(db, 'item.tasche', { container: { maxContentWeightGrams: 4000 }, quantity: 1 });
  await assert.rejects(async () => consumptionPlan(await state(db, 'item.tasche', 1)), /Behälter/);
  // Altbestand ohne container-Feld, auf den trotzdem ein Kind zeigt: SQL-Riegel.
  await item(db, 'item.altbeutel', { quantity: 1 });
  await item(db, 'item.inhalt', { parentContainerId: 'item.altbeutel' });
  const before = await snapshot(db);
  await assertNoMutation(db, before, await run(db, consumptionPlan(await state(db, 'item.altbeutel', 1))));
});

test('Fremder, gesperrter oder kampagnenfremder Akteur sowie fremder Gegenstand: keine Wirkung', async () => {
  const db = await world();
  await item(db, 'item.verband');
  await item(db, 'item.fremd', { characterId: 'char-b', owner: 'spieler-b' });
  const before = await snapshot(db);
  const s = await state(db, 'item.verband', 1);
  // Spieler B gibt sich als Eigentümer von Charakter A aus.
  await assertNoMutation(db, before, await run(db, consumptionPlan({ ...s, actorId: 'spieler-b' })));
  // Eigener Charakter A, aber Gegenstand von B (Body auf char-a umgebogen, damit die Vorprüfung passiert).
  const foreign = await state(db, 'item.fremd', 1);
  const forged = JSON.stringify({ ...JSON.parse(foreign.item.body), characterId: 'char-a' });
  await assertNoMutation(db, before, await run(db, consumptionPlan({ ...foreign, item: { ...foreign.item, body: forged } })));
  // Kampagnenfremder Akteur mit fremder Kampagnen-ID.
  await assertNoMutation(db, before, await run(db, consumptionPlan({ ...s, campaignId: 'fremde-kampagne', clientRequestId: uid(), receiptId: 'consumption.' + uid() })));
  // Mitgliedschaft gesperrt (neue Rollentabelle hat Vorrang vor dem Altstatus).
  await db.prepare("INSERT INTO campaign_memberships(campaign_id,user_id,role,status,source,version,created_at,updated_at) VALUES(?,?,'player','blocked','manual',1,?,?)").bind(C, 'spieler-a', NOW, NOW).run();
  const blockedBefore = await snapshot(db);
  await assertNoMutation(db, blockedBefore, await run(db, consumptionPlan({ ...s, clientRequestId: uid(), receiptId: 'consumption.' + uid() })));
  await db.prepare("UPDATE campaign_memberships SET status='active',version=2 WHERE user_id='spieler-a'").run();
  // Archivierter Charakter.
  await db.prepare("UPDATE records SET body='{\"archived\":true}',version=2 WHERE id='char-a'").run();
  const archivedBefore = await snapshot(db);
  await assertNoMutation(db, archivedBefore, await run(db, consumptionPlan({ ...s, characterRevision: 2, clientRequestId: uid(), receiptId: 'consumption.' + uid() })));
});

test('Reservierung: eigener Gegenstand oder übergeordneter Behälter in offenem Angebot sperrt; abgelaufenes Angebot nicht', async () => {
  const db = await world();
  await item(db, 'item.tasche', { container: { maxContentWeightGrams: 4000 }, quantity: 1 });
  await item(db, 'item.verband', { parentContainerId: 'item.tasche' });
  await item(db, 'item.lose');
  const offer = async (ids, expiresAt = LATER) => {
    const carry = await one(db, "SELECT version FROM records WHERE id='carry.char-a'");
    const entries = [];
    for (const id of ids) { const r = await one(db, 'SELECT body,version FROM records WHERE id=?', id); const q = JSON.parse(r.body).quantity; entries.push({ id, revision: r.version, quantity: q, sourceQuantity: q, sourceBody: r.body, preview: '{}' }); }
    const p = offerPlan({ campaignId: C, actorId: 'spieler-a', recipientId: 'spieler-b', characterId: 'char-a', characterRevision: 1, carryRevision: carry.version, id: 'trade.' + uid(), rootItemId: ids[0], priceMinor: 0, expiresAt, clientRequestId: uid(), requestHash: 'o-' + uid(), now: NOW, entries });
    assert.equal((await run(db, p))[0].meta.changes, 1, 'Angebot muss angelegt werden');
  };
  // Nur der Behälter ist reserviert (Elternsperre), nicht der Inhalt selbst.
  await offer(['item.tasche']);
  let before = await snapshot(db);
  await assertNoMutation(db, before, await run(db, consumptionPlan(await state(db, 'item.verband', 1))));
  // Der Gegenstand selbst ist reserviert.
  await offer(['item.lose']);
  before = await snapshot(db);
  await assertNoMutation(db, before, await run(db, consumptionPlan(await state(db, 'item.lose', 1))));
  // Abgelaufenes Angebot sperrt nicht mehr (now nach expires_at).
  const after = await state(db, 'item.lose', 1, { now: '2026-11-21T10:00:00.000Z' });
  assert.equal((await run(db, consumptionPlan(after)))[0].meta.changes, 1);
});

test('Zwei gleichzeitige Pläne auf derselben Gegenstandsrevision: genau einer gewinnt', async () => {
  const db = await world();
  await item(db, 'item.verband');
  const a = consumptionPlan(await state(db, 'item.verband', 2));
  const b = consumptionPlan(await state(db, 'item.verband', 3));
  const results = await Promise.all([run(db, a), run(db, b)]);
  assert.deepEqual(results.map((r) => r[0].meta.changes), [1, 0]);
  assert.equal(JSON.parse((await one(db, "SELECT body FROM records WHERE id='item.verband'")).body).quantity, 3);
  assert.equal((await one(db, 'SELECT count(*) n FROM inventory_operations')).n, 1);
  assert.equal((await one(db, "SELECT count(*) n FROM world_events WHERE type='inventory.consumed'")).n, 1);
});

for (const [label, trigger] of [
  ['Entity-Update', "CREATE TRIGGER t_ignore BEFORE UPDATE OF content ON entities WHEN NEW.id='item.verband' BEGIN SELECT RAISE(IGNORE); END"],
  ['Gegenstands-Update', "CREATE TRIGGER t_ignore BEFORE UPDATE OF body ON records WHEN NEW.id='item.verband' BEGIN SELECT RAISE(IGNORE); END"],
  ['Audit-Ereignis', "CREATE TRIGGER t_ignore BEFORE INSERT ON world_events WHEN NEW.type='inventory.consumed' BEGIN SELECT RAISE(IGNORE); END"],
  ['Trageprofil-CAS', "CREATE TRIGGER t_ignore BEFORE UPDATE OF body ON records WHEN NEW.id='carry.char-a' BEGIN SELECT RAISE(IGNORE); END"],
  ['Besitzkante entfernt', "CREATE TRIGGER t_ignore AFTER UPDATE OF body ON records WHEN NEW.id='item.verband' BEGIN DELETE FROM relationships WHERE target_id='item.verband'; END"],
]) {
  test(`RAISE(IGNORE)/stille Abweichung nach der ersten Mutation (${label}): vollständiger Rollback`, async () => {
    const db = await world();
    await item(db, 'item.verband');
    db.raw.exec(trigger);
    const before = await snapshot(db);
    const plan = consumptionPlan(await state(db, 'item.verband', 2));
    await assert.rejects(run(db, plan), /CHECK constraint failed/);
    assert.deepEqual(await snapshot(db), before, 'kein Teilzustand');
  });
}

test('Belege sind unveränderlich; der neue Belegtyp und Verbrauchsereignisse bleiben aus fremdem SL-Export heraus', async () => {
  const db = await world();
  await item(db, 'item.verband');
  const s = await state(db, 'item.verband', 1);
  await run(db, consumptionPlan(s));
  assert.throws(() => db.raw.exec("UPDATE inventory_operations SET body='{}'"), /immutable/);
  assert.throws(() => db.raw.exec('DELETE FROM inventory_operations'), /immutable/);
  const x = await campaignExport(db, { id: 'gm-1', gm: true, status: 'active', role: 'campaign_owner', campaignId: C });
  const text = JSON.stringify(x);
  assert.ok(!text.includes('item.verband')); assert.ok(!text.includes(s.receiptId)); assert.ok(!text.includes('Wunde versorgt'));
  assert.deepEqual(x.inventory_operations, [], 'Integrated SL export contains no foreign consumption receipts');
  const own=await campaignExport(db,{id:'spieler-a',gm:true,status:'active',role:'campaign_owner',campaignId:C});
  assert.equal(own.inventory_operations.length,1);assert.equal(own.inventory_operations[0].id,s.receiptId);
});
