import {z} from 'zod';
export const saleInputSchema=z.object({itemId:z.string().startsWith('item.').max(160),stockId:z.string().min(1).max(160),quantity:z.number().int().min(1).max(100000),expectedRevision:z.number().int().positive(),expectedCarryRevision:z.number().int().min(0),expectedStockRevision:z.number().int().positive(),expectedMerchantRevision:z.number().int().positive(),clientRequestId:z.string().uuid()}).strict();
export type SaleInput=z.infer<typeof saleInputSchema>;
