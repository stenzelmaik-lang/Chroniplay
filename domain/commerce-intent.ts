import {z} from 'zod';
const id=z.string().min(1).max(160);
const requestSchema=z.object({action:z.literal('purchase'),characterId:id,stockId:id,quantity:z.number().int().min(1).max(100000),expectedStockRevision:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),clientRequestId:z.string().uuid()}).strict();
const pendingSchema=z.object({scope:z.string().min(1).max(400),itemName:z.string().min(1).max(200),request:requestSchema}).strict();
export type PendingPurchase=z.infer<typeof pendingSchema>;
export function readPurchaseIntent(raw:string|null,scope:string):PendingPurchase|null{
 if(!raw)return null;
 try{const parsed=pendingSchema.safeParse(JSON.parse(raw));return parsed.success&&parsed.data.scope===scope?parsed.data:null;}catch{return null;}
}
/** A pending decision retains its exact approved quote, quantity and request
 * identity even when refreshed stock or a different selection becomes visible. */
export function purchaseIntent(pending:PendingPurchase|null,scope:string,selection:{characterId:string;stockId:string;quantity:number;expectedStockRevision:number;itemName:string}):PendingPurchase{
 if(pending?.scope===scope)return pending;
 const {itemName,...request}=selection;
 return pendingSchema.parse({scope,itemName,request:{...request,action:'purchase',clientRequestId:crypto.randomUUID()}});
}
