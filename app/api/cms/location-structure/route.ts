import {z} from 'zod';
import {actor,database,failure,HttpError,input,json,sameOrigin} from '@/server/access';
import {changeLocationStructure,reorderLocationNode} from '@/server/location-structure';
export const dynamic='force-dynamic';
const schema=z.object({entityId:z.string().min(1).max(160),expectedRevision:z.number().int().min(0),action:z.enum(['rename','move','archive','remove','restore']),title:z.string().trim().min(1).max(160).optional(),parentId:z.string().min(1).max(160).optional(),reason:z.string().trim().min(1).max(500)}).strict();
// Reordering among siblings: the entry is placed directly before `beforeId`, or at the end when it is null.
const reorderSchema=z.object({entityId:z.string().min(1).max(160),expectedRevision:z.number().int().min(0),action:z.literal('reorder'),beforeId:z.string().min(1).max(160).nullable(),reason:z.string().trim().min(1).max(500)}).strict();
export async function POST(req:Request){try{sameOrigin(req);const a=await actor(),body=await input(req);
  if(body&&typeof body==='object'&&(body as {action?:unknown}).action==='reorder'){const data=reorderSchema.safeParse(body);if(!data.success)throw new HttpError(400,'Ungültige Umsortierung.');return json(await reorderLocationNode(database(),a,data.data));}
  const data=schema.safeParse(body);if(!data.success)throw new HttpError(400,'Ungültige Strukturänderung.');return json(await changeLocationStructure(database(),a,data.data));}catch(error){return failure(error,req);}}
