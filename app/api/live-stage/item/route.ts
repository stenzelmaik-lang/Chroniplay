import {z} from 'zod';
import {actor,sameOrigin,input,json,failure,HttpError} from '@/server/access';
import {stageSnapshot} from '@/server/live-stage';
import {showStageItem} from '@/server/stage-item';
export const dynamic='force-dynamic';
const schema=z.object({sessionId:z.string().min(1).max(160),itemId:z.string().startsWith('item.').max(160),use:z.boolean().default(false)}).strict();
/** Ausrüstung am Spieltisch: the player shows or uses one own carried item for the whole round. */
export async function POST(req:Request){try{sameOrigin(req);const a=await actor(),d=schema.safeParse(await input(req));if(!d.success)throw new HttpError(400,'Ungültiger Gegenstand.');await showStageItem(a,d.data.sessionId,d.data.itemId,d.data.use);return json(await stageSnapshot(a,d.data.sessionId));}catch(e){return failure(e,req);}}
