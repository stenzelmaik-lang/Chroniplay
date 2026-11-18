import { z } from 'zod';
import { actor,database,failure,HttpError,input,json,sameOrigin } from '@/server/access';
import {commerceView,purchase} from '@/server/commerce';
const purchaseInput=z.object({action:z.literal('purchase'),characterId:z.string().min(1).max(160),stockId:z.string().min(1).max(160),expectedStockRevision:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),quantity:z.number().int().min(1).max(100000),clientRequestId:z.string().uuid()}).strict();
export async function GET(req:Request){try{const a=await actor(),params=new URL(req.url).searchParams;return json(await commerceView(database(),a,params.get('characterId'),params.get('merchantId')));}catch(e){return failure(e,req);}}
export async function POST(req:Request){try{sameOrigin(req);const a=await actor(),data=purchaseInput.safeParse(await input(req));if(!data.success)throw new HttpError(400,'Ungültiger Kaufauftrag. Preise und Eigentümer werden vom Server bestimmt.');return json(await purchase(database(),a,data.data));}catch(e){return failure(e,req);}}
