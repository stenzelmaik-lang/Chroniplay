import {z} from 'zod';
import {actor,database,failure,HttpError,input,json,sameOrigin} from '@/server/access';
import {saleOffers,saleReceipt,sellInventory} from '@/server/commerce-sale';
import {saleInputSchema as schema} from '@/domain/commerce-sale-intent';
export async function GET(req:Request){try{const a=await actor(),q=new URL(req.url).searchParams,id=q.get('requestId');if(id){if(!z.string().uuid().safeParse(id).success)throw new HttpError(400,'Ungültige Anfragekennung.');return json({receipt:await saleReceipt(database(),a,id)});}return json(await saleOffers(database(),a,q.get('itemId')??''));}catch(e){return failure(e,req);}}
export async function POST(req:Request){try{sameOrigin(req);const a=await actor(),parsed=schema.safeParse(await input(req));if(!parsed.success)throw new HttpError(400,'Ungültiger Rückkaufauftrag. Preis und Besitzer bestimmt der Server.');return json(await sellInventory(database(),a,parsed.data));}catch(e){return failure(e,req);}}
