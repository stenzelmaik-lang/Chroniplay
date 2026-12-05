import { env } from "cloudflare:workers";
import { database } from "@/server/database";

/**
 * Kennzahlen für das Betreiber-Dashboard. Only aggregates: no names, e-mail addresses, IP addresses or content.
 * Plattform figures come from D1. Server and traffic figures come from the Cloudflare GraphQL Analytics API when
 * the Worker has CF_ANALYTICS_TOKEN (secret, Account Analytics: Read) and CF_ACCOUNT_ID; otherwise they are omitted.
 */
type Day = { day: string; value: number };
const DAY = 86400000;
const iso = (ms: number) => new Date(ms).toISOString();
/** Fills missing days with 0 so a chart never skips a date. */
function series(rows: { day: string; value: number }[], days: number, now = Date.now()): Day[] {
  const map = new Map(rows.map(r => [r.day, Number(r.value) || 0]));
  return Array.from({ length: days }, (_, i) => { const day = iso(now - (days - 1 - i) * DAY).slice(0, 10); return { day, value: map.get(day) ?? 0 }; });
}

export async function platformMetrics() {
  const db = database(), now = Date.now(), since30 = iso(now - 30 * DAY);
  const n = (q: string, ...binds: unknown[]) => db.prepare(q).bind(...binds).first<{ n: number }>().then(r => Number(r?.n ?? 0));
  const [accounts, verified, blocked, new7, new30, online, active24, active7, active30, pendingGm, entitled, pendingMembers, openInvites,
    campaigns, members, files, feedbackOpen, evenings30, rateBlocked, signups, logins, events24, size, unconfirmed] = await Promise.all([
    n("SELECT count(*) AS n FROM auth_users"),
    n("SELECT count(*) AS n FROM auth_users WHERE email_verified_at IS NOT NULL"),
    n("SELECT count(*) AS n FROM auth_users WHERE status='blocked'"),
    n("SELECT count(*) AS n FROM auth_users WHERE created_at>=?", iso(now - 7 * DAY)),
    n("SELECT count(*) AS n FROM auth_users WHERE created_at>=?", since30),
    n("SELECT count(DISTINCT user_id) AS n FROM auth_sessions WHERE revoked_at IS NULL AND last_seen_at>=?", iso(now - 5 * 60000)),
    n("SELECT count(DISTINCT user_id) AS n FROM auth_sessions WHERE last_seen_at>=?", iso(now - DAY)),
    n("SELECT count(DISTINCT user_id) AS n FROM auth_sessions WHERE last_seen_at>=?", iso(now - 7 * DAY)),
    n("SELECT count(DISTINCT user_id) AS n FROM auth_sessions WHERE last_seen_at>=?", since30),
    n("SELECT count(*) AS n FROM gm_access_requests WHERE status='pending'"),
    n("SELECT count(*) AS n FROM platform_entitlements WHERE status='active'"),
    n("SELECT count(*) AS n FROM campaign_memberships WHERE status='pending'"),
    n("SELECT count(*) AS n FROM auth_access_grants WHERE purpose='invite' AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>?", iso(now)),
    n("SELECT count(*) AS n FROM campaigns WHERE id<>'plattform'"),
    n("SELECT count(*) AS n FROM campaign_memberships WHERE status='active'"),
    db.prepare("SELECT count(*) AS n, coalesce(sum(size),0) AS bytes FROM files").first<{ n: number; bytes: number }>(),
    n("SELECT count(*) AS n FROM feedback_reports WHERE status IN ('eingegangen','in_pruefung')"),
    n("SELECT count(*) AS n FROM played_sessions WHERE played_on>=?", since30.slice(0, 10)),
    n("SELECT count(*) AS n FROM auth_rate_limits WHERE blocked_until>?", iso(now)),
    db.prepare("SELECT substr(created_at,1,10) AS day, count(*) AS value FROM auth_users WHERE created_at>=? GROUP BY day").bind(since30).all<Day>(),
    db.prepare("SELECT substr(created_at,1,10) AS day, count(*) AS value FROM auth_sessions WHERE created_at>=? GROUP BY day").bind(since30).all<Day>(),
    db.prepare("SELECT action, count(*) AS value FROM auth_security_events WHERE created_at>=? GROUP BY action ORDER BY value DESC LIMIT 12").bind(iso(now - DAY)).all<{ action: string; value: number }>(),
    db.prepare("SELECT 1").run(),
    n("SELECT count(DISTINCT email_normalized) AS n FROM auth_email_tokens WHERE purpose='register' AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>?", iso(now)),
  ]);
  const meta = size.meta as { size_after?: number };
  return {
    generatedAt: iso(now),
    accounts: { total: accounts, verified, blocked, new7, new30 },
    activity: { online, active24, active7, active30 },
    waiting: { gmRequests: pendingGm, pendingMemberships: pendingMembers, openInvitations: openInvites, feedbackOpen, unconfirmedRegistrations: unconfirmed },
    platform: { campaigns, memberships: members, entitledGms: entitled, files: Number(files?.n ?? 0), fileBytes: Number(files?.bytes ?? 0), evenings30 },
    security: { rateLimited: rateBlocked, events24: events24.results },
    database: { sizeBytes: typeof meta.size_after === "number" ? meta.size_after : null },
    signupsPerDay: series(signups.results, 30, now),
    loginsPerDay: series(logins.results, 30, now),
  };
}

