// Tests für implementation/character-trade-accept-plan.ts auf dem ECHTEN Schema:
// alle Migrationen 0000–0022 aus reference/trade-accept-current/drizzle (nur gelesen),
// inklusive echter Trigger (records -> entities, records_audit_update, Konten-CHECKs).
// Angebote werden mit dem echten offerPlan/closeOfferPlan des Snapshots angelegt,
// Konten mit dem echten adjustmentPlan. Kein Ersatzschema.
// D1-Batch = BEGIN IMMEDIATE … COMMIT/ROLLBACK. Nur synthetische Akteure (example.invalid).
// Aufruf: node --test audit/character-trade-accept.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { acceptTradePlan, tradeCategories, tradeStatuses, D1_MAX_PARAMS, D1_MAX_SQL_BYTES, D1_MAX_BOUND_BYTES, MAX_PACKAGE_BYTES } from '../server/character-trade-accept-plan.ts';
import { offerPlan, closeOfferPlan } from '../server/character-trade-plan.ts';
import { adjustmentPlan } from '../server/commerce-management-plan.ts';
import {MAX_TRADE_PACKAGE_BYTES} from '../domain/character-trade.ts';
import { inventoryCategories, inventoryStatuses } from '../domain/inventory.ts';

const DRIZZLE = new URL('../drizzle/', import.meta.url);
const plain = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
function d1() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys=ON');
  const files = readdirSync(DRIZZLE).filter((f) => f.endsWith('.sql')).sort();
  assert.equal(files.length, 23); assert.equal(files.at(-1), '0022_purchase_cancellations.sql');
  for (const f of files) raw.exec(readFileSync(new URL(f, DRIZZLE), 'utf8'));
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

const C = 'chronik-von-kleve', NOW = '2026-11-19T12:00:00.000Z', LATER = '2026-11-20T12:00:00.000Z', ACCEPT = '2026-11-19T13:00:00.000Z';
let seq = 0;
const uid = () => `00000000-0000-4000-a000-${String(++seq).padStart(12, '0')}`;
const run = (db, plan) => db.batch(plan.statements.map((s) => db.prepare(s.sql).bind(...s.params)));
const one = (db, sql, ...p) => db.prepare(sql).bind(...p).first();
const all = async (db, sql, ...p) => (await db.prepare(sql).bind(...p).all()).results;
const body = async (db, id) => JSON.parse((await one(db, 'SELECT body FROM records WHERE id=?', id)).body);

async function world() {
  const db = d1();
  db.raw.exec(`INSERT OR IGNORE INTO campaigns(id,name,created_at) VALUES('${C}','Synthetisch','${NOW}')`);
  for (const id of ['gm-1', 'spieler-a', 'spieler-b', 'spieler-c'])
    await db.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,?,?,?,'active',1,?)").bind(id, C, id + '@example.invalid', id, NOW).run();
  for (const [id, owner] of [['char-a', 'spieler-a'], ['char-b', 'spieler-b'], ['char-c', 'spieler-c']])
    await db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,'charaktere','sl',?,'{}','',1,?,?)").bind(id, C, owner, id, NOW, NOW).run();
  await db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES('carry.char-a',?,'spieler-a','inventory_carry','private','char-a','{\"profile\":\"BACKPACK_SMALL\"}','',1,?,?)").bind(C, NOW, NOW).run();
  return db;
}
const baseBody = (characterId, extra = {}) => ({
  acquisition: { kind: 'purchase', receiptId: 'purchase.privat-verkaeufer' }, characterId, category: 'Medizin', description: 'Verbandpäckchen', quantity: 1,
  status: 'Gelagert', tags: ['medizin'], slotCost: 1, unitWeightGrams: 40, catalogItemId: 'item.verbandpaeckchen', location: 'STORED', lifecycleStatus: 'ACTIVE', testData: false, ...extra,
});
async function item(db, id, extra = {}, { characterId = 'char-a', owner = 'spieler-a', visibility = 'private', title = 'Gegenstand ' + id } = {}) {
  const raw = Object.fromEntries(Object.entries(baseBody(characterId, extra)).filter(([, v]) => v !== undefined));
  const text = JSON.stringify(raw);
  await db.batch([
    db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,'inventar',?,?,?,'',1,?,?)").bind(id, C, owner, visibility, title, text, NOW, NOW),
    db.prepare("UPDATE entities SET type='ITEM',visibility=?,title=?,content=? WHERE id=?").bind(visibility, title, text, id),
    db.prepare("INSERT INTO relationships(id,campaign_id,source_id,target_id,type,visibility,created_at) VALUES(?,?,?,?,'character.owns',?,?)").bind(uid(), C, characterId, id, visibility, NOW),
  ]);
}
const bag = (extra = {}) => ({ container: { maxContentWeightGrams: 8000 }, category: 'Sonstiges', description: 'Kuriertasche', catalogItemId: 'item.kurierttasche', unitWeightGrams: 900, slotCost: 2, ...extra });
const inside = (parent, extra = {}) => ({ parentContainerId: parent, location: 'BACKPACK', status: 'Mitgeführt', ...extra });
async function file(db, id, owner, mime = 'image/webp') {
  await db.prepare("INSERT INTO files(id,campaign_id,owner_id,visibility,name,mime,size,key,created_at) VALUES(?,?,?,'private',?,?,10,?,?)").bind(id, C, owner, id, mime, 'r2/' + id, NOW).run();
}
async function credit(db, characterId, owner, delta) {
  const acc = await one(db, 'SELECT id,version,balance_minor FROM commerce_accounts WHERE character_id=?', characterId);
  await run(db, adjustmentPlan({ campaignId: C, actorId: 'gm-1', clientRequestId: uid(), requestHash: 'h-' + uid(), receiptId: 'commerce.' + uid(), now: NOW, characterId, characterRevision: 1, ownerId: owner, accountId: acc?.id ?? 'account.' + characterId, accountRevision: acc?.version ?? 0, balanceMinor: acc?.balance_minor ?? 0, deltaMinor: delta, reason: 'Synthetische Gutschrift' }));
}
/** Legt ein Angebot mit dem echten offerPlan an. quantities/previews optional je Eintrag. */
async function offer(db, ids, { priceMinor = 0, quantity, previews = {}, recipientId = 'spieler-b' } = {}) {
  const carry = await one(db, "SELECT version FROM records WHERE id='carry.char-a'");
  const entries = [];
  for (const id of ids) {
    const r = await one(db, 'SELECT body,version FROM records WHERE id=?', id), q = JSON.parse(r.body).quantity;
    entries.push({ id, revision: r.version, quantity: id === ids[0] && quantity ? quantity : q, sourceQuantity: q, sourceBody: r.body, preview: JSON.stringify(previews[id] ?? { name: id }) });
  }
  const tradeId = 'trade.' + uid();
  const r = await run(db, offerPlan({ campaignId: C, actorId: 'spieler-a', recipientId, characterId: 'char-a', characterRevision: 1, carryRevision: carry?.version ?? 0, id: tradeId, rootItemId: ids[0], priceMinor, expiresAt: LATER, clientRequestId: uid(), requestHash: 'o-' + uid(), now: NOW, entries }));
  assert.equal(r[0].meta.changes, 1, 'Angebot muss angelegt werden');
  return tradeId;
}
/** Serverseitig abgeleiteter Annahmezustand – genau so, wie der Dienst ihn aus der DB lesen würde. */
async function acceptState(db, tradeId, { buyerCharacterId = 'char-b', actorId = 'spieler-b', ...extra } = {}) {
  const t = await one(db, 'SELECT * FROM commerce_trades WHERE id=?', tradeId);
  const saved = await all(db, 'SELECT * FROM commerce_trade_items WHERE trade_id=? ORDER BY rowid', tradeId);
  const entries = [];
  for (const i of saved) { const r = await one(db, 'SELECT title,body,version FROM records WHERE id=?', i.item_id); entries.push({ id: i.item_id, title: r.title, body: i.source_body, revision: i.expected_revision, quantity: i.quantity, sourceQuantity: i.source_quantity, preview: i.preview }); }
  const ver = async (id) => (await one(db, 'SELECT version FROM records WHERE id=?', id))?.version ?? 0;
  const acct = async (c) => { const a = await one(db, 'SELECT id,version,balance_minor FROM commerce_accounts WHERE character_id=?', c); return a && { id: a.id, version: a.version, balanceMinor: a.balance_minor }; };
  const split = entries.length === 1 && entries[0].quantity < entries[0].sourceQuantity;
  const s = { campaignId: C, actorId, now: ACCEPT,
    trade: { id: t.id, expectedRevision: t.version, sellerId: t.seller_id, sellerCharacterId: t.seller_character_id, recipientId: t.recipient_id, rootItemId: t.root_item_id, priceMinor: t.price_minor, createdAt: t.created_at, expiresAt: t.expires_at },
    seller: { characterRevision: await ver(t.seller_character_id), carryRevision: await ver('carry.' + t.seller_character_id) },
    buyer: { characterId: buyerCharacterId, characterRevision: await ver(buyerCharacterId), carryRevision: await ver('carry.' + buyerCharacterId) },
    entries, clientRequestId: uid(), requestHash: 'annahme-' + uid(), buyerReceiptId: 'trade-in.' + uid(), sellerReceiptId: 'trade-out.' + uid() };
  if (split) s.splitItemId = 'item.' + uid();
  if (t.price_minor > 0) {
    s.buyerAccount = await acct(buyerCharacterId);
    s.sellerAccount = (await acct(t.seller_character_id)) ?? { initialize: true, id: 'account.' + t.seller_character_id };
  }
  return { ...s, ...extra };
}
async function snapshot(db) {
  const q = (sql) => all(db, sql);
  return {
    trades: await q('SELECT * FROM commerce_trades ORDER BY id'), tradeItems: await q('SELECT * FROM commerce_trade_items ORDER BY trade_id,item_id'),
    records: await q('SELECT id,owner_id,visibility,title,body,gm_body,version FROM records ORDER BY id'), entities: await q('SELECT id,owner_id,type,visibility,title,content,version FROM entities ORDER BY id'),
    relationships: await q('SELECT * FROM relationships ORDER BY id'), grants: await q('SELECT * FROM inventory_media_grants ORDER BY item_id,file_id,owner_id'),
    accounts: await q('SELECT * FROM commerce_accounts ORDER BY id'), receipts: await q('SELECT * FROM commerce_receipts ORDER BY id'),
    events: await q('SELECT id,type,payload FROM world_events ORDER BY id'), files: await q('SELECT * FROM files ORDER BY id'),
  };
}
async function assertNoop(db, plan) {
  const before = await snapshot(db);
  const r = await run(db, plan);
  assert.equal(r[0].meta.changes, 0, 'Statusriegel darf nicht greifen');
  assert.deepEqual(await snapshot(db), before, 'keine Änderung erlaubt');
}
const totalMoney = async (db) => (await one(db, 'SELECT coalesce(sum(balance_minor),0) s FROM commerce_accounts')).s;

