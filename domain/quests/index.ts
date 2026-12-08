import type { Quest } from '../quest-engine.ts';
import { PACK_1 } from './pack-1.ts';
import { PACK_2 } from './pack-2.ts';
import { PACK_3 } from './pack-3.ts';

/** Alle Nachtgeschäfte. Neue Pakete hier anhängen. */
export const QUESTS: readonly Quest[] = [...PACK_1, ...PACK_2, ...PACK_3];
export const questById = (id: string) => QUESTS.find(q => q.id === id);
