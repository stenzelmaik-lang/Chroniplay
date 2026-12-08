// Gehalt aus Ressourcen: Rechenmodell und täglicher Lauf auf dem echten Schema (alle Migrationen, node:sqlite).
// Nur synthetische Akteure (example.invalid).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { SALARY_TABLE, salaryFor, resourcesDots, characterReadyForMoney, presentBetweenEvenings, previousPeriod, nextPeriod, periodLabel } from '../domain/salary.ts';
import { runSalaries, salaryInfo } from '../server/commerce-salary.ts';

const DRIZZLE = new URL('../drizzle/', import.meta.url);
const plain = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
function d1() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys=ON');
  for (const f of readdirSync(DRIZZLE).filter((f) => f.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, DRIZZLE), 'utf8'));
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
      try { const out = list.map((s) => ({ results: [], meta: { changes: Number(raw.prepare(s.sql).run(...s.params).changes) } })); raw.exec('COMMIT'); return out; }
      catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
}

const C = 'chronik-von-kleve', T0 = '2026-11-02T12:00:00.000Z';
const at = (iso) => Date.parse(iso);
async function world(characters) {
  const db = d1();
  db.raw.exec(`INSERT OR IGNORE INTO campaigns(id,name,created_at) VALUES('${C}','Synthetisch','${T0}')`);
  for (const [id, owner, body] of characters) {
    await db.prepare("INSERT OR IGNORE INTO members(id,campaign_id,email,name,status,version,created_at) VALUES(?,?,?,?,'active',1,?)").bind(owner, C, owner + '@example.invalid', owner, T0).run();
    await db.prepare("INSERT INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,'charaktere','sl',?,?,'',1,?,?)").bind(id, C, owner, id, JSON.stringify(body), T0, T0).run();
  }
  return db;
}
const res = (n, extra = {}) => ({ backgrounds: [{ name: 'Ressourcen', value: n }], ...extra });
const balance = async (db, id) => (await db.prepare('SELECT balance_minor b FROM commerce_accounts WHERE character_id=?').bind(id).first())?.b ?? null;
const presence = (db, owner, day) => db.prepare('INSERT INTO member_presence(campaign_id,member_id,day) VALUES(?,?,?)').bind(C, owner, day).run();

test('Tabelle: abgestimmte Werte, Ressourcen 0 ohne Gehalt, Grenzen geklemmt', () => {
  assert.deepEqual(SALARY_TABLE.map(t => [t.startMinor / 100, t.monthlyMinor / 100]), [[150, 0], [300, 200], [1500, 450], [6000, 1100], [40000, 3250], [250000, 10000]]);
  assert.equal(salaryFor(-2).resources, 0);
  assert.equal(salaryFor(9).resources, 5);
});

test('Ressourcen aus dem Bogen lesen', () => {
  assert.equal(resourcesDots(res(3)), 3);
  assert.equal(resourcesDots({ backgrounds: [{ name: 'Resources', value: '2' }, { name: 'Kontakte', value: 4 }] }), 2);
  assert.equal(resourcesDots({}), 0);
  assert.equal(resourcesDots(res(8)), 5);
});

test('Nur fertige Figuren bekommen Geld', () => {
  assert.equal(characterReadyForMoney({ characterState: 'confirmed' }), true);
  assert.equal(characterReadyForMoney({}), true);
  assert.equal(characterReadyForMoney({ characterState: 'draft' }), false);
  assert.equal(characterReadyForMoney({ testData: true }), false);
});

test('Monate und Anwesenheit zwischen den Spielabenden', () => {
  assert.equal(previousPeriod('2027-01'), '2026-12');
  assert.equal(nextPeriod('2026-12'), '2027-01');
  assert.equal(periodLabel('2027-03'), 'März 2027');
  assert.equal(presentBetweenEvenings(['2026-11-14'], [], '2026-12'), true);
  assert.equal(presentBetweenEvenings(['2026-11-14'], ['2026-11-14'], '2026-12'), false, 'nur am Spielabend online zählt nicht');
  assert.equal(presentBetweenEvenings(['2026-10-20'], [], '2026-12'), false, 'zu alt');
  assert.equal(presentBetweenEvenings(['2026-12-01'], [], '2026-12'), true, 'der Zahltag selbst zählt');
});

test('Lauf: Startkapital einmal, Gehalt einmal im Monat, verfällt ohne Anwesenheit', async () => {
  const db = await world([['char-a', 'spieler-a', res(2)], ['char-b', 'spieler-b', res(3)], ['char-c', 'spieler-c', res(0)], ['char-d', 'spieler-d', res(4, { characterState: 'draft' })]]);
  const r1 = await runSalaries(db, at('2026-11-02T03:15:00Z'));
  assert.equal(r1.start, 3);
  assert.equal(await balance(db, 'char-a'), 150_000);
  assert.equal(await balance(db, 'char-b'), 600_000);
  assert.equal(await balance(db, 'char-c'), 15_000);
  assert.equal(await balance(db, 'char-d'), null, 'Entwurf bekommt nichts');
  // Zweiter Lauf am selben Tag und im selben Monat zahlt nichts doppelt.
  const r2 = await runSalaries(db, at('2026-11-20T03:15:00Z'));
  assert.deepEqual([r2.start, r2.paid], [0, 0]);
  assert.equal(await balance(db, 'char-a'), 150_000);
  // Dezember: A war an einem Nicht-Spieltag online, B nur am Spielabend.
  await db.prepare("INSERT INTO played_sessions(id,campaign_id,session_record_id,played_on,title,registered_by,registered_at) VALUES('ps1',?,'s1','2026-11-21','Abend','spieler-a',?)").bind(C, T0).run();
  await presence(db, 'spieler-a', '2026-11-10');
  await presence(db, 'spieler-b', '2026-11-21');
  const r3 = await runSalaries(db, at('2026-12-01T03:15:00Z'));
  assert.deepEqual([r3.paid, r3.absent, r3.none], [1, 1, 1]);
  assert.equal(await balance(db, 'char-a'), 150_000 + 45_000);
  assert.equal(await balance(db, 'char-b'), 600_000);
  const again = await runSalaries(db, at('2026-12-02T03:15:00Z'));
  assert.deepEqual([again.paid, again.absent], [0, 0]);
  assert.equal(await balance(db, 'char-a'), 195_000);
  const receipts = (await db.prepare("SELECT body FROM commerce_receipts WHERE kind='adjustment' AND actor_id='spieler-a'").all()).results.map(r => JSON.parse(r.body));
  assert.deepEqual(receipts.map(r => r.automatic).sort(), ['salary', 'start-capital']);
  const info = await salaryInfo(db, C, 'char-b', res(3), at('2026-12-05T12:00:00Z'));
  assert.equal(info.last.outcome, 'absent');
  assert.equal(info.nextPayday, '2027-01-01');
});

test('Lauf: Figur mit vorhandenem Konto behält Guthaben, neues Startkapital kommt dazu', async () => {
  const db = await world([['char-a', 'spieler-a', res(1)]]);
  await db.prepare("INSERT INTO commerce_accounts(id,campaign_id,character_id,owner_id,currency,balance_minor,version,created_at,updated_at) VALUES('account.char-a',?,'char-a','spieler-a','EUR',5000,3,?,?)").bind(C, T0, T0).run();
  await runSalaries(db, at('2026-11-02T03:15:00Z'));
  assert.equal(await balance(db, 'char-a'), 35_000);
});