// ---------------------------------------------------------------------------------------------

test('Kategorien und Status spiegeln domain/inventory.ts des Snapshots', () => {
  assert.deepEqual([...tradeCategories], [...inventoryCategories]);
  assert.deepEqual([...tradeStatuses], [...inventoryStatuses]);
});

test('Geschenk eines ganzen Gegenstands: Eigentum, Entity, Kante, Herkunft, zwei Belege, keine Konten', async () => {
  const db = await world();
  await item(db, 'item.verband', { quantity: 3 });
  const tradeId = await offer(db, ['item.verband']);
  const s = await acceptState(db, tradeId);
  const r = await run(db, acceptTradePlan(s));
  assert.equal(r[0].meta.changes, 1);
  const rec = await one(db, "SELECT owner_id,visibility,version,body FROM records WHERE id='item.verband'");
  assert.deepEqual([rec.owner_id, rec.visibility, rec.version], ['spieler-b', 'private', 2]);
  const b = JSON.parse(rec.body);
  assert.deepEqual(b.acquisition, { kind: 'trade', tradeId, sourceItemId: 'item.verband' });
  assert.ok(!rec.body.includes('purchase.privat-verkaeufer'), 'Kaufbeleg des Verkäufers nie im Käufer-Body');
  assert.deepEqual([b.characterId, b.quantity, b.location, b.status, b.lifecycleStatus], ['char-b', 3, 'STORED', 'Gelagert', 'ACTIVE']);
  const e = await one(db, "SELECT owner_id,visibility,content,version FROM entities WHERE id='item.verband'");
  assert.deepEqual([e.owner_id, e.visibility, e.content, e.version], ['spieler-b', 'private', rec.body, 2]);
  assert.deepEqual(await all(db, "SELECT source_id,visibility FROM relationships WHERE target_id='item.verband'"), [{ source_id: 'char-b', visibility: 'private' }]);
  const t = await one(db, 'SELECT status,version,accepted_character_id,integrity FROM commerce_trades WHERE id=?', tradeId);
  assert.deepEqual(t, { status: 'accepted', version: 2, accepted_character_id: 'char-b', integrity: 1 });
  assert.equal((await one(db, 'SELECT count(*) n FROM commerce_accounts')).n, 0, 'Geschenk legt keine Konten an');
  const rc = await all(db, "SELECT actor_id,client_request_id,body FROM commerce_receipts WHERE kind='trade' ORDER BY actor_id");
  assert.deepEqual(rc.map((x) => [x.actor_id, x.client_request_id]), [['spieler-a', 'trade-sale:' + tradeId], ['spieler-b', s.clientRequestId]]);
  for (const x of rc) assert.ok(!/balance/i.test(x.body), 'Geschenkbeleg ohne Salden');
  // Trageprofile: Verkäufer 2→3, Käufer neu angelegt 0→1
  assert.equal((await one(db, "SELECT version FROM records WHERE id='carry.char-a'")).version, 3);
  assert.equal((await one(db, "SELECT version FROM records WHERE id='carry.char-b'")).version, 1);
});

