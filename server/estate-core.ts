import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import { berlinDay } from '../domain/engagement-window.ts';
import { periodLabel } from '../domain/salary.ts';
import { ESTATE_BUYBACK_BASIS_POINTS, estateCatalog, estateProperty } from '../domain/estate.ts';

/** Fehler des Maklers mit HTTP-Status (die Route übersetzt ihn). */
export class EstateError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

export type EstateWho = { campaignId: string; actorId: string };
type Offer = { property_id: string; status: 'draft' | 'active' | 'archived'; rent_minor: number | null; price_minor: number | null; version: number };
type Holding = { id: string; property_id: string; character_id: string; owner_id: string; kind: 'rent' | 'own'; monthly_minor: number; price_minor: number; status: string; overdue: number; started_at: string; ended_at: string | null; version: number };
const euro = (minor: number) => (minor / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

async function offers(db: D1Database, campaignId: string) {
  const rows = (await db.prepare('SELECT property_id,status,rent_minor,price_minor,version FROM estate_offers WHERE campaign_id=?').bind(campaignId).all<Offer>()).results;
  return new Map(rows.map(r => [r.property_id, r]));
}
const holdingView = (h: Holding) => {
  const p = estateProperty(h.property_id);
  return { id: h.id, propertyId: h.property_id, title: p?.title ?? 'Immobilie', place: p?.place ?? '', image: p?.image, kind: h.kind, monthlyMinor: h.monthly_minor,
    priceMinor: h.price_minor, overdue: !!h.overdue, startedAt: h.started_at, revision: h.version,
    buybackMinor: h.kind === 'own' ? Math.floor(h.price_minor * ESTATE_BUYBACK_BASIS_POINTS / 10_000) : 0 };
};

/** Was Spieler beim Makler sehen: freigegebene Objekte, eigene Wohnsitze der gewählten Figur. */
export async function estateMarket(db: D1Database, who: EstateWho, characterId: string | null) {
  const map = await offers(db, who.campaignId);
  const taken = new Set((await db.prepare("SELECT property_id FROM estate_holdings WHERE campaign_id=? AND status='active'").bind(who.campaignId).all<{ property_id: string }>()).results.map(r => r.property_id));
  const listings = estateCatalog().flatMap(p => {
    const o = map.get(p.id);
    if (!o || o.status !== 'active' || (o.rent_minor === null && o.price_minor === null)) return [];
    return [{ ...p, rentMinor: o.rent_minor, priceMinor: o.price_minor, revision: o.version, available: !taken.has(p.id) }];
  }).sort((a, b) => (a.rentMinor ?? a.priceMinor! / 250) - (b.rentMinor ?? b.priceMinor! / 250));
  const holdings = characterId ? (await db.prepare("SELECT * FROM estate_holdings WHERE campaign_id=? AND character_id=? AND owner_id=? AND status='active' ORDER BY started_at")
    .bind(who.campaignId, characterId, who.actorId).all<Holding>()).results.map(holdingView) : [];
  return { listings, holdings };
}

/** Sicht der Spielleitung: ganzer Katalog mit Freigaben und wer wo wohnt. */
export async function estateManagement(db: D1Database, campaignId: string) {
  const map = await offers(db, campaignId);
  const holdings = (await db.prepare(`SELECT h.*,r.title character_name FROM estate_holdings h LEFT JOIN records r ON r.id=h.character_id AND r.campaign_id=h.campaign_id
    WHERE h.campaign_id=? AND h.status='active' ORDER BY h.started_at`).bind(campaignId).all<Holding & { character_name: string | null }>()).results;
  const byProperty = new Map(holdings.map(h => [h.property_id, h]));
  return {
    properties: estateCatalog().map(p => {
      const o = map.get(p.id), h = byProperty.get(p.id);
      return { ...p, suggestedRentMinor: p.rentMinor, suggestedPriceMinor: p.priceMinor, status: o?.status ?? 'draft', rentMinor: o ? o.rent_minor : p.rentMinor,
        priceMinor: o ? o.price_minor : p.priceMinor, revision: o?.version ?? 0, holder: h ? { characterName: h.character_name ?? 'Figur', kind: h.kind, overdue: !!h.overdue } : null };
    }),
  };
}

export type OfferInput = { propertyId: string; status: 'draft' | 'active' | 'archived'; rentMinor: number | null; priceMinor: number | null; expectedRevision: number };
/** Spielleitung: Objekt freigeben, zurückziehen oder Preise ändern (optimistische Version). */
export async function saveEstateOffer(db: D1Database, campaignId: string, input: OfferInput, now = new Date().toISOString()) {
  if (!estateProperty(input.propertyId)) throw new EstateError(404, 'Diese Immobilie gibt es nicht.');
  for (const v of [input.rentMinor, input.priceMinor]) if (v !== null && (!Number.isSafeInteger(v) || v <= 0 || v > 9_000_000_000_000)) throw new EstateError(400, 'Preise müssen positive Beträge sein.');
  if (input.status === 'active' && input.rentMinor === null && input.priceMinor === null) throw new EstateError(400, 'Zum Freigeben braucht das Objekt eine Miete oder einen Kaufpreis.');
  const r = input.expectedRevision === 0
    ? await db.prepare('INSERT INTO estate_offers(campaign_id,property_id,status,rent_minor,price_minor,version,updated_at) VALUES(?,?,?,?,?,1,?) ON CONFLICT DO NOTHING')
      .bind(campaignId, input.propertyId, input.status, input.rentMinor, input.priceMinor, now).run()
    : await db.prepare('UPDATE estate_offers SET status=?,rent_minor=?,price_minor=?,version=version+1,updated_at=? WHERE campaign_id=? AND property_id=? AND version=?')
      .bind(input.status, input.rentMinor, input.priceMinor, now, campaignId, input.propertyId, input.expectedRevision).run();
  if (!r.meta.changes) throw new EstateError(409, 'Das Objekt wurde inzwischen geändert. Lade die Ansicht neu.');
}

function debit(db: D1Database, who: EstateWho, characterId: string, amount: number, guard: string, g: unknown[], now: string) {
  return db.prepare(`UPDATE commerce_accounts SET balance_minor=balance_minor-?,version=version+1,updated_at=? WHERE campaign_id=? AND character_id=? AND owner_id=? AND balance_minor>=? AND ${guard}`)
    .bind(amount, now, who.campaignId, characterId, who.actorId, amount, ...g);
}
function receipt(db: D1Database, who: EstateWho, requestId: string, characterId: string, delta: number, reason: string, extra: Record<string, unknown>, guard: string, g: unknown[], now: string) {
  return db.prepare(`INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,created_at)
    SELECT ?,?,?,?,?,?,'adjustment',?,? WHERE ${guard}`)
    .bind('estate.' + crypto.randomUUID(), who.campaignId, who.actorId, requestId, requestId, requestId,
      JSON.stringify({ characterId, deltaMinor: delta, currency: 'EUR', reason, estate: extra }), now, ...g);
}

export type DealInput = { action: 'rent' | 'buy'; characterId: string; propertyId: string; expectedRevision: number; clientRequestId: string };
/** Mieten (erste Monatsmiete sofort) oder Kaufen. Genau einmal je Anfragekennung, nie zwei Bewohner gleichzeitig. */
export async function estateDeal(db: D1Database, who: EstateWho, input: DealInput, nowMs = Date.now()) {
  const requestId = `estate:${input.clientRequestId}`;
  const done = await db.prepare('SELECT body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?').bind(who.campaignId, who.actorId, requestId).first<{ body: string }>();
  if (done) return { replayed: true, receipt: JSON.parse(done.body) };
  const property = estateProperty(input.propertyId);
  if (!property) throw new EstateError(404, 'Diese Immobilie gibt es nicht.');
  const owner = await db.prepare("SELECT owner_id FROM records WHERE id=? AND campaign_id=? AND kind='charaktere'").bind(input.characterId, who.campaignId).first<{ owner_id: string }>();
  if (!owner || owner.owner_id !== who.actorId) throw new EstateError(403, 'Das ist nicht deine Figur.');
  const offer = (await offers(db, who.campaignId)).get(property.id);
  const amount = input.action === 'rent' ? offer?.rent_minor : offer?.price_minor;
  if (!offer || offer.status !== 'active' || !amount) throw new EstateError(409, input.action === 'rent' ? 'Dieses Objekt ist nicht zu mieten.' : 'Dieses Objekt steht nicht zum Verkauf.');
  if (offer.version !== input.expectedRevision) throw new EstateError(409, 'Der Makler hat die Konditionen gerade geändert. Sieh dir das Angebot noch einmal an.');
  const account = await db.prepare('SELECT balance_minor FROM commerce_accounts WHERE campaign_id=? AND character_id=? AND owner_id=?').bind(who.campaignId, input.characterId, who.actorId).first<{ balance_minor: number }>();
  if (!account) throw new EstateError(409, 'Ohne Konto kein Vertrag. Die Spielleitung eröffnet es.');
  if (account.balance_minor < amount) throw new EstateError(409, `Dir fehlen ${euro(amount - account.balance_minor)}.`);
  const now = new Date(nowMs).toISOString(), period = berlinDay(nowMs).slice(0, 7), id = 'holding.' + crypto.randomUUID();
  const guard = 'EXISTS(SELECT 1 FROM estate_holdings WHERE id=? AND status=\'active\' AND version=1)', g = [id];
  const reason = input.action === 'rent' ? `Miete ${periodLabel(period)} · ${property.title}` : `Kauf · ${property.title}`;
  const statements: D1PreparedStatement[] = [
    db.prepare(`INSERT INTO estate_holdings(id,campaign_id,property_id,character_id,owner_id,kind,monthly_minor,price_minor,status,overdue,started_at,version)
      SELECT ?,?,?,?,?,?,?,?,'active',0,?,1 WHERE EXISTS(SELECT 1 FROM estate_offers WHERE campaign_id=? AND property_id=? AND status='active' AND version=?)
      AND NOT EXISTS(SELECT 1 FROM estate_holdings WHERE campaign_id=? AND property_id=? AND status='active')
      AND EXISTS(SELECT 1 FROM commerce_accounts WHERE campaign_id=? AND character_id=? AND owner_id=? AND balance_minor>=?)
      AND NOT EXISTS(SELECT 1 FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?)`)
      .bind(id, who.campaignId, property.id, input.characterId, who.actorId, input.action === 'rent' ? 'rent' : 'own', input.action === 'rent' ? amount : 0, input.action === 'buy' ? amount : 0, now,
        who.campaignId, property.id, offer.version, who.campaignId, property.id, who.campaignId, input.characterId, who.actorId, amount, who.campaignId, who.actorId, requestId),
    debit(db, who, input.characterId, amount, guard, g, now),
    receipt(db, who, requestId, input.characterId, -amount, reason, { action: input.action, propertyId: property.id, holdingId: id, period }, guard, g, now),
  ];
  if (input.action === 'rent') statements.push(db.prepare(`INSERT INTO estate_rent_log(campaign_id,holding_id,period,outcome,amount_minor,run_id,created_at) SELECT ?,?,?,'paid',?,?,? WHERE ${guard}`)
    .bind(who.campaignId, id, period, amount, requestId, now, ...g));
  const out = await db.batch(statements);
  if (!out[0].meta.changes) {
    const replay = await db.prepare('SELECT body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?').bind(who.campaignId, who.actorId, requestId).first<{ body: string }>();
    if (replay) return { replayed: true, receipt: JSON.parse(replay.body) };
    throw new EstateError(409, 'Jemand war schneller, oder dein Guthaben reicht nicht mehr. Lade die Ansicht neu.');
  }
  return { replayed: false, receipt: { characterId: input.characterId, deltaMinor: -amount, reason, estate: { action: input.action, propertyId: property.id, holdingId: id } } };
}

export type EndInput = { holdingId: string; expectedRevision: number; clientRequestId: string };
/** Mietvertrag kündigen (sofort, ohne Erstattung) oder eigene Immobilie an den Makler verkaufen (70 % des Kaufpreises). */
export async function estateEnd(db: D1Database, who: EstateWho, input: EndInput, nowMs = Date.now()) {
  const requestId = `estate:${input.clientRequestId}`;
  const done = await db.prepare('SELECT body FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?').bind(who.campaignId, who.actorId, requestId).first<{ body: string }>();
  if (done) return { replayed: true, receipt: JSON.parse(done.body) };
  const h = await db.prepare("SELECT * FROM estate_holdings WHERE id=? AND campaign_id=? AND owner_id=? AND status='active'").bind(input.holdingId, who.campaignId, who.actorId).first<Holding>();
  if (!h) throw new EstateError(404, 'Diesen Vertrag gibt es nicht mehr.');
  if (h.version !== input.expectedRevision) throw new EstateError(409, 'Der Vertrag hat sich geändert. Lade die Ansicht neu.');
  const view = holdingView(h), now = new Date(nowMs).toISOString();
  const end = db.prepare("UPDATE estate_holdings SET status='ended',ended_at=?,version=version+1 WHERE id=? AND campaign_id=? AND owner_id=? AND status='active' AND version=?")
    .bind(now, h.id, who.campaignId, who.actorId, h.version);
  const guard = "EXISTS(SELECT 1 FROM estate_holdings WHERE id=? AND status='ended' AND version=?)", g = [h.id, h.version + 1];
  const statements: D1PreparedStatement[] = [end];
  if (h.kind === 'own' && view.buybackMinor > 0) {
    statements.push(db.prepare(`UPDATE commerce_accounts SET balance_minor=balance_minor+?,version=version+1,updated_at=? WHERE campaign_id=? AND character_id=? AND owner_id=? AND balance_minor+?<=9000000000000 AND ${guard}`)
      .bind(view.buybackMinor, now, who.campaignId, h.character_id, who.actorId, view.buybackMinor, ...g));
    statements.push(receipt(db, who, requestId, h.character_id, view.buybackMinor, `Verkauf an den Makler · ${view.title}`, { action: 'sell', propertyId: h.property_id, holdingId: h.id }, guard, g, now));
  } else statements.push(receipt(db, who, requestId, h.character_id, 0, `Mietvertrag gekündigt · ${view.title}`, { action: 'end', propertyId: h.property_id, holdingId: h.id }, guard, g, now));
  const out = await db.batch(statements);
  if (!out[0].meta.changes) throw new EstateError(409, 'Der Vertrag hat sich geändert. Lade die Ansicht neu.');
  return { replayed: false, receipt: { deltaMinor: h.kind === 'own' ? view.buybackMinor : 0 } };
}

/** Monatsmiete am 1. (nach dem Gehalt). Reicht das Guthaben nicht, bleibt der Vertrag bestehen und wird als Rückstand markiert. */
export async function runRent(db: D1Database, nowMs = Date.now()) {
  const period = berlinDay(nowMs).slice(0, 7), now = new Date(nowMs).toISOString(), runId = crypto.randomUUID();
  const due = (await db.prepare(`SELECT h.* FROM estate_holdings h WHERE h.status='active' AND h.kind='rent' AND h.monthly_minor>0
    AND NOT EXISTS(SELECT 1 FROM estate_rent_log l WHERE l.campaign_id=h.campaign_id AND l.holding_id=h.id AND l.period=?) LIMIT 2000`).bind(period).all<Holding & { campaign_id: string }>()).results;
  const stats = { paid: 0, overdue: 0 };
  for (const h of due) {
    const who = { campaignId: h.campaign_id, actorId: h.owner_id }, title = estateProperty(h.property_id)?.title ?? 'Immobilie';
    const log = (outcome: string) => db.prepare(`INSERT INTO estate_rent_log(campaign_id,holding_id,period,outcome,amount_minor,run_id,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
      .bind(h.campaign_id, h.id, period, outcome, h.monthly_minor, runId, now);
    const guard = 'EXISTS(SELECT 1 FROM estate_rent_log WHERE campaign_id=? AND holding_id=? AND period=? AND run_id=? AND outcome=\'paid\')', g = [h.campaign_id, h.id, period, runId];
    const balance = await db.prepare('SELECT balance_minor FROM commerce_accounts WHERE campaign_id=? AND character_id=? AND owner_id=?').bind(h.campaign_id, h.character_id, h.owner_id).first<{ balance_minor: number }>();
    if (!balance || balance.balance_minor < h.monthly_minor) {
      await db.batch([log('overdue'), db.prepare('UPDATE estate_holdings SET overdue=1 WHERE id=? AND status=\'active\'').bind(h.id)]);
      stats.overdue++; continue;
    }
    await db.batch([log('paid'), debit(db, who, h.character_id, h.monthly_minor, guard, g, now),
      receipt(db, who, `rent:${h.id}:${period}`, h.character_id, -h.monthly_minor, `Miete ${periodLabel(period)} · ${title}`, { action: 'rent-due', propertyId: h.property_id, holdingId: h.id, period }, guard, g, now),
      db.prepare(`UPDATE estate_holdings SET overdue=0 WHERE id=? AND ${guard}`).bind(h.id, ...g)]);
    stats.paid++;
  }
  return { period, ...stats };
}
