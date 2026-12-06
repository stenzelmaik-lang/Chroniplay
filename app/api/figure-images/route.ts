import {env} from 'cloudflare:workers';
import {actor,sameOrigin,json,failure,HttpError,gmOnly} from '@/server/access';
import {storeFigureImage} from '@/server/live-figures';
import {validMediaBytes} from '@/domain/media-upload';
export const dynamic='force-dynamic';
const MAX=10*1024*1024,types=['image/webp','image/png','image/jpeg'];
/**
 * POST (GM only): one catalogue picture of a standard figure. Form fields: file (WebP/PNG/JPEG up to 10 MB), role
 * ("portrait" = half body for the GM, "fullbody" = cut-out picture for the table), typeId (optional; else the file name
 * without extension, e.g. "animal_wolf.webp"). Players 403, anonymous 401.
 */
export async function POST(req:Request){try{
 sameOrigin(req);const a=await actor();gmOnly(a);
 if(Number(req.headers.get('content-length')||0)>MAX+64*1024)throw new HttpError(413,'Bitte maximal 10 MB je Bild.');
 const form=await req.formData(),file=form.get('file'),role=String(form.get('role')||'');
 if(!(file instanceof File)||!types.includes(file.type)||!file.size||file.size>MAX)throw new HttpError(400,'Erlaubt sind WebP, PNG oder JPEG bis 10 MB.');
 if(role!=='portrait'&&role!=='fullbody')throw new HttpError(400,'Unbekannte Bildart.');
 const typeId=String(form.get('typeId')||file.name.replace(/\.[a-z0-9]+$/i,'')).trim();
 if(!/^[a-z0-9_]{1,60}$/.test(typeId))throw new HttpError(400,'Der Dateiname muss die Figuren-ID sein, z. B. animal_wolf.webp.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(!validMediaBytes(file.type,bytes))throw new HttpError(400,'Dateiinhalt und Dateityp stimmen nicht überein.');
 if(!env.BUCKET)throw new HttpError(503,'Dateispeicher nicht erreichbar.');
 const r=await storeFigureImage(a,env.BUCKET,{typeId,role,name:file.name,mime:file.type,bytes});
 return json({fileId:r.fileId,typeId,role,unchanged:r.unchanged,assets:r.assets});
}catch(e){return failure(e,req);}}
