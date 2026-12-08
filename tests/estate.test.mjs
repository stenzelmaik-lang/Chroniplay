// Immobilienmakler: Freigabe, Mieten, Kaufen, Kündigen/Verkaufen, Monatsmiete. Echtes Schema (node:sqlite), synthetische Akteure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ESTATE_CATALOG } from '../domain/estate.ts';
import { estateDeal, estateEnd, estateManagement, estateMarket, runRent, saveEstateOffer } from '../server/estate-core.ts';

const DRIZZLE = new URL('../drizzle/', import.meta.url);
const plain = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
function d1() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys=ON');
  for (const f of readdirSync(DRIZZLE).filter((f) => f.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, DRIZZLE), 'utf8'));
  const stmt = (sql, params = []) => ({ sql, params, bind: (...p) => stmt(sql, p),
    first: async () => plain(raw.prepare(sql).get(...params) ?? null),
    all: async () => ({ results: plain(raw.prepare(sql).all(...params)) }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...params).changes) } }) });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => {
    raw.exec('BEGIN IMMEDIATE');
    try { const out = list.map((s) => ({ meta: { changes: Number(raw.prepare(s.sql).run(...s.params).changes) } })); raw.exec('COMMIT'); return out; }
    catch (e) { raw.exec('ROLLBACK'); throw e; } } };
}
const C = 'chronik-von-kleve', T0 = '2026-11-02T12:00:00.000Z';
async function world() {
  const db = d1();
  db.raw.exec(`INSERT OR IGNORE INTO campaigns(id,name,created_at) VALUES('${C}','Synthetisch','${T0}')`);
  for (const [id, owner, bal] of [['char-a', 'spieler-a', 100_000], ['char-b', 'spieler-b', 50_000]]) {
    await db.prepare("INSERT INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,?,?,?,'active',1,?)").bind(owner, C, owner + '@example.invalid', owner, T0).run();
    await db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,'charaktere','sl',?,'{}','',1,?,?)").bind(id, C, owner, id, T0, T0).run();
    await db.prepare("INSERT INTO commerce_accounts(id,campaign_id,character_id,owner_id,currency,balance_minor,version,created_at,updated_at) VALUES(?,?,?,?,'EUR',?,1,?,?)").bind('account.' + id, C, id, owner, bal, T0, T0).run();
  }
  return db;
}
const bal = async (db, id) => (await db.prepare('SELECT balance_minor b FROM commerce_accounts WHERE character_id=?').bind(id).first()).b;
const A = { campaignId: C, actorId: 'spieler-a' }, B = { campaignId: C, actorId: 'spieler-b' };

test('Katalog: eindeutige IDs, von günstig bis Luxus, jedes Objekt mietbar oder käuflich', () => {
  assert.equal(new Set(ESTATE_CATALOG.map(p => p.id)).size, ESTATE_CATALOG.length);
  assert.ok(ESTATE_CATALOG.length >= 30);
  assert.ok(ESTATE_CATALOG.every(p => p.rentMinor !== null || p.priceMinor !== null));
  assert.deepEqual([...new Set(ESTATE_CATALOG.map(p => p.tier))].sort(), [1, 2, 3, 4, 5]);
});

