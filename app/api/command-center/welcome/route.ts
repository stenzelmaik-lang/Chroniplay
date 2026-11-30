import { actor, database, gmOnly, input, sameOrigin, json, failure, HttpError } from '@/server/access';
import { welcomeCommandSchema } from '@/domain/table-welcome';
import { readWelcome, saveWelcome } from '@/server/table-welcome';
export const dynamic = 'force-dynamic';
/** Szene 00 · Begrüßung of an evening (30.11.2026). Prepared by the SL only; the table reads it through the live stage. */
export async function GET(req: Request) {
  try {
    const a = await actor(); gmOnly(a);
    const sessionId = new URL(req.url).searchParams.get('sessionId') || '';
    if (!/^[A-Za-z0-9:_-]{1,100}$/.test(sessionId)) throw new HttpError(400, 'Ungültiger Spielabend.');
    return json({ welcome: await readWelcome(database(), a, sessionId) });
  } catch (e) { return failure(e, req); }
}
export async function POST(req: Request) {
  try {
    sameOrigin(req); const a = await actor(); gmOnly(a);
    const command = welcomeCommandSchema.safeParse(await input(req, 16_000));
    if (!command.success) throw new HttpError(400, command.error.issues[0].message);
    return json({ welcome: await saveWelcome(database(), a, command.data) });
  } catch (e) { return failure(e, req); }
}
