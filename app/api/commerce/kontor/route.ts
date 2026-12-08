import { actor, database, failure, json } from "@/server/access";
import { kontorView } from "@/server/kontor";
export const dynamic = "force-dynamic";

/** Lagebild des Kontors (nur Spielleitung, nur Lesen). */
export async function GET(req: Request) {
  try { const a = await actor(); return json(await kontorView(database(), a)); } catch (e) { return failure(e, req); }
}
