import type { D1Database } from '@cloudflare/workers-types';
import { berlinDay } from '../domain/engagement-window.ts';
import { characterReadyForMoney, nextPeriod, periodLabel, presentBetweenEvenings, resourcesDots, salaryFor } from '../domain/salary.ts';

type CharacterRow = { campaign_id: string; id: string; owner_id: string; title: string; body: string };
type Log = { character_id: string; period: string };
const MAX = 9_000_000_000_000;

/** Merkt sich einen Tag mit Anmeldung. Fehler (z. B. vor der Migration) dürfen keine Anfrage stören. */
export async function recordPresence(db: D1Database, campaignId: string, memberId: string, now = Date.now()) {
  try { await db.prepare('INSERT OR IGNORE INTO member_presence(campaign_id,member_id,day) VALUES(?,?,?)').bind(campaignId, memberId, berlinDay(now)).run(); } catch { /* optional */ }
}

/** Bucht eine Gutschrift genau einmal je Figur und Zeitraum. Die Protokollzeile mit eigener run_id schützt vor Doppelzahlung. */
function payment(db: D1Database, c: CharacterRow, period: string, outcome: 'paid' | 'absent' | 'none', resources: number, amount: number, reason: string, runId: string, now: string) {
  const log = db.prepare(`INSERT INTO commerce_salary_log(campaign_id,character_id,period,outcome,resources,amount_minor,owner_id,run_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(campaign_id,character_id,period) DO NOTHING`).bind(c.campaign_id, c.id, period, outcome, resources, amount, c.owner_id, runId, now);
  if (outcome !== 'paid' || amount <= 0) return [log];
  const guard = 'EXISTS(SELECT 1 FROM commerce_salary_log WHERE campaign_id=? AND character_id=? AND period=? AND run_id=?)';
  const g = [c.campaign_id, c.id, period, runId];
  const accountId = 'account.' + c.id, requestId = `salary:${c.id}:${period}`;
  return [log,
    db.prepare(`INSERT INTO commerce_accounts(id,campaign_id,character_id,owner_id,currency,balance_minor,version,created_at,updated_at)
      SELECT ?,?,?,?,'EUR',0,1,?,? WHERE ${guard} AND NOT EXISTS(SELECT 1 FROM commerce_accounts WHERE id=? OR (campaign_id=? AND character_id=?))`)
      .bind(accountId, c.campaign_id, c.id, c.owner_id, now, now, ...g, accountId, c.campaign_id, c.id),
    db.prepare(`UPDATE commerce_accounts SET balance_minor=balance_minor+?,version=version+1,updated_at=? WHERE campaign_id=? AND character_id=? AND owner_id=? AND balance_minor+?<=? AND ${guard}`)
      .bind(amount, now, c.campaign_id, c.id, c.owner_id, amount, MAX, ...g),
    db.prepare(`INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,created_at)
      SELECT ?,?,?,?,?,?,'adjustment',?,? WHERE ${guard} AND EXISTS(SELECT 1 FROM commerce_accounts WHERE campaign_id=? AND character_id=? AND owner_id=?)
      AND NOT EXISTS(SELECT 1 FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?)`)
      .bind('salary.' + crypto.randomUUID(), c.campaign_id, c.owner_id, requestId, requestId, runId,
        JSON.stringify({ characterId: c.id, deltaMinor: amount, currency: 'EUR', reason, automatic: period === 'start' ? 'start-capital' : 'salary', period, resources }), now,
        ...g, c.campaign_id, c.id, c.owner_id, c.campaign_id, c.owner_id, requestId),
  ];
}

/**
 * Täglicher Lauf (Cron): Startkapital für neu fertige Figuren, Monatsgehalt einmal je Monat.
 * Wer sein Startkapital in einem Monat bekommt, erhält das Gehalt dieses Monats nicht zusätzlich.
 */
