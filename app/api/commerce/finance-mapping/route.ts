import {z} from 'zod';
import {actor,database,failure,HttpError,input,json,sameOrigin} from '@/server/access';
import {financeMappingInput} from '@/domain/finance-mapping';
import {financeMappingView,financeMappingStatus,financeMappingCommand} from '@/server/finance-mapping';
export async function GET(req:Request){try{const a=await actor(),id=new URL(req.url).searchParams.get('requestId');if(id){if(!z.string().uuid().safeParse(id).success)throw new HttpError(400,'Ungültige Anfragekennung.');return json(await financeMappingStatus(database(),a,id));}return json(await financeMappingView(database(),a));}catch(e){return failure(e,req);}}
export async function POST(req:Request){try{sameOrigin(req);const a=await actor(),parsed=financeMappingInput.safeParse(await input(req));if(!parsed.success)throw new HttpError(400,'Zuordnung und bewusst gewählten Eurobetrag bitte vollständig prüfen.');return json(await financeMappingCommand(database(),a,parsed.data));}catch(e){return failure(e,req);}}
