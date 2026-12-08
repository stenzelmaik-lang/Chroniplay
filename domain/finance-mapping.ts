import {z} from 'zod';
const id=z.string().min(1).max(100),revision=z.number().int().positive(),request={clientRequestId:z.string().uuid()};
export const financeMappingInput=z.discriminatedUnion('action',[
 z.object({action:z.literal('propose'),sourceId:id,sourceRevision:revision,characterId:id,characterRevision:revision,amountMinor:z.number().int().min(1).max(9_000_000_000_000),reason:z.string().trim().min(3).max(2000),...request}).strict(),
 z.object({action:z.enum(['approve','withdraw','reject']),proposalId:id,expectedRevision:revision,...request}).strict(),
]);
export type FinanceMappingInput=z.infer<typeof financeMappingInput>;
export const financeProposal=z.object({context:z.literal('finance-mapping'),status:z.enum(['pending','withdrawn','rejected']),sourceId:id,sourceTitle:z.string().max(200),sourceRevision:revision,sourceHash:z.string().regex(/^[a-f0-9]{64}$/),characterId:id,characterTitle:z.string().max(200),characterRevision:revision,amountMinor:z.number().int().min(1).max(9_000_000_000_000),reason:z.string().min(3).max(2000),clientRequestId:z.string().uuid(),requestHash:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
/** Deliberate Euro input: no locale guessing, grouping, exponent or rounding. */
export function openingBalanceMinor(value:string){
 if(value.length>32)return null;
 const match=/^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());if(!match)return null;
 const minor=BigInt(match[1])*BigInt(100)+BigInt((match[2]??'').padEnd(2,'0'));
 return minor>BigInt(0)&&minor<=BigInt(9_000_000_000_000)?Number(minor):null;
}
