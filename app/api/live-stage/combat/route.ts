import {actor,sameOrigin,input,json,failure,HttpError} from '@/server/access';
import {account} from '@/server/account-profile';
import {stageSnapshot} from '@/server/live-stage';
import {arsenal,combatCommand,combatView} from '@/server/item-combat';
export const dynamic='force-dynamic';
/** Ausgespielte Gegenstände: GET liest die Werte einer Karte oder das Arsenal der Spielleitung, POST führt eine Ansage aus (Angriff, Schaden, Nachladen …). */
export async function GET(req:Request){try{const a=await actor(),q=new URL(req.url).searchParams;if(q.get('view')==='arsenal')return json(arsenal(a));const sessionId=q.get('sessionId')||'',objectId=q.get('objectId')||'';if(!sessionId||sessionId.length>160||!objectId||objectId.length>160)throw new HttpError(400,'Karte fehlt.');return json(await combatView(a,(await account(req)).id,sessionId,objectId));}catch(e){return failure(e,req);}}
export async function POST(req:Request){try{sameOrigin(req);const a=await actor(),d=await input(req) as {sessionId?:unknown};const result=await combatCommand(a,(await account(req)).id,d);return json({result,snapshot:await stageSnapshot(a,String(d.sessionId))});}catch(e){return failure(e,req);}}
