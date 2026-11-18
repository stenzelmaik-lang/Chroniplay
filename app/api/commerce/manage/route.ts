import {actor,database,failure,HttpError,input,json,sameOrigin} from '@/server/access';
import {commerceManagementView,managementInput,manageCommerce} from '@/server/commerce-management';
export async function GET(req:Request){try{const a=await actor();return json(await commerceManagementView(database(),a,new URL(req.url).searchParams.get('merchantId')));}catch(e){return failure(e,req);}}
export async function POST(req:Request){try{sameOrigin(req);const a=await actor(),data=managementInput.safeParse(await input(req));if(!data.success)throw new HttpError(400,'Bitte Händler, Angebot oder begründete Kontobuchung vollständig prüfen.');return json(await manageCommerce(database(),a,data.data));}catch(e){return failure(e,req);}}