test('Teilstapel gegen Euro: Quelle behält Herkunft, neue Kennung mit Handelsherkunft, Geld erhalten, Versionen +1, Verkäuferkonto neu bei 0', async () => {
  const db = await world();
  await item(db, 'item.munition', { quantity: 20, category: 'Verbrauchsgegenstand', description: '9mm', catalogItemId: 'item.munition-9mm' });
  await credit(db, 'char-b', 'spieler-b', 10000);
  const tradeId = await offer(db, ['item.munition'], { priceMinor: 2500, quantity: 8 });
  const s = await acceptState(db, tradeId);
  assert.deepEqual(s.sellerAccount, { initialize: true, id: 'account.char-a' });
  const sourceBefore = await body(db, 'item.munition'), money = await totalMoney(db);
  const plan = acceptTradePlan(s);
  assert.equal((await run(db, plan))[0].meta.changes, 1);
  assert.deepEqual(await body(db, 'item.munition'), { ...sourceBefore, quantity: 12 }, 'Quelle: nur Menge, Herkunft unverändert');
  assert.equal((await one(db, "SELECT owner_id FROM records WHERE id='item.munition'")).owner_id, 'spieler-a');
  const fresh = await body(db, s.splitItemId);
  assert.deepEqual([fresh.quantity, fresh.characterId, fresh.acquisition], [8, 'char-b', { kind: 'trade', tradeId, sourceItemId: 'item.munition' }]);
  assert.equal((await one(db, 'SELECT type,owner_id,visibility FROM entities WHERE id=?', s.splitItemId)).type, 'ITEM');
  assert.equal(await totalMoney(db), money, 'Geldsumme bleibt gleich');
  const acc = await all(db, 'SELECT character_id,owner_id,balance_minor,version FROM commerce_accounts ORDER BY character_id');
  assert.deepEqual(acc, [{ character_id: 'char-a', owner_id: 'spieler-a', balance_minor: 2500, version: 2 }, { character_id: 'char-b', owner_id: 'spieler-b', balance_minor: 7500, version: 2 }]);
  // Belege: jeweils eigener Charakter und nur eigene Salden
  const buyer = JSON.parse((await one(db, 'SELECT body FROM commerce_receipts WHERE id=?', s.buyerReceiptId)).body);
  const seller = JSON.parse((await one(db, 'SELECT body FROM commerce_receipts WHERE id=?', s.sellerReceiptId)).body);
  assert.deepEqual([buyer.characterId, buyer.direction, buyer.balanceBeforeMinor, buyer.balanceAfterMinor], ['char-b', 'incoming', 10000, 7500]);
  assert.deepEqual([seller.characterId, seller.direction, seller.balanceBeforeMinor, seller.balanceAfterMinor], ['char-a', 'outgoing', 0, 2500]);
  assert.ok(!JSON.stringify(buyer).includes('char-a') && !JSON.stringify(seller).includes('char-b'), 'kein fremder Charakter im eigenen Beleg');
  assert.ok(!JSON.stringify(buyer).includes('purchase.privat-verkaeufer'));
  const ev = await one(db, "SELECT id,payload FROM world_events WHERE type='commerce.trade.accepted'");
  assert.equal(ev.id, s.buyerReceiptId); assert.ok(!/balance|minor|description|9mm|purchase/i.test(ev.payload), ev.payload);
});

test('Verschachtelte Tasche: alle Identitäten, Elternbezüge und kanonische Platzierung; Wurzel ins Lager', async () => {
  const db = await world();
  await item(db, 'item.tasche', bag());
  await item(db, 'item.etui', bag({ container: { maxContentWeightGrams: 1000 }, unitWeightGrams: 100, ...inside('item.tasche') }));
  await item(db, 'item.dietrich', inside('item.etui', { category: 'Werkzeug', bodySlot: undefined }));
  await item(db, 'item.verband', inside('item.tasche', { quantity: 2 }));
  const tradeId = await offer(db, ['item.tasche', 'item.etui', 'item.dietrich', 'item.verband']);
  assert.equal((await run(db, acceptTradePlan(await acceptState(db, tradeId))))[0].meta.changes, 1);
  for (const [id, parent] of [['item.tasche', undefined], ['item.etui', 'item.tasche'], ['item.dietrich', 'item.etui'], ['item.verband', 'item.tasche']]) {
    const b = await body(db, id);
    assert.equal((await one(db, 'SELECT owner_id FROM records WHERE id=?', id)).owner_id, 'spieler-b');
    assert.equal(b.parentContainerId, parent, id);
    assert.deepEqual([b.location, b.status], parent ? ['BACKPACK', 'Mitgeführt'] : ['STORED', 'Gelagert'], id);
    assert.equal(b.characterId, 'char-b');
  }
  assert.equal((await body(db, 'item.verband')).quantity, 2);
  assert.deepEqual((await body(db, 'item.etui')).container, { maxContentWeightGrams: 1000 });
});

test('Veralteter, fremder, gesperrter oder inaktiver Zustand: keine Wirkung', async () => {
  const db = await world();
  await item(db, 'item.verband');
  const tradeId = await offer(db, ['item.verband']);
  const s = await acceptState(db, tradeId);
  await assertNoop(db, acceptTradePlan({ ...s, trade: { ...s.trade, expectedRevision: 2 } }));
  await assertNoop(db, acceptTradePlan({ ...s, seller: { ...s.seller, carryRevision: 1 } }));
  await assertNoop(db, acceptTradePlan({ ...s, seller: { ...s.seller, characterRevision: 2 } }));
  await assertNoop(db, acceptTradePlan({ ...s, buyer: { ...s.buyer, carryRevision: 4 } }));
  // fremder Zielcharakter (gehört spieler-c)
  await assertNoop(db, acceptTradePlan(await acceptState(db, tradeId, { buyerCharacterId: 'char-c' })));
  // Dritter darf nicht annehmen; Empfänger lässt sich nicht umbiegen
  assert.throws(() => acceptTradePlan({ ...s, actorId: 'spieler-c' }), /benannte Empfänger/);
  await assertNoop(db, acceptTradePlan({ ...s, actorId: 'spieler-c', trade: { ...s.trade, recipientId: 'spieler-c' }, buyer: { characterId: 'char-c', characterRevision: 1, carryRevision: 0 } }));
  // falscher Preis/Verkäufer im Zustand
  await assertNoop(db, acceptTradePlan({ ...s, trade: { ...s.trade, sellerId: 'spieler-c' } }));
  // gesperrte Mitgliedschaft (kanonische Tabelle hat Vorrang vor dem Altstatus)
  await db.prepare("INSERT INTO campaign_memberships(campaign_id,user_id,role,status,source,version,created_at,updated_at) VALUES(?,?,'player','blocked','manual',1,?,?)").bind(C, 'spieler-b', NOW, NOW).run();
  await assertNoop(db, acceptTradePlan({ ...s, clientRequestId: uid() }));
  await db.prepare("UPDATE campaign_memberships SET status='active',version=2 WHERE user_id='spieler-b'").run();
  // Verkäufer gesperrt
  await db.prepare("INSERT INTO campaign_memberships(campaign_id,user_id,role,status,source,version,created_at,updated_at) VALUES(?,?,'player','blocked','manual',1,?,?)").bind(C, 'spieler-a', NOW, NOW).run();
  await assertNoop(db, acceptTradePlan({ ...s, clientRequestId: uid() }));
  await db.prepare("UPDATE campaign_memberships SET status='active',version=2 WHERE user_id='spieler-a'").run();
  // archivierter Zielcharakter
  await db.prepare("UPDATE records SET body='{\"archived\":true}',version=2 WHERE id='char-b'").run();
  await assertNoop(db, acceptTradePlan(await acceptState(db, tradeId)));
  await db.prepare("UPDATE records SET body='{}',version=3 WHERE id='char-b'").run();
  // abgelaufen bzw. nicht kanonische Zeit: Vorabablehnung
  assert.throws(() => acceptTradePlan({ ...s, now: '2026-11-21T00:00:00.000Z' }), /nicht \(mehr\) annehmbar/);
  assert.throws(() => acceptTradePlan({ ...s, now: '2026-11-19 13:00:00' }), /kanonischer/);
  // abgelehnt bzw. zurückgenommen: Statusriegel greift nicht
  await run(db, closeOfferPlan({ campaignId: C, actorId: 'spieler-b', now: NOW, id: tradeId, expectedRevision: 1, action: 'rejected' }));
  await assertNoop(db, acceptTradePlan(await acceptState(db, tradeId)));
});

