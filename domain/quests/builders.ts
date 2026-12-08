import type { Approach, Choice, Damage, Quest, QuestNode, Reward } from '../quest-engine.ts';
import type { TierId } from '../standard-figures.ts';

/** Kurzschreibweisen für die Quest-Texte. */
export const scene = (title: string, text: string, ...choices: Choice[]): QuestNode => ({ kind: 'scene', title, text, choices });
export const go = (label: string, to: string, extra: Partial<Choice> = {}): Choice => ({ label, to, ...extra });
export const check = (title: string, text: string, ...approaches: Approach[]): QuestNode => ({ kind: 'check', title, text, approaches });
export const via = (label: string, pool: string, diff: number, success: string, fail: string, extra: Partial<Approach> = {}): Approach => {
  const [attr, ability] = pool.split('+').map(s => s.trim());
  const disc = ability?.startsWith('#') ? ability.slice(1) : undefined;
  return { label, pool: { attr, ...(disc ? { discipline: disc } : ability ? { ability } : {}) }, diff, success, fail, ...extra };
};
export const fight = (title: string, text: string, name: string, figure: string, tier: TierId, win: string, extra: { yielded?: string; rounds?: number; count?: number } = {}): QuestNode =>
  ({ kind: 'fight', title, text, foe: { name, figure, tier, ...(extra.count ? { count: extra.count } : {}) }, win, ...(extra.yielded ? { yielded: extra.yielded } : {}), ...(extra.rounds ? { rounds: extra.rounds } : {}) });
export const end = (title: string, text: string, outcome: 'success' | 'partial' | 'fail', euro?: [number, number], items?: Reward['items']): QuestNode =>
  ({ kind: 'end', title, text, outcome, ...(euro ? { reward: { euro, ...(items ? { items } : {}) } } : {}) });
export const hit = (levels: number, type: Damage['type'] = 'bashing'): Damage => ({ levels, type });
export const quest = (q: Quest) => q;