type Hour = { hour: string; requests: number; errors: number };
export type CloudMetrics =
  | { configured: false }
  | { configured: true; ok: false; error: string }
  | { configured: true; ok: true; fetchedAt: string; hours: Hour[]; days: { day: string; requests: number; errors: number; d1Reads: number; d1Writes: number }[];
      cpuP50: number | null; cpuP99: number | null; requests24: number; errors24: number; r2Bytes: number | null; r2Objects: number | null };

let cache: { at: number; value: CloudMetrics } | null = null;
const CACHE_MS = 5 * 60000;
const QUERY = `query Ops($account: string!, $script: string!, $since24: Time!, $until: Time!, $since7: Date!, $today: Date!) {
  viewer { accounts(filter: {accountTag: $account}) {
    hours: workersInvocationsAdaptive(limit: 200, filter: {scriptName: $script, datetime_geq: $since24, datetime_leq: $until}) {
      sum { requests errors } dimensions { datetimeHour }
    }
    cpu: workersInvocationsAdaptive(limit: 1, filter: {scriptName: $script, datetime_geq: $since24, datetime_leq: $until}) {
      quantiles { cpuTimeP50 cpuTimeP99 }
    }
    days: workersInvocationsAdaptive(limit: 200, filter: {scriptName: $script, date_geq: $since7, date_leq: $today}) {
      sum { requests errors } dimensions { date }
    }
    d1: d1AnalyticsAdaptiveGroups(limit: 200, filter: {date_geq: $since7, date_leq: $today}) {
      sum { readQueries writeQueries } dimensions { date }
    }
    r2: r2StorageAdaptiveGroups(limit: 10, filter: {date_geq: $since7, date_leq: $today}) {
      max { payloadSize objectCount } dimensions { date }
    }
  } }
}`;
type GqlRow<S, D> = { sum?: S; max?: S; quantiles?: S; dimensions?: D };
type Gql = { data?: { viewer?: { accounts?: { hours?: GqlRow<{ requests: number; errors: number }, { datetimeHour: string }>[];
  cpu?: GqlRow<{ cpuTimeP50: number; cpuTimeP99: number }, never>[]; days?: GqlRow<{ requests: number; errors: number }, { date: string }>[];
  d1?: GqlRow<{ readQueries: number; writeQueries: number }, { date: string }>[]; r2?: GqlRow<{ payloadSize: number; objectCount: number }, { date: string }>[] }[] } };
  errors?: { message: string }[] };

