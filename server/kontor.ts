import type { D1Database } from '@cloudflare/workers-types';
import type { Actor } from '@/domain/types';
import { questWeek, weeklyQuests } from '@/domain/quest-board';
import { gmOnly } from './access';
import { salaryOverview } from './commerce-salary';

/**
 * Lagebild des Kontors für die Spielleitung: eine Abfrage-Runde, nur Lesen, nur die eigene Kampagne.
 * Jede Teilabfrage ist einzeln abgesichert, damit eine fehlende Tabelle (z. B. vor Migration 0031)
 * nicht das ganze Lagebild verhindert.
 */
type Flow = 'quest' | 'salary' | 'sale' | 'purchase' | 'rent' | 'gm';
export type KontorReceipt = { id: string; at: string; characterId: string | null; name: string; label: string; deltaMinor: number; flow: Flow | 'other' };

async function safe<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  try { return await work(); } catch { return fallback; }
}

function summarize(kind: string, raw: string): Omit<KontorReceipt, 'id' | 'at' | 'name'> | null {
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw) as Record<string, unknown>; } catch { return null; }
  const characterId = typeof b.characterId === 'string' ? b.characterId : null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  if (kind === 'purchase') return { characterId, label: `Kauf: ${String(b.itemName ?? 'Ware')}${num(b.quantity) > 1 ? ` × ${num(b.quantity)}` : ''}`, deltaMinor: -num(b.totalMinor), flow: 'purchase' };
  if (kind === 'sale') return { characterId, label: `Verkauf: ${String(b.itemName ?? 'Gegenstand')}`, deltaMinor: num(b.totalMinor), flow: 'sale' };
  if (kind !== 'adjustment') return null;
  const flow: Flow = b.automatic === 'storage' ? 'purchase' : b.automatic === 'quest' ? 'quest' : b.automatic === 'salary' || b.automatic === 'start-capital' ? 'salary' : b.estate ? 'rent' : 'gm';
  return { characterId, label: String(b.reason ?? 'Buchung'), deltaMinor: num(b.deltaMinor), flow };
}

