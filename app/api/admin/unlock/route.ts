import { failure, input, json, sameOrigin } from "@/server/access";
import { lockOperator, unlockOperator } from "@/server/operator";

export const dynamic = "force-dynamic";

/** POST unlocks the Betreiber-Dashboard for 30 minutes after re-entering the password; DELETE locks it again. */
export async function POST(req: Request) {
  try { sameOrigin(req); return json(await unlockOperator(req, await input(req, 1000))); } catch (error) { return failure(error, req); }
}
export async function DELETE(req: Request) {
  try { sameOrigin(req); return json(await lockOperator(req)); } catch (error) { return failure(error, req); }
}