export async function cloudMetrics(fetcher: typeof fetch = fetch): Promise<CloudMetrics> {
  const e = env as unknown as { CF_ANALYTICS_TOKEN?: string; CF_ACCOUNT_ID?: string; CF_WORKER_NAME?: string };
  const token = e.CF_ANALYTICS_TOKEN || process.env.CF_ANALYTICS_TOKEN, account = e.CF_ACCOUNT_ID || process.env.CF_ACCOUNT_ID;
  if (!token || !account) return { configured: false };
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const now = Date.now(), until = iso(now), since24 = iso(now - DAY), today = until.slice(0, 10), since7 = iso(now - 6 * DAY).slice(0, 10);
  let value: CloudMetrics;
  try {
    const response = await fetcher("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { account, script: e.CF_WORKER_NAME || "chronik-von-kleve", since24, until, since7, today } }),
      signal: AbortSignal.timeout(8000),
    });
    const body = await response.json() as Gql;
    const a = body.data?.viewer?.accounts?.[0];
    if (!response.ok || !a) throw new Error(body.errors?.[0]?.message ?? "HTTP " + response.status);
    const hourMap = new Map<string, Hour>();
    for (const r of a.hours ?? []) {
      const key = (r.dimensions?.datetimeHour ?? "").slice(0, 13);
      const h = hourMap.get(key) ?? { hour: key, requests: 0, errors: 0 };
      h.requests += r.sum?.requests ?? 0; h.errors += r.sum?.errors ?? 0; hourMap.set(key, h);
    }
    const hours = Array.from({ length: 24 }, (_, i) => { const key = iso(now - (23 - i) * 3600000).slice(0, 13); return hourMap.get(key) ?? { hour: key, requests: 0, errors: 0 }; });
    const dayKeys = Array.from({ length: 7 }, (_, i) => iso(now - (6 - i) * DAY).slice(0, 10));
    const days = dayKeys.map(day => ({
      day,
      requests: (a.days ?? []).filter(r => r.dimensions?.date === day).reduce((t, r) => t + (r.sum?.requests ?? 0), 0),
      errors: (a.days ?? []).filter(r => r.dimensions?.date === day).reduce((t, r) => t + (r.sum?.errors ?? 0), 0),
      d1Reads: (a.d1 ?? []).filter(r => r.dimensions?.date === day).reduce((t, r) => t + (r.sum?.readQueries ?? 0), 0),
      d1Writes: (a.d1 ?? []).filter(r => r.dimensions?.date === day).reduce((t, r) => t + (r.sum?.writeQueries ?? 0), 0),
    }));
    const r2 = (a.r2 ?? []).slice().sort((x, y) => (y.dimensions?.date ?? "").localeCompare(x.dimensions?.date ?? ""));
    const latest = r2.length ? r2.filter(r => r.dimensions?.date === r2[0].dimensions?.date) : [];
    value = {
      configured: true, ok: true, fetchedAt: until, hours, days,
      cpuP50: a.cpu?.[0]?.quantiles?.cpuTimeP50 ?? null, cpuP99: a.cpu?.[0]?.quantiles?.cpuTimeP99 ?? null,
      requests24: hours.reduce((t, h) => t + h.requests, 0), errors24: hours.reduce((t, h) => t + h.errors, 0),
      r2Bytes: latest.length ? latest.reduce((t, r) => t + (r.max?.payloadSize ?? 0), 0) : null,
      r2Objects: latest.length ? latest.reduce((t, r) => t + (r.max?.objectCount ?? 0), 0) : null,
    };
  } catch (error) {
    // Never echo the token or the raw response; only a short reason for the operator.
    value = { configured: true, ok: false, error: error instanceof Error ? error.message.slice(0, 160) : "Unbekannter Fehler" };
  }
  cache = { at: Date.now(), value };
  return value;
}
