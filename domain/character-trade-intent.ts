import {z} from 'zod';
const id=z.string().min(1).max(160),revision=z.number().int().positive(),request={clientRequestId:z.string().uuid()};
export const tradeInputSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('offer'),characterId:id,itemId:id,quantity:z.number().int().min(1).max(100000),recipientId:id,priceMinor:z.number().int().min(0).max(9_000_000_000_000),expiresInHours:z.number().int().min(1).max(168),includeImages:z.boolean(),expectedRevision:revision,expectedCarryRevision:z.number().int().min(0),...request}).strict(),
 z.object({action:z.literal('accept'),tradeId:id,characterId:id,expectedRevision:revision,...request}).strict(),
 z.object({action:z.enum(['cancel','reject']),tradeId:id,expectedRevision:revision,...request}).strict(),
]);
export type TradeInput=z.infer<typeof tradeInputSchema>;
const pending=z.object({scope:z.string().min(1).max(400),label:z.string().min(1).max(400),request:tradeInputSchema}).strict();
export type PendingTrade=z.infer<typeof pending>;
export function readTradeIntent(raw:string|null,scope:string):PendingTrade|null{try{const parsed=pending.safeParse(JSON.parse(raw??'null'));return parsed.success&&parsed.data.scope===scope?parsed.data:null;}catch{return null;}}