test('Abweichende Angebotsschnappschüsse oder veränderte Quelle: keine Wirkung', async () => {
  const db = await world();
  await item(db, 'item.tasche', bag());
  await item(db, 'item.verband', inside('item.tasche'));
  const tradeId = await offer(db, ['item.tasche', 'item.verband'], { previews: { 'item.tasche': { name: 'Tasche' } } });
  const s = await acceptState(db, tradeId);
  await assertNoop(db, acceptTradePlan({ ...s, entries: s.entries.map((e, i) => (i === 0 ? { ...e, preview: '{"name":"Tasche (anders)"}' } : e)) }));
  await assertNoop(db, acceptTradePlan({ ...s, entries: s.entries.map((e, i) => (i === 0 ? { ...e, title: 'Umbenannt' } : e)) }));
  await assertNoop(db, acceptTradePlan({ ...s, entries: s.entries.map((e, i) => (i === 1 ? { ...e, revision: 2 } : e)) }));
  // fehlender Eintrag (Paket unvollständig gegenüber gespeichertem Angebot) – Root allein
  await assertNoop(db, acceptTradePlan({ ...s, entries: [s.entries[0]] }));
  // Quelle nach dem Angebot verändert (umgeht T1 direkt in SQL)
  const changed = JSON.stringify({ ...JSON.parse(s.entries[1].body), description: 'geändert' });
  await db.prepare("UPDATE records SET body=?,version=2 WHERE id='item.verband'").bind(changed).run();
  await assertNoop(db, acceptTradePlan(await acceptState(db, tradeId)));
});

test('Unbekannte, private oder mehrdeutige Quellfelder werden vor der Übertragung abgelehnt', async () => {
  for (const [label, extra] of [['weightKg', { weightKg: 0.04 }], ['Altfeld', { legacyNotes: 'privat' }], ['interner Marker', { _inventoryMutation: 'x' }], ['gmBody', { gmBody: 'SL' }]]) {
    const db = await world();
    await item(db, 'item.alt', extra);
    const tradeId = await offer(db, ['item.alt']);
    assert.throws(() => acceptTradePlan(acceptStateSync(db, tradeId)), /Nicht übertragbare Felder/, label);
  }
});
// Synchroner Zugriff für throws-Tests (node:sqlite ist synchron).
function acceptStateSync(db, tradeId) {
  const t = db.raw.prepare('SELECT * FROM commerce_trades WHERE id=?').get(tradeId);
  const entries = db.raw.prepare('SELECT * FROM commerce_trade_items WHERE trade_id=?').all(tradeId).map((i) => ({ id: i.item_id, title: db.raw.prepare('SELECT title FROM records WHERE id=?').get(i.item_id).title, body: i.source_body, revision: i.expected_revision, quantity: i.quantity, sourceQuantity: i.source_quantity, preview: i.preview }));
  return { campaignId: C, actorId: 'spieler-b', now: ACCEPT, trade: { id: t.id, expectedRevision: t.version, sellerId: t.seller_id, sellerCharacterId: t.seller_character_id, recipientId: t.recipient_id, rootItemId: t.root_item_id, priceMinor: t.price_minor, createdAt: t.created_at, expiresAt: t.expires_at }, seller: { characterRevision: 1, carryRevision: 2 }, buyer: { characterId: 'char-b', characterRevision: 1, carryRevision: 0 }, entries, clientRequestId: uid(), requestHash: 'h', buyerReceiptId: 'in.' + uid(), sellerReceiptId: 'out.' + uid() };
}

test('Fehlendes oder zusätzliches Kind (auch archiviert) unter der Tasche: keine Wirkung', async () => {
  const db = await world();
  await item(db, 'item.tasche', bag());
  await item(db, 'item.verband', inside('item.tasche'));
  // archivierter Altinhalt existiert schon vor dem Angebot, ist aber nicht Teil des Pakets
  await item(db, 'item.archiv', inside('item.tasche', { lifecycleStatus: 'ARCHIVED' }));
  const t1 = await offer(db, ['item.tasche', 'item.verband']);
  await assertNoop(db, acceptTradePlan(await acceptState(db, t1)));
  await run(db, closeOfferPlan({ campaignId: C, actorId: 'spieler-a', now: NOW, id: t1, expectedRevision: 1, action: 'cancelled' }));
  await db.prepare("UPDATE records SET body=json_remove(body,'$.parentContainerId'),version=2 WHERE id='item.archiv'").run();
  // neues Kind nach dem Angebot (T1-Umgehung direkt in SQL), aktiv und fremder Besitzer
  const t2 = await offer(db, ['item.tasche', 'item.verband']);
  await item(db, 'item.nachgepackt', inside('item.tasche'), { characterId: 'char-c', owner: 'spieler-c' });
  await assertNoop(db, acceptTradePlan(await acceptState(db, t2)));
  // Paket ohne Elternkette im Zustand (Kind ohne Behälter im Paket) wird vorab abgelehnt
  const s = await acceptState(db, t2);
  assert.throws(() => acceptTradePlan({ ...s, entries: [s.entries[1], s.entries[0]].reverse().slice(1), trade: { ...s.trade, rootItemId: 'item.verband' } }), /Wurzel muss gelagert/);
});

test('Teilstapel nur ohne Kind, Eltern und Behälter', async () => {
  const db = await world();
  await item(db, 'item.verband', { quantity: 5 });
  await item(db, 'item.kind', inside('item.verband'));
  const tradeId = await offer(db, ['item.verband'], { quantity: 2 });
  await assertNoop(db, acceptTradePlan(await acceptState(db, tradeId)));
  const s = await acceptState(db, tradeId);
  assert.throws(() => acceptTradePlan({ ...s, splitItemId: undefined }), /neuer Gegenstand/);
  assert.throws(() => acceptTradePlan({ ...s, splitItemId: 'item.verband' }), /kollidiert/);
});

test('Bild: fehlende Berechtigung oder falscher Dateityp blockiert; ohne Freigabe kein Bild und alte Freigaben entfernt', async () => {
  const db = await world();
  await file(db, 'file.fremd', 'spieler-c'); await file(db, 'file.pdf', 'spieler-a', 'application/pdf'); await file(db, 'file.eigen', 'spieler-a');
  await item(db, 'item.foto', { imageFileId: 'file.fremd' });
  const t1 = await offer(db, ['item.foto'], { previews: { 'item.foto': { name: 'Foto', imageFileId: 'file.fremd' } } });
  await assertNoop(db, acceptTradePlan(await acceptState(db, t1)));
  await item(db, 'item.pdf', { imageFileId: 'file.pdf' });
  const t2 = await offer(db, ['item.pdf'], { previews: { 'item.pdf': { imageFileId: 'file.pdf' } } });
  await assertNoop(db, acceptTradePlan(await acceptState(db, t2)));
  // Vorschau mit anderem Bild als der Gegenstand: Vorabablehnung
  const s = await acceptState(db, t2);
  assert.throws(() => acceptTradePlan({ ...s, entries: [{ ...s.entries[0], preview: '{"imageFileId":"file.eigen"}' }] }), /Bildfreigabe/);
  // Ohne Freigabe: Bild entfällt, auch alte Freigaben für den Gegenstand werden entfernt
  await item(db, 'item.privatfoto', { imageFileId: 'file.eigen' });
  await db.prepare("INSERT INTO inventory_media_grants(campaign_id,item_id,file_id,owner_id,trade_id,created_at) VALUES(?,?,?,?,?,?)").bind(C, 'item.privatfoto', 'file.eigen', 'spieler-c', t1, NOW).run();
  const t3 = await offer(db, ['item.privatfoto']);
  assert.equal((await run(db, acceptTradePlan(await acceptState(db, t3))))[0].meta.changes, 1);
  assert.equal((await body(db, 'item.privatfoto')).imageFileId, undefined);
  assert.equal((await one(db, "SELECT count(*) n FROM inventory_media_grants WHERE item_id='item.privatfoto'")).n, 0);
  assert.ok(await one(db, "SELECT 1 FROM files WHERE id='file.eigen'"), 'Datei selbst bleibt erhalten');
});

