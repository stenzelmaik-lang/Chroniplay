import {z} from 'zod';
import {inventoryCategories} from './inventory.ts';
export const legacyRepairInput=z.object({itemId:z.string().startsWith('item.').max(160),characterId:z.string().min(1).max(160),expectedRevision:z.number().int().positive(),expectedCarryRevision:z.number().int().min(0),sourceHash:z.string().regex(/^[a-f0-9]{64}$/),name:z.string().trim().min(1).max(200),category:z.enum(inventoryCategories),quantity:z.number().int().min(1).max(100000),description:z.string().max(10000),unitWeightGrams:z.number().int().min(0).max(100000000).nullable(),reason:z.string().trim().min(3).max(1000),clientRequestId:z.string().uuid()}).strict();
export type LegacyRepairInput=z.infer<typeof legacyRepairInput>;