export async function runSalaries(db: D1Database, nowMs = Date.now()) {
  const today = berlinDay(nowMs), period = today.slice(0, 7), now = new Date(nowMs).toISOString(), runId = crypto.randomUUID();
  const characters = (await db.prepare(`SELECT r.campaign_id,r.id,r.owner_id,r.title,r.body FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id
    WHERE r.kind='charaktere' AND e.type='CHARACTER' AND e.canon_status<>'GM_SECRET' LIMIT 5000`).all<CharacterRow>()).results;
  const logs = (await db.prepare(`SELECT character_id,period FROM commerce_salary_log WHERE period IN ('start',?)`).bind(period).all<Log>()).results;
  const done = new Set(logs.map(l => l.character_id + '|' + l.period));
  const from = `${period.slice(0, 4)}-${period.slice(5)}`; // aktueller Monat
  const windowStart = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10);
  const presence = (await db.prepare('SELECT campaign_id,member_id,day FROM member_presence WHERE day>=? AND day<=?').bind(windowStart, `${from}-01`)
    .all<{ campaign_id: string; member_id: string; day: string }>()).results;
  const played = (await db.prepare('SELECT campaign_id,played_on FROM played_sessions WHERE played_on>=? AND played_on<=?').bind(windowStart, `${from}-01`)
    .all<{ campaign_id: string; played_on: string }>()).results;
  const stats = { start: 0, paid: 0, absent: 0, none: 0 };
  const groups: ReturnType<typeof payment>[] = [];
  for (const c of characters) {
    let body: Record<string, unknown>;
    try { body = JSON.parse(c.body); } catch { continue; }
    if (!body || typeof body !== 'object' || !characterReadyForMoney(body)) continue;
    const resources = resourcesDots(body), tier = salaryFor(resources);
    if (!done.has(c.id + '|start')) {
      groups.push(payment(db, c, 'start', 'paid', resources, tier.startMinor, `Startkapital · Ressourcen ${resources}`, runId, now));
      groups.push(payment(db, c, period, 'none', resources, 0, '', runId, now));
      stats.start++; continue;
    }
    if (done.has(c.id + '|' + period)) continue;
    if (!tier.monthlyMinor) { groups.push(payment(db, c, period, 'none', resources, 0, '', runId, now)); stats.none++; continue; }
    const days = presence.filter(p => p.campaign_id === c.campaign_id && p.member_id === c.owner_id).map(p => p.day);
    const evenings = played.filter(p => p.campaign_id === c.campaign_id).map(p => p.played_on);
    if (!presentBetweenEvenings(days, evenings, period)) { groups.push(payment(db, c, period, 'absent', resources, 0, '', runId, now)); stats.absent++; continue; }
    groups.push(payment(db, c, period, 'paid', resources, tier.monthlyMinor, `Gehalt ${periodLabel(period)} · Ressourcen ${resources}`, runId, now));
    stats.paid++;
  }
  // Eine Buchung (Protokoll, Konto, Beleg) bleibt immer im selben Batch.
  let batch: ReturnType<typeof payment> = [];
  for (const g of groups) {
    if (batch.length + g.length > 40) { await db.batch(batch); batch = []; }
    batch.push(...g);
  }
  if (batch.length) await db.batch(batch);
  return { period, ...stats };
}

/** Was der Spieler über sein nächstes Gehalt wissen soll. */
export async function salaryInfo(db: D1Database, campaignId: string, characterId: string, body: Record<string, unknown>, nowMs = Date.now()) {
  const resources = resourcesDots(body), tier = salaryFor(resources), period = berlinDay(nowMs).slice(0, 7);
  let last: { period: string; outcome: string; amount_minor: number } | null = null;
  try {
    last = await db.prepare(`SELECT period,outcome,amount_minor FROM commerce_salary_log WHERE campaign_id=? AND character_id=? AND period<>'start' ORDER BY period DESC LIMIT 1`)
      .bind(campaignId, characterId).first();
  } catch { last = null; }
  const next = nextPeriod(period);
  return { resources, monthlyMinor: tier.monthlyMinor, startMinor: tier.startMinor, nextPayday: `${next}-01`, nextLabel: periodLabel(next),
    last: last ? { label: periodLabel(last.period), outcome: last.outcome, amountMinor: last.amount_minor } : null };
}

/** Übersicht für die Spielleitung: Ergebnis des aktuellen Monats je Figur. */
export async function salaryOverview(db: D1Database, campaignId: string, nowMs = Date.now()) {
  const period = berlinDay(nowMs).slice(0, 7);
  const rows = (await db.prepare(`SELECT l.character_id characterId,r.title name,l.period,l.outcome,l.resources,l.amount_minor amountMinor FROM commerce_salary_log l
    LEFT JOIN records r ON r.id=l.character_id AND r.campaign_id=l.campaign_id WHERE l.campaign_id=? AND l.period IN ('start',?) ORDER BY r.title,l.period`).bind(campaignId, period)
    .all<{ characterId: string; name: string | null; period: string; outcome: string; resources: number; amountMinor: number }>()).results;
  // Figuren ohne Startkapital-Eintrag: Grund nennen, damit die SL nicht rätseln muss.
  const paid = new Set(rows.filter(r => r.period === 'start').map(r => r.characterId));
  const all = (await db.prepare(`SELECT r.id,r.title,r.body,e.canon_status canon FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id
    WHERE r.campaign_id=? AND r.kind='charaktere' AND e.type='CHARACTER' LIMIT 500`).bind(campaignId).all<{ id: string; title: string; body: string; canon: string }>()).results;
  const waiting: { characterId: string; name: string; reason: string }[] = [];
  for (const c of all) {
    if (paid.has(c.id)) continue;
    let body: Record<string, unknown> = {};
    try { body = JSON.parse(c.body) ?? {}; } catch { /* leer */ }
    const reason = c.canon === 'GM_SECRET' ? 'geheime SL-Figur, bekommt kein Konto'
      : body.testData === true ? 'als Test-/Demofigur markiert, bekommt bewusst kein Geld'
      : body.archived === true || body.lifecycleStatus === 'ARCHIVED' || body.recoveryOnly === true ? 'archiviert'
      : !characterReadyForMoney(body) ? 'noch nicht fertig angelegt (Entwurf), zahlt aus, sobald die Figur bestätigt ist'
      : 'fertig, Startkapital kommt mit dem nächsten Lauf (nachts oder per Knopf)';
    waiting.push({ characterId: c.id, name: c.title || 'Figur', reason });
  }
  return { period, label: periodLabel(period), rows, waiting };
}