test('Bild mit Freigabe: Käuferberechtigung mit Handelsbezug, Altberechtigungen fremder Vorbesitzer entfernt; Weitergabe per Grant', async () => {
  const db = await world();
  await file(db, 'file.eigen', 'spieler-a');
  await item(db, 'item.foto', { imageFileId: 'file.eigen' });
  const old = await offer(db, ['item.foto'], { recipientId: 'spieler-c' });
  await run(db, closeOfferPlan({ campaignId: C, actorId: 'spieler-a', now: NOW, id: old, expectedRevision: 1, action: 'cancelled' }));
  await db.prepare("INSERT INTO inventory_media_grants(campaign_id,item_id,file_id,owner_id,trade_id,created_at) VALUES(?,?,?,?,?,?)").bind(C, 'item.foto', 'file.eigen', 'spieler-c', old, NOW).run();
  const tradeId = await offer(db, ['item.foto'], { previews: { 'item.foto': { name: 'Foto', imageFileId: 'file.eigen' } } });
  assert.equal((await run(db, acceptTradePlan(await acceptState(db, tradeId))))[0].meta.changes, 1);
  assert.equal((await body(db, 'item.foto')).imageFileId, 'file.eigen');
  assert.deepEqual(await all(db, "SELECT owner_id,trade_id,created_at FROM inventory_media_grants WHERE item_id='item.foto'"), [{ owner_id: 'spieler-b', trade_id: tradeId, created_at: ACCEPT }]);
  // Weitergabe B -> C: B ist nicht Dateieigentümer, aber besitzt die Grant für genau dieses Item
  const carryB = (await one(db, "SELECT version FROM records WHERE id='carry.char-b'")).version;
  // Für die Weitergabe muss das Item im Lager liegen – das ist es (Wurzel kommt ins Ziellager).
  const r = await one(db, "SELECT body,version FROM records WHERE id='item.foto'");
  const t2 = 'trade.' + uid();
  const op = offerPlan({ campaignId: C, actorId: 'spieler-b', recipientId: 'spieler-c', characterId: 'char-b', characterRevision: 1, carryRevision: carryB, id: t2, rootItemId: 'item.foto', priceMinor: 0, expiresAt: LATER, clientRequestId: uid(), requestHash: 'o', now: NOW,
    entries: [{ id: 'item.foto', revision: r.version, quantity: 1, sourceQuantity: 1, sourceBody: r.body, preview: '{"imageFileId":"file.eigen"}' }] });
  // Der neue Body trägt acquisition kind 'trade' – erlaubtes Feld, darf weitergegeben werden.
  assert.equal((await run(db, op))[0].meta.changes, 1);
  const s2 = await acceptState(db, t2, { buyerCharacterId: 'char-c', actorId: 'spieler-c' });
  assert.equal((await run(db, acceptTradePlan(s2)))[0].meta.changes, 1);
  assert.deepEqual(await all(db, "SELECT owner_id,trade_id FROM inventory_media_grants WHERE item_id='item.foto'"), [{ owner_id: 'spieler-c', trade_id: t2 }]);
  assert.deepEqual((await body(db, 'item.foto')).acquisition, { kind: 'trade', tradeId: t2, sourceItemId: 'item.foto' });
});

test('Teilstapel mit Bild: Quellfreigaben bleiben, neuer Gegenstand erhält eigene Käuferfreigabe', async () => {
  const db = await world();
  await file(db, 'file.eigen', 'spieler-a');
  await item(db, 'item.munition', { quantity: 10, imageFileId: 'file.eigen' });
  const tradeId = await offer(db, ['item.munition'], { quantity: 4, previews: { 'item.munition': { imageFileId: 'file.eigen' } } });
  await db.prepare("INSERT INTO inventory_media_grants(campaign_id,item_id,file_id,owner_id,trade_id,created_at) VALUES(?,?,?,?,?,?)").bind(C, 'item.munition', 'file.eigen', 'spieler-c', tradeId, NOW).run();
  const s = await acceptState(db, tradeId);
  assert.equal((await run(db, acceptTradePlan(s)))[0].meta.changes, 1);
  assert.deepEqual(await all(db, "SELECT owner_id FROM inventory_media_grants WHERE item_id='item.munition'"), [{ owner_id: 'spieler-c' }], 'Quellfreigaben unverändert');
  assert.deepEqual(await all(db, 'SELECT owner_id,file_id FROM inventory_media_grants WHERE item_id=?', s.splitItemId), [{ owner_id: 'spieler-b', file_id: 'file.eigen' }]);
  assert.equal((await body(db, 'item.munition')).imageFileId, 'file.eigen');
});

test('Konten: zu wenig Guthaben, Überlauf, fremdes Konto, veralteter Saldo, Konto beim Geschenk', async () => {
  const db = await world();
  await item(db, 'item.verband');
  await credit(db, 'char-b', 'spieler-b', 1000);
  await credit(db, 'char-c', 'spieler-c', 99999);
  const tradeId = await offer(db, ['item.verband'], { priceMinor: 2500 });
  const s = await acceptState(db, tradeId);
  assert.throws(() => acceptTradePlan(s), /Guthaben reicht nicht/);
  // fremdes Konto (gehört char-c/spieler-c) als Käuferkonto
  const foreign = await one(db, "SELECT id,version,balance_minor FROM commerce_accounts WHERE character_id='char-c'");
  await assertNoop(db, acceptTradePlan({ ...s, buyerAccount: { id: foreign.id, version: foreign.version, balanceMinor: foreign.balance_minor } }));
  await credit(db, 'char-b', 'spieler-b', 5000);
  const ok = await acceptState(db, tradeId);
  await assertNoop(db, acceptTradePlan({ ...ok, buyerAccount: { ...ok.buyerAccount, balanceMinor: ok.buyerAccount.balanceMinor + 1, version: ok.buyerAccount.version } }));
  // Verkäufer als „neu einzurichten“ gemeldet, obwohl schon ein Konto existiert
  await credit(db, 'char-a', 'spieler-a', 1);
  await assertNoop(db, acceptTradePlan({ ...ok, sellerAccount: { initialize: true, id: 'account.neu' } }));
  // fremdes Verkäuferkonto
  await assertNoop(db, acceptTradePlan({ ...(await acceptState(db, tradeId)), sellerAccount: { id: foreign.id, version: foreign.version, balanceMinor: foreign.balance_minor } }));
  // Überlauf beim Verkäufer
  const near = await acceptState(db, tradeId);
  assert.throws(() => acceptTradePlan({ ...near, sellerAccount: { ...near.sellerAccount, balanceMinor: 9_000_000_000_000 - 100 } }), /Gutschrift/);
  // Geschenk mit Kontoangaben wird abgelehnt
  await item(db, 'item.zweit');
  const g = await acceptState(db, await offer(db, ['item.zweit']));
  assert.throws(() => acceptTradePlan({ ...g, buyerAccount: s.buyerAccount }), /Geschenk/);
});