test('Nur freigegebene Objekte erscheinen; Mieten bucht erste Miete, kein Doppelvertrag', async () => {
  const db = await world();
  assert.equal((await estateMarket(db, A, 'char-a')).listings.length, 0);
  await saveEstateOffer(db, C, { propertyId: 'estate.apartment-rheinblick', status: 'active', rentMinor: 39_000, priceMinor: 7_900_000, expectedRevision: 0 });
  const m = await estateMarket(db, A, 'char-a');
  assert.equal(m.listings.length, 1);
  const r = await estateDeal(db, A, { action: 'rent', characterId: 'char-a', propertyId: 'estate.apartment-rheinblick', expectedRevision: 1, clientRequestId: 'r1' }, Date.parse('2026-11-05T12:00:00Z'));
  assert.equal(r.replayed, false);
  assert.equal(await bal(db, 'char-a'), 61_000);
  const again = await estateDeal(db, A, { action: 'rent', characterId: 'char-a', propertyId: 'estate.apartment-rheinblick', expectedRevision: 1, clientRequestId: 'r1' });
  assert.equal(again.replayed, true);
  assert.equal(await bal(db, 'char-a'), 61_000);
  await assert.rejects(estateDeal(db, B, { action: 'rent', characterId: 'char-b', propertyId: 'estate.apartment-rheinblick', expectedRevision: 1, clientRequestId: 'r2' }), /schneller/);
  await assert.rejects(estateDeal(db, B, { action: 'rent', characterId: 'char-a', propertyId: 'estate.apartment-rheinblick', expectedRevision: 1, clientRequestId: 'r3' }), /nicht deine Figur/);
  assert.equal((await estateMarket(db, B, 'char-b')).listings[0].available, false);
  assert.equal((await estateManagement(db, C)).properties.find(p => p.id === 'estate.apartment-rheinblick').holder.kind, 'rent');
  // Miete im selben Monat nicht doppelt, im Dezember einmal.
  assert.equal((await runRent(db, Date.parse('2026-11-20T03:15:00Z'))).paid, 0);
  assert.equal((await runRent(db, Date.parse('2026-12-01T03:15:00Z'))).paid, 1);
  assert.equal((await runRent(db, Date.parse('2026-12-02T03:15:00Z'))).paid, 0);
  assert.equal(await bal(db, 'char-a'), 22_000);
  // Januar reicht das Geld nicht: Rückstand, Vertrag bleibt.
  assert.equal((await runRent(db, Date.parse('2027-01-01T03:15:00Z'))).overdue, 1);
  const [h] = (await estateMarket(db, A, 'char-a')).holdings;
  assert.equal(h.overdue, true);
  await estateEnd(db, A, { holdingId: h.id, expectedRevision: h.revision, clientRequestId: 'e1' });
  assert.equal((await estateMarket(db, A, 'char-a')).holdings.length, 0);
  assert.equal((await estateMarket(db, B, 'char-b')).listings[0].available, true);
});

test('Kaufen und an den Makler verkaufen (70 %); zu teuer wird abgelehnt', async () => {
  const db = await world();
  await saveEstateOffer(db, C, { propertyId: 'estate.gewoelbe-neonversteck', status: 'active', rentMinor: null, priceMinor: 80_000, expectedRevision: 0 });
  await assert.rejects(estateDeal(db, B, { action: 'buy', characterId: 'char-b', propertyId: 'estate.gewoelbe-neonversteck', expectedRevision: 1, clientRequestId: 'b0' }), /fehlen/);
  await assert.rejects(estateDeal(db, A, { action: 'rent', characterId: 'char-a', propertyId: 'estate.gewoelbe-neonversteck', expectedRevision: 1, clientRequestId: 'b1' }), /nicht zu mieten/);
  await estateDeal(db, A, { action: 'buy', characterId: 'char-a', propertyId: 'estate.gewoelbe-neonversteck', expectedRevision: 1, clientRequestId: 'b2' });
  assert.equal(await bal(db, 'char-a'), 20_000);
  assert.equal((await runRent(db, Date.parse('2026-12-01T03:15:00Z'))).paid, 0, 'Eigentum kostet keine Miete');
  const [h] = (await estateMarket(db, A, 'char-a')).holdings;
  assert.equal(h.buybackMinor, 56_000);
  await estateEnd(db, A, { holdingId: h.id, expectedRevision: h.revision, clientRequestId: 'b3' });
  assert.equal(await bal(db, 'char-a'), 76_000);
  await assert.rejects(saveEstateOffer(db, C, { propertyId: 'estate.gewoelbe-neonversteck', status: 'active', rentMinor: null, priceMinor: 1, expectedRevision: 0 }), /geändert/);
});
