import type { Quest } from '../quest-engine.ts';
import { PACK_1 } from './pack-1.ts';

/** Alle Nachtgeschäfte. Neue Pakete hier anhängen. */
export const QUESTS: readonly Quest[] = [...PACK_1];
export const questById = (id: string) => QUESTS.find(q => q.id === id);