test('Wiederholte Annahme mit frischem Plan: keine zweite Übertragung; Originalbeleg über Anfragekennung', async () => {
  const db = await world();
  await item(db, 'item.verband');
  await credit(db, 'char-b', 'spieler-b', 5000);
  const tradeId = await offer(db, ['item.verband'], { priceMinor: 500 });
  const s = await acceptState(db, tradeId);
  const first = acceptTradePlan(s);
  assert.equal((await run(db, first))[0].meta.changes, 1);
  const again = acceptTradePlan({ ...s, buyerReceiptId: 'trade-in.' + uid(), sellerReceiptId: 'trade-out.' + uid() });
  assert.notEqual(again.operationId, first.operationId);
  await assertNoop(db, again);
  await assertNoop(db, acceptTradePlan(await acceptState(db, tradeId, { clientRequestId: s.clientRequestId })));
  assert.deepEqual(await one(db, 'SELECT id FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?', C, 'spieler-b', s.clientRequestId), { id: s.buyerReceiptId });
  // Vertragswidrig wiederverwendetes Planobjekt scheitert geschlossen (Fehler + Rollback), ohne Wirkung
  const before = await snapshot(db);
  await assert.rejects(run(db, first));
  assert.deepEqual(await snapshot(db), before);
});

test('Konkurrenz: Annahme gegen Rücknahme und zwei Annahmen auf derselben Revision – genau ein Gewinner', async () => {
  for (const order of ['accept-first', 'cancel-first']) {
    const db = await world();
    await item(db, 'item.verband');
    const tradeId = await offer(db, ['item.verband']);
    const accept = acceptTradePlan(await acceptState(db, tradeId));
    const cancel = closeOfferPlan({ campaignId: C, actorId: 'spieler-a', now: NOW, id: tradeId, expectedRevision: 1, action: 'cancelled' });
    const results = order === 'accept-first' ? [await run(db, accept), await run(db, cancel)] : [await run(db, cancel), await run(db, accept)];
    assert.deepEqual(results.map((r) => r[0].meta.changes), [1, 0], order);
    const status = (await one(db, 'SELECT status FROM commerce_trades WHERE id=?', tradeId)).status;
    assert.equal(status, order === 'accept-first' ? 'accepted' : 'cancelled');
    assert.equal((await one(db, "SELECT owner_id FROM records WHERE id='item.verband'")).owner_id, order === 'accept-first' ? 'spieler-b' : 'spieler-a');
  }
  const db = await world();
  await item(db, 'item.verband');
  await credit(db, 'char-b', 'spieler-b', 5000);
  const tradeId = await offer(db, ['item.verband'], { priceMinor: 700 });
  const a = acceptTradePlan(await acceptState(db, tradeId)), b = acceptTradePlan(await acceptState(db, tradeId));
  const res = await Promise.all([run(db, a), run(db, b)]);
  assert.deepEqual(res.map((r) => r[0].meta.changes), [1, 0]);
  assert.equal((await one(db, "SELECT balance_minor b FROM commerce_accounts WHERE character_id='char-b'")).b, 4300, 'nur eine Zahlung');
  assert.equal((await one(db, "SELECT count(*) n FROM commerce_receipts WHERE kind='trade'")).n, 2);
});

// --- RAISE(IGNORE) nach der ersten Mutation: jeder bedeutsame Write rollt alles zurück ---------
async function wholePaidImageFixture() {
  const db = await world();
  await file(db, 'file.eigen', 'spieler-a');
  await item(db, 'item.tasche', bag({ imageFileId: 'file.eigen' }));
  await item(db, 'item.verband', inside('item.tasche'));
  await credit(db, 'char-b', 'spieler-b', 9000);
  const tradeId = await offer(db, ['item.tasche', 'item.verband'], { priceMinor: 1200, previews: { 'item.tasche': { imageFileId: 'file.eigen' } } });
  await db.prepare("INSERT INTO inventory_media_grants(campaign_id,item_id,file_id,owner_id,trade_id,created_at) VALUES(?,?,?,?,?,?)").bind(C, 'item.verband', 'file.eigen', 'spieler-c', tradeId, NOW).run();
  return { db, state: await acceptState(db, tradeId) };
}
async function splitPaidFixture() {
  const db = await world();
  await item(db, 'item.munition', { quantity: 10 });
  await credit(db, 'char-b', 'spieler-b', 9000);
  await credit(db, 'char-a', 'spieler-a', 100);
  const tradeId = await offer(db, ['item.munition'], { priceMinor: 300, quantity: 3 });
  return { db, state: await acceptState(db, tradeId) };
}
const ignoreCases = [
  ['Käuferbelastung', wholePaidImageFixture, "BEFORE UPDATE OF balance_minor ON commerce_accounts WHEN OLD.character_id='char-b' BEGIN SELECT RAISE(IGNORE); END"],
  ['Verkäufergutschrift', wholePaidImageFixture, "BEFORE UPDATE OF balance_minor ON commerce_accounts WHEN OLD.character_id='char-a' BEGIN SELECT RAISE(IGNORE); END"],
  ['Verkäuferkonto-Einrichtung', wholePaidImageFixture, "BEFORE INSERT ON commerce_accounts BEGIN SELECT RAISE(IGNORE); END"],
  ['Verkäufer-Trageprofil', wholePaidImageFixture, "BEFORE UPDATE OF body ON records WHEN OLD.id='carry.char-a' BEGIN SELECT RAISE(IGNORE); END"],
  ['Käufer-Trageprofil', wholePaidImageFixture, "BEFORE UPDATE OF body ON records WHEN OLD.id='carry.char-b' BEGIN SELECT RAISE(IGNORE); END"],
  ['Gegenstands-Record', wholePaidImageFixture, "BEFORE UPDATE OF owner_id ON records WHEN OLD.id='item.verband' BEGIN SELECT RAISE(IGNORE); END"],
  ['Entity', wholePaidImageFixture, "BEFORE UPDATE OF content ON entities WHEN OLD.id='item.verband' BEGIN SELECT RAISE(IGNORE); END"],
  ['Besitzkante', wholePaidImageFixture, "BEFORE UPDATE ON relationships WHEN OLD.target_id='item.verband' BEGIN SELECT RAISE(IGNORE); END"],
  ['Altfreigabe löschen', wholePaidImageFixture, "BEFORE DELETE ON inventory_media_grants BEGIN SELECT RAISE(IGNORE); END"],
  ['Käuferfreigabe anlegen', wholePaidImageFixture, "BEFORE INSERT ON inventory_media_grants BEGIN SELECT RAISE(IGNORE); END"],
  ['Käuferbeleg', wholePaidImageFixture, "BEFORE INSERT ON commerce_receipts WHEN NEW.actor_id='spieler-b' BEGIN SELECT RAISE(IGNORE); END"],
  ['Verkäuferbeleg', wholePaidImageFixture, "BEFORE INSERT ON commerce_receipts WHEN NEW.actor_id='spieler-a' BEGIN SELECT RAISE(IGNORE); END"],
  ['Audit-Ereignis', wholePaidImageFixture, "BEFORE INSERT ON world_events WHEN NEW.type='commerce.trade.accepted' BEGIN SELECT RAISE(IGNORE); END"],
  ['Kind nachträglich ausgehängt', wholePaidImageFixture, "AFTER UPDATE OF owner_id ON records WHEN NEW.id='item.verband' BEGIN UPDATE records SET body=json_remove(body,'$.parentContainerId') WHERE id='item.verband'; END"],
  ['Teil: Quellrest', splitPaidFixture, "BEFORE UPDATE OF body ON records WHEN OLD.id='item.munition' BEGIN SELECT RAISE(IGNORE); END"],
  ['Teil: Quell-Entity', splitPaidFixture, "BEFORE UPDATE OF content ON entities WHEN OLD.id='item.munition' BEGIN SELECT RAISE(IGNORE); END"],
  ['Teil: neuer Record', splitPaidFixture, "BEFORE INSERT ON records WHEN NEW.kind='inventar' BEGIN SELECT RAISE(IGNORE); END"],
  ['Teil: neue Entity', splitPaidFixture, "BEFORE UPDATE OF content ON entities WHEN OLD.id<>'item.munition' AND OLD.type='LEGACY' BEGIN SELECT RAISE(IGNORE); END"],
  ['Teil: neue Besitzkante', splitPaidFixture, "BEFORE INSERT ON relationships BEGIN SELECT RAISE(IGNORE); END"],
  ['Teil: Käuferbelastung', splitPaidFixture, "BEFORE UPDATE OF balance_minor ON commerce_accounts WHEN OLD.character_id='char-b' BEGIN SELECT RAISE(IGNORE); END"],
];
for (const [label, fixture, trigger] of ignoreCases) {
  test(`RAISE(IGNORE) ${label}: Integritätsprüfung rollt Geld, Eigentum und alles andere vollständig zurück`, async () => {
    const { db, state } = await fixture();
    const before = await snapshot(db);
    db.raw.exec('CREATE TRIGGER t_ignore ' + trigger);
    // Ein ignorierter neuer Record lässt schon die Besitzkante am Fremdschlüssel scheitern – ebenfalls Vollrollback.
    await assert.rejects(run(db, acceptTradePlan(state)), /CHECK constraint failed|FOREIGN KEY constraint failed/);
    db.raw.exec('DROP TRIGGER t_ignore');
    assert.deepEqual(await snapshot(db), before, 'kein Teilzustand');
    // Gegenprobe: ohne Störung gelingt dieselbe Annahme mit frischem Plan
    assert.equal((await run(db, acceptTradePlan({ ...state, clientRequestId: uid() })))[0].meta.changes, 1);
  });
}

