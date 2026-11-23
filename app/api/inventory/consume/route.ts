import {z} from 'zod';
import {actor,database,failure,HttpError,input,json,sameOrigin} from '@/server/access';
import {consumeInventory,consumptionReceipt} from '@/server/inventory-consumption';
const schema=z.object({itemId:z.string().startsWith('item.').max(160),amount:z.number().int().min(1).max(100000),reason:z.string().trim().min(1).max(500),expectedRevision:z.number().int().positive(),expectedCarryRevision:z.number().int().min(0),clientRequestId:z.string().uuid()}).strict();
export async function GET(req:Request){try{const a=await actor(),id=new URL(req.url).searchParams.get('requestId');if(!z.string().uuid().safeParse(id).success)throw new HttpError(400,'Ungültige Verbrauchskennung.');return json({receipt:await consumptionReceipt(database(),a,id!)});}catch(e){return failure(e,req);}}
export async function POST(req:Request){try{sameOrigin(req);const a=await actor(),data=schema.safeParse(await input(req));if(!data.success)throw new HttpError(400,'Ungültiger Verbrauch. Menge und Grund bitte prüfen.');return json(await consumeInventory(database(),a,data.data));}catch(e){return failure(e,req);}}
