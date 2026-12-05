import { failure, input, json, sameOrigin } from "@/server/access";
import { changeMyGmRequest, myGmAccess } from "@/server/gm-access";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try { return json(await myGmAccess(req)); } catch (error) { return failure(error); }
}
export async function POST(req: Request) {
  try { sameOrigin(req); return json(await changeMyGmRequest(req, await input(req, 4000))); } catch (error) { return failure(error, req); }
}
