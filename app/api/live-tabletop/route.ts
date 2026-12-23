import {z} from 'zod';
import {actor,sameOrigin,input,json,failureWith,HttpError} from '@/server/access';
import {tabletopCommandSchema,TabletopError} from '@/domain/live-tabletop';
import {stageRoom} from '@/server/live-stage';
import {changeTable} from '@/server/live-tabletop';
export const dynamic='force-dynamic';
// Tabletop view: a player places only the own figure and arranges only the own dice tray; the GM places every figure.
// Reading goes through /api/live-stage?tabletop=1, everything else on the table through its existing routes.
const failure=failureWith(TabletopError);
const envelope=z.object({sessionId:z.string().min(1).max(160),runId:z.string().uuid(),command:tabletopCommandSchema}).strict();
export async function POST(req:Request){try{
 sameOrigin(req);const a=await actor(),d=envelope.safeParse(await input(req));
 if(!d.success)throw new HttpError(400,'Ungültige Änderung am Tisch.');
 const {room}=await stageRoom(a,d.data.sessionId);
 return json(await changeTable(a,room,d.data.runId,d.data.command));
}catch(e){return failure(e,req);}}
