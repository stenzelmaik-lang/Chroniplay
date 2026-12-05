import { failure, input, json, sameOrigin } from "@/server/access";
import { manageCampaignMembership } from "@/server/gm-access";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try { sameOrigin(req); return json(await manageCampaignMembership(req, await input(req, 4000))); } catch (error) { return failure(error, req); }
}
