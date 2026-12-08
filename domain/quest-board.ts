import { berlinDay } from './engagement-window.ts';
import type { Quest } from './quest-engine.ts';
import { QUESTS } from './quests/index.ts';

/** Drei Aufträge je Figur und Woche. */
export const QUESTS_PER_WEEK = 3;

/** ISO-Woche nach Berliner Kalendertag, z. B. "2026-W50". Neue Woche ab Montag 0 Uhr. */
export function questWeek(nowMs: number) {
  const [y, m, d] = berlinDay(nowMs).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = (date.getUTCDay() + 6) % 7; // Montag = 0
  date.setUTCDate(date.getUTCDate() - weekday + 3); // Donnerstag derselben Woche
  const year = date.getUTCFullYear(), jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((date.getTime() - jan4.getTime()) / 86_400_000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** Montag 0 Uhr der folgenden Woche als Berliner Datum (für die Anzeige "neue Aufträge ab"). */
export function nextWeekStart(nowMs: number) {
  const [y, m, d] = berlinDay(nowMs).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + 7 - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function seeded(seed: number) {
  let s = seed || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1_000_000) / 1_000_000; };
}

/**
 * Glückslos: je Figur und Woche fest gezogen, für jede Figur anders.
 * Eine Ziehung aus der unteren (1–2), einer mittleren (3) und einer oberen Stufe (3–5),
 * immer drei verschiedene Arten. Die Stufe sieht niemand.
 */
export function weeklyQuests(characterId: string, week: string, pool: readonly Quest[] = QUESTS): Quest[] {
  const rng = seeded(hash(characterId + '|' + week));
  const shuffled = [...pool].sort((a, b) => hash(a.id + week) - hash(b.id + week)).map(q => ({ q, k: rng() })).sort((a, b) => a.k - b.k).map(x => x.q);
  const bands: ((q: Quest) => boolean)[] = [q => q.tier <= 2, q => q.tier === 3, q => q.tier >= 3];
  const picked: Quest[] = [];
  for (const band of bands) {
    const next = shuffled.find(q => band(q) && !picked.includes(q) && !picked.some(p => p.kind === q.kind)) ?? shuffled.find(q => band(q) && !picked.includes(q));
    if (next) picked.push(next);
  }
  for (const q of shuffled) if (picked.length < QUESTS_PER_WEEK && !picked.includes(q)) picked.push(q);
  // Reihenfolge mischen, damit die Position nichts über die Schwierigkeit verrät.
  return picked.map(q => ({ q, k: rng() })).sort((a, b) => a.k - b.k).map(x => x.q);
}
