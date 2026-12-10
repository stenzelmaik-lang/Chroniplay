import type { NovelAction, NovelView } from '@/domain/novel/engine';

export type View = NovelView & { stale?: boolean };
export type HeroCard = { id: string; name: string; clan: string; tagline: string; portrait: string; sprite: string; place: string; bg: string; disciplines: Record<string, number>; top: [string, number][]; note: string; tools: string[]; focus?: string[] };
export type Overview = {
  title: string; subtitle: string; keyArt: string | null; heroes: HeroCard[];
  saves: { saveId: string; hero: string; scene: string; status: string; updatedAt: string; xp: number }[];
  assets: { dir: string | null; script: string | null; problem: string | null; demo: boolean; total: number; ok: number; problems: string[] };
};

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Fehler ${res.status}`);
  return data as T;
}
export const api = {
  overview: () => call<Overview>('/novel-api/state'),
  create: () => call<View>('/novel-api/new', {}),
  load: (id: string) => call<View>(`/novel-api/save/${id}`),
  act: (id: string, action: NovelAction) => call<View>(`/novel-api/save/${id}/act`, { action }),
};
export const assetUrl = (id: string | null | undefined, saveId?: string) => id ? `/novel-asset/${id}${saveId ? `?save=${saveId}` : ''}` : undefined;