test('Gespeichertes Paket enthält mehr als der Zustand, Zweitangebot auf dieselbe Quelle oder belegte neue Kennung: keine Wirkung', async () => {
  const db = await world();
  await item(db, 'item.verband', { quantity: 4 });
  await item(db, 'item.extra');
  const tradeId = await offer(db, ['item.verband'], { quantity: 2 });
  const s = await acceptState(db, tradeId);
  // zusätzlicher gespeicherter Eintrag (direkt in SQL, simuliert beschädigte/umgangene Daten), den der Zustand nicht nennt
  const extra = await one(db, "SELECT body,version FROM records WHERE id='item.extra'");
  await db.prepare("INSERT INTO commerce_trade_items(campaign_id,trade_id,item_id,expected_revision,quantity,source_quantity,source_body,preview) VALUES(?,?,?,?,1,1,?,'{}')").bind(C, tradeId, 'item.extra', extra.version, extra.body).run();
  await assertNoop(db, acceptTradePlan(s));
  db.raw.exec(`DELETE FROM commerce_trade_items WHERE item_id='item.extra'`);
  // zweites offenes, nicht abgelaufenes Angebot auf dieselbe Quelle (Umgehung der Angebotssperre)
  db.raw.exec(`INSERT INTO commerce_trades(id,campaign_id,seller_id,recipient_id,seller_character_id,root_item_id,client_request_id,request_hash,price_minor,status,version,expires_at,created_at,updated_at,operation_id,integrity) VALUES('trade.zweit','${C}','spieler-a','spieler-c','char-a','item.verband','x','x',0,'offered',1,'${LATER}','${NOW}','${NOW}','op',1)`);
  db.raw.exec(`INSERT INTO commerce_trade_items(campaign_id,trade_id,item_id,expected_revision,quantity,source_quantity,source_body,preview) SELECT campaign_id,'trade.zweit',item_id,expected_revision,quantity,source_quantity,source_body,preview FROM commerce_trade_items WHERE trade_id='${tradeId}'`);
  await assertNoop(db, acceptTradePlan(s));
  db.raw.exec(`DELETE FROM commerce_trade_items WHERE trade_id='trade.zweit'`);
  // neue Teilkennung ist bereits vergeben
  await assertNoop(db, acceptTradePlan({ ...s, splitItemId: 'item.extra' }));
  assert.equal((await run(db, acceptTradePlan(s)))[0].meta.changes, 1, 'Gegenprobe gelingt');
});

// --- D1-Budget: feste Bindungszahl je Statement, SQL-Größe, größter gebundener Wert -------------
const utf8 = (v) => Buffer.byteLength(String(v), 'utf8');
function budget(plan) {
  for (const s of plan.statements) {
    assert.ok(s.params.length <= D1_MAX_PARAMS, `${s.params.length} Bindungen: ${s.sql.slice(0, 80)}`);
    assert.ok(utf8(s.sql) <= D1_MAX_SQL_BYTES, 'SQL zu groß');
    assert.equal((s.sql.match(/\?/g) ?? []).length, s.params.length, 'Platzhalter = Bindungen');
  }
  const maxBound = Math.max(...plan.statements.flatMap((s) => s.params.filter((p) => typeof p === 'string').map(utf8)));
  assert.ok(maxBound <= D1_MAX_BOUND_BYTES, 'gebundener Wert zu groß: ' + maxBound);
  return { statements: plan.statements.length, maxParams: Math.max(...plan.statements.map((s) => s.params.length)), maxSql: Math.max(...plan.statements.map((s) => utf8(s.sql))), maxBound };
}
/** Tasche mit n-1 Inhalten; jeder Eintrag mit eigenem, ausdrücklich freigegebenem Bild. */
async function imagePackage(db, n, { description = 'Synthetisch', grantFor = () => false } = {}) {
  const ids = [];
  for (let i = 0; i < n; i++) {
    const id = `item.p${i}`, fileId = `file.p${i}`;
    // Bild gehört dem Verkäufer – oder (grantFor) einem Dritten, mit gegenstandsgebundener Verkäufer-Grant
    await file(db, fileId, grantFor(i) ? 'spieler-c' : 'spieler-a', ['image/webp', 'image/png', 'image/jpeg'][i % 3]);
    const extra = i === 0 ? bag({ imageFileId: fileId, description, container: { maxContentWeightGrams: 100000 } }) : inside('item.p0', { imageFileId: fileId, description });
    await item(db, id, extra);
    ids.push(id);
  }
  return ids;
}
async function grantSeller(db, i) {
  db.raw.exec(`INSERT OR IGNORE INTO commerce_trades(id,campaign_id,seller_id,recipient_id,seller_character_id,root_item_id,client_request_id,request_hash,price_minor,status,version,expires_at,created_at,updated_at,operation_id,integrity) VALUES('trade.vorher','${C}','spieler-c','spieler-a','char-c','item.p0','v','v',0,'accepted',2,'${LATER}','${NOW}','${NOW}','op',1)`);
  await db.prepare('INSERT INTO inventory_media_grants(campaign_id,item_id,file_id,owner_id,trade_id,created_at) VALUES(?,?,?,?,?,?)').bind(C, `item.p${i}`, `file.p${i}`, 'spieler-a', 'trade.vorher', NOW).run();
}
const previewsFor = (ids) => Object.fromEntries(ids.map((id, i) => [id, { name: id, imageFileId: `file.p${i}` }]));