export async function kontorView(db: D1Database, a: Actor, nowMs = Date.now()) {
  gmOnly(a);
  const C = a.campaignId, week = questWeek(nowMs), today = new Date(nowMs).toISOString().slice(0, 10);
  const weekAgo = new Date(nowMs - 7 * 864e5).toISOString();

  const characters = await safe(async () => (await db.prepare(`SELECT r.id,r.title FROM records r JOIN entities e ON e.id=r.id AND e.campaign_id=r.campaign_id
    WHERE r.campaign_id=? AND r.kind='charaktere' AND e.type='CHARACTER' AND e.canon_status<>'GM_SECRET' ORDER BY r.title LIMIT 200`).bind(C).all<{ id: string; title: string }>()).results, []);
  const names = new Map(characters.map(c => [c.id, c.title || 'Figur']));

  const merchants = await safe(async () => (await db.prepare(`SELECT m.id,m.name,m.role,m.status,m.version,
      COUNT(s.id) AS wares, SUM(CASE WHEN s.status='active' THEN 1 ELSE 0 END) AS live, SUM(CASE WHEN s.status<>'archived' AND s.unit_price_minor IS NULL THEN 1 ELSE 0 END) AS unpriced
    FROM commerce_merchants m LEFT JOIN commerce_stock s ON s.campaign_id=m.campaign_id AND s.merchant_id=m.id
    WHERE m.campaign_id=? GROUP BY m.id ORDER BY m.name`).bind(C).all<{ id: string; name: string; role: string; status: 'draft' | 'active' | 'archived'; version: number; wares: number; live: number | null; unpriced: number | null }>()).results
    .map(m => ({ ...m, live: m.live ?? 0, unpriced: m.unpriced ?? 0 })), []);

  const accounts = await safe(async () => (await db.prepare('SELECT character_id,balance_minor FROM commerce_accounts WHERE campaign_id=?').bind(C)
    .all<{ character_id: string; balance_minor: number }>()).results, []);
  const balance = new Map(accounts.map(r => [r.character_id, r.balance_minor]));

  const rawReceipts = await safe(async () => (await db.prepare(`SELECT id,kind,body,created_at FROM commerce_receipts WHERE campaign_id=? AND kind IN ('purchase','sale','adjustment') ORDER BY created_at DESC LIMIT 400`)
    .bind(C).all<{ id: string; kind: string; body: string; created_at: string }>()).results, []);
  const receipts: KontorReceipt[] = [];
  const flow: Record<Flow, number> = { quest: 0, salary: 0, sale: 0, purchase: 0, rent: 0, gm: 0 };
  for (const r of rawReceipts) {
    const s = summarize(r.kind, r.body);
    if (!s) continue;
    if (r.created_at >= weekAgo) flow[s.flow as Flow] += s.deltaMinor;
    if (receipts.length < 14) receipts.push({ id: r.id, at: r.created_at, name: s.characterId ? names.get(s.characterId) ?? 'Figur' : 'Spielleitung', ...s });
  }

  const estate = await safe(async () => {
    const offers = (await db.prepare('SELECT status,COUNT(*) n FROM estate_offers WHERE campaign_id=? GROUP BY status').bind(C).all<{ status: string; n: number }>()).results;
    const holdings = (await db.prepare(`SELECT kind,COUNT(*) n,SUM(overdue) late FROM estate_holdings WHERE campaign_id=? AND status='active' GROUP BY kind`).bind(C).all<{ kind: string; n: number; late: number | null }>()).results;
    const of = (s: string) => offers.find(o => o.status === s)?.n ?? 0, hold = (k: string) => holdings.find(h => h.kind === k);
    return { offered: of('active'), held: of('draft'), archived: of('archived'), rented: hold('rent')?.n ?? 0, owned: hold('own')?.n ?? 0, overdue: (hold('rent')?.late ?? 0) + (hold('own')?.late ?? 0) };
  }, { offered: 0, held: 0, archived: 0, rented: 0, owned: 0, overdue: 0 });

  const favors = await safe(async () => {
    const row = await db.prepare(`SELECT COUNT(*) open, SUM(CASE WHEN due_on IS NOT NULL AND due_on<=? THEN 1 ELSE 0 END) due FROM favor_obligations
      WHERE campaign_id=? AND status IN ('proposed','confirmed','called','partial','disputed')`).bind(today, C).first<{ open: number; due: number | null }>();
    return { open: row?.open ?? 0, due: row?.due ?? 0 };
  }, { open: 0, due: 0 });

  const runs = await safe(async () => (await db.prepare('SELECT character_id,quest_id,state,status FROM quest_runs WHERE campaign_id=? AND week=?').bind(C, week)
    .all<{ character_id: string; quest_id: string; state: string; status: string }>()).results, []);
  const runOf = new Map(runs.map(r => [r.character_id + '|' + r.quest_id, r]));
  const quests = characters.map(c => ({
    characterId: c.id, name: names.get(c.id)!,
    quests: weeklyQuests(c.id, week).map(q => {
      const r = runOf.get(c.id + '|' + q.id);
      let euroMinor = 0, items = 0;
      if (r) { try { const s = JSON.parse(r.state) as { reward?: { euroMinor?: number; items?: string[] } }; euroMinor = s.reward?.euroMinor ?? 0; items = s.reward?.items?.length ?? 0; } catch { /* leer */ } }
      return { id: q.id, title: q.title, kind: q.kind, status: (r?.status ?? null) as null | 'active' | 'won' | 'partial' | 'failed' | 'fled' | 'knocked_out', euroMinor, items };
    }),
  }));

  const salary = await safe(() => salaryOverview(db, C, nowMs), { period: '', label: '', rows: [], waiting: [] });

  return {
    week, today,
    merchants,
    characters: characters.map(c => ({ id: c.id, name: names.get(c.id)!, balanceMinor: balance.get(c.id) ?? null })),
    moneyMinor: accounts.reduce((sum, r) => sum + r.balance_minor, 0),
    flow, receipts, estate, favors, quests, salary,
  };
}
