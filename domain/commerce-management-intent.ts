import {z} from 'zod';
const id=z.string().min(1).max(160),revision=z.number().int().min(0),request={clientRequestId:z.string().uuid()};
const status=z.enum(['draft','active','archived']);
export const managementInput=z.discriminatedUnion('action',[
  z.object({action:z.literal('merchant'),id:id.optional(),expectedRevision:revision,name:z.string().trim().min(1).max(200),role:z.string().trim().min(1).max(300),description:z.string().trim().max(10000),gmNotes:z.string().trim().max(10000),status,buybackBasisPoints:z.number().int().min(0).max(10000),...request}).strict(),
  z.object({action:z.literal('stock'),id:id.optional(),merchantId:id,catalogItemId:z.string().regex(/^(?:item[.][a-z0-9-]+|custom[.][0-9a-f-]{36})$/),expectedRevision:revision,unitPriceMinor:z.number().int().min(1).max(9_000_000_000_000).nullable(),quantity:z.number().int().min(0).max(1000000),status,...request}).strict(),
  z.object({action:z.literal('adjustment'),characterId:id,deltaMinor:z.number().int().min(-9_000_000_000_000).max(9_000_000_000_000).refine(n=>n!==0),reason:z.string().trim().min(3).max(2000),...request}).strict(),
]);
export type ManagementInput=z.infer<typeof managementInput>;
export type ManagementPayload=ManagementInput extends infer T?T extends ManagementInput?Omit<T,'clientRequestId'>:never:never;
const pending=z.object({scope:z.string().min(1).max(400),label:z.string().min(1).max(400),request:managementInput}).strict();
export type PendingManagement=z.infer<typeof pending>;
export function readManagementIntent(raw:string|null,scope:string):PendingManagement|null{
 try{const result=pending.safeParse(JSON.parse(raw??'null'));return result.success&&result.data.scope===scope?result.data:null;}catch{return null;}
}
export function managementIntent(original:PendingManagement|null,scope:string,payload:ManagementPayload,label:string):PendingManagement{
 if(original?.scope===scope)return original;
 return pending.parse({scope,label,request:{...payload,clientRequestId:crypto.randomUUID()}});
}
