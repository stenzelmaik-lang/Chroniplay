import { failure, input, json, sameOrigin } from "@/server/access";
import { decideGmAccess, gmAccessOverview } from "@/server/gm-access";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try { return json(await gmAccessOverview(req)); } catch (error) { return failure(error); }
}
export async function POST(req: Request) {
  try { sameOrigin(req); return json(await decideGmAccess(req, await input(req, 4000))); } catch (error) { return failure(error, req); }
}