for (const n of [1, 8, 32]) for (const priceMinor of [0, 1500]) {
  test(`D1-Budget ${n} Einträge mit ${n} Bildern (${priceMinor ? 'Kauf' : 'Geschenk'}): ≤100 Bindungen je Statement, echte Übertragung samt Grants und Belegen`, async () => {
    const db = await world();
    const ids = await imagePackage(db, n, { grantFor: (i) => i % 5 === 4 });
    for (let i = 4; i < n; i += 5) await grantSeller(db, i);
    if (priceMinor) await credit(db, 'char-b', 'spieler-b', 5000);
    const tradeId = await offer(db, ids, { priceMinor, previews: previewsFor(ids) });
    const plan = acceptTradePlan(await acceptState(db, tradeId));
    const b = budget(plan);
    assert.ok(b.maxParams <= (priceMinor ? 73 : 64), JSON.stringify(b));
    assert.equal((await run(db, plan))[0].meta.changes, 1);
    for (const [i, id] of ids.entries()) {
      const r = await one(db, 'SELECT owner_id,visibility,body FROM records WHERE id=?', id);
      assert.deepEqual([r.owner_id, r.visibility, JSON.parse(r.body).imageFileId], ['spieler-b', 'private', `file.p${i}`]);
      assert.deepEqual(await all(db, 'SELECT owner_id,trade_id FROM inventory_media_grants WHERE item_id=?', id), [{ owner_id: 'spieler-b', trade_id: tradeId }], 'genau die neue Käufer-Grant, Verkäufer-Grant entfernt');
      assert.equal((await one(db, "SELECT source_id FROM relationships WHERE target_id=? AND type='character.owns'", id)).source_id, 'char-b');
    }
    const receipts = await all(db, "SELECT actor_id,body FROM commerce_receipts WHERE kind='trade' ORDER BY actor_id");
    assert.deepEqual(receipts.map((r) => [r.actor_id, JSON.parse(r.body).items.length]), [['spieler-a', n], ['spieler-b', n]]);
    if (priceMinor) assert.equal((await one(db, "SELECT balance_minor b FROM commerce_accounts WHERE character_id='char-a'")).b, priceMinor);
    else assert.equal((await one(db, 'SELECT count(*) n FROM commerce_accounts')).n, 0);
  });
}

test('D1-Budget: mengenbasierte Bildprüfung blockiert schon ein einziges unberechtigtes oder falsches Bild unter 32', async () => {
  for (const variant of ['fremd ohne Grant', 'falscher Dateityp', 'Grant für anderen Gegenstand', 'andere Kampagne']) {
    const db = await world();
    const ids = await imagePackage(db, 32);
    const previews = previewsFor(ids);
    if (variant === 'fremd ohne Grant') db.raw.exec("UPDATE files SET owner_id='spieler-c' WHERE id='file.p17'");
    if (variant === 'falscher Dateityp') db.raw.exec("UPDATE files SET mime='image/svg+xml' WHERE id='file.p31'");
    if (variant === 'Grant für anderen Gegenstand') { db.raw.exec("UPDATE files SET owner_id='spieler-c' WHERE id='file.p9'"); await grantSeller(db, 8); db.raw.exec("UPDATE inventory_media_grants SET file_id='file.p9' WHERE item_id='item.p8'"); }
    if (variant === 'andere Kampagne') {
      db.raw.exec(`INSERT INTO campaigns(id,name,created_at) VALUES('fremd','F','${NOW}')`);
      db.raw.exec(`INSERT INTO files(id,campaign_id,owner_id,visibility,name,mime,size,key,created_at) VALUES('file.fremd','fremd','spieler-a','private','x','image/webp',1,'k','${NOW}')`);
      db.raw.exec("UPDATE records SET body=json_set(body,'$.imageFileId','file.fremd') WHERE id='item.p3'");
      db.raw.exec("UPDATE entities SET content=(SELECT body FROM records WHERE id='item.p3') WHERE id='item.p3'");
      previews['item.p3'].imageFileId = 'file.fremd';
    }
    const plan = acceptTradePlan(await acceptState(db, await offer(db, ids, { previews })));
    budget(plan);
    await assertNoop(db, plan);
  }
});

test('D1-Budget: Teilstapel gegen Euro mit Bild bleibt unter dem Grenzwert', async () => {
  const db = await world();
  await file(db, 'file.eigen', 'spieler-a');
  await item(db, 'item.munition', { quantity: 30, imageFileId: 'file.eigen' });
  await credit(db, 'char-b', 'spieler-b', 5000);
  const tradeId = await offer(db, ['item.munition'], { priceMinor: 900, quantity: 5, previews: { 'item.munition': { imageFileId: 'file.eigen' } } });
  const plan = acceptTradePlan(await acceptState(db, tradeId));
  assert.ok(budget(plan).maxParams <= 75);
  assert.equal((await run(db, plan))[0].meta.changes, 1);
});

test('Textbudget: 32 Einträge knapp unter 750000 Bytes werden übertragen; größere Pakete scheitern vorab mit Aufteilungshinweis', async () => {
  const db = await world();
  const ids = await imagePackage(db, 32, { description: '€'.repeat(7000) });
  const s = await acceptState(db, await offer(db, ids, { previews: previewsFor(ids) }));
  const size = utf8(JSON.stringify(s.entries));
  assert.ok(size > 600000 && size <= MAX_PACKAGE_BYTES, String(size));
  const plan = acceptTradePlan(s);
  const b = budget(plan);
  assert.ok(b.maxBound > 600000 && b.maxBound <= D1_MAX_BOUND_BYTES, JSON.stringify(b));
  assert.equal((await run(db, plan))[0].meta.changes, 1);
  assert.equal((await one(db, "SELECT count(*) n FROM records WHERE owner_id='spieler-b' AND kind='inventar'")).n, 32);

  const big = await world();
  const bigIds = await imagePackage(big, 32, { description: '€'.repeat(9000) });
  const beforeOffer=await snapshot(big);
  await assert.rejects(offer(big,bigIds,{previews:previewsFor(bigIds)}),/zu viel Text/);
  assert.deepEqual(await snapshot(big),beforeOffer,'integrated offer rejects oversize before creating a reservation');
  assert.equal(MAX_PACKAGE_BYTES,MAX_TRADE_PACKAGE_BYTES,'preview/offer and accept share the same byte boundary');
  // A stale oversized offer from an earlier implementation must still be
  // rejected by the acceptance kernel, independent of the new offer guard.
  const bigEntries=[];
  for(const id of bigIds){const r=await one(big,'SELECT title,body,version FROM records WHERE id=?',id);bigEntries.push({id,title:r.title,body:r.body,revision:r.version,quantity:1,sourceQuantity:1,preview:JSON.stringify(previewsFor(bigIds)[id])});}
  const bs={...s,entries:bigEntries};
  assert.ok(utf8(JSON.stringify(bs.entries)) > MAX_PACKAGE_BYTES);
  const before = await snapshot(big);
  assert.throws(() => acceptTradePlan(bs), /zu umfangreich.*aufteilen/);
  assert.deepEqual(await snapshot(big), before, 'keine Mutation');
});
