import { actor, database, gmOnly, input, sameOrigin, json, failure, HttpError } from '@/server/access';
import { layoutCommandSchema } from '@/domain/board-layout';
import { readLayout, saveLayout } from '@/server/board-layout';
export const dynamic = 'force-dynamic';
/** Netzplan of the interactive plot network (30.11.2026). SL only, like every command-center route. */
export async function GET(req: Request) {
  try {
    const a = await actor(); gmOnly(a);
    const scope = new URL(req.url).searchParams.get('scope') || '';
    if (!/^[A-Za-z0-9:_-]{1,100}$/.test(scope)) throw new HttpError(400, 'Ungültiger Bereich für den Netzplan.');
    return json({ layout: await readLayout(database(), a, scope) });
  } catch (e) { return failure(e, req); }
}
export async function POST(req: Request) {
  try {
    sameOrigin(req); const a = await actor(); gmOnly(a);
    const command = layoutCommandSchema.safeParse(await input(req, 64_000));
    if (!command.success) throw new HttpError(400, command.error.issues[0].message);
    return json({ layout: await saveLayout(database(), a, command.data) });
  } catch (e) { return failure(e, req); }
}
