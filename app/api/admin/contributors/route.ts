import { failure, input, json, sameOrigin } from "@/server/access";
import { requireOperator } from "@/server/operator";
import { contributorApplications, decideContributor } from "@/server/registration";

// Operator only: 404 for everyone else, 403 while the operator area is locked.
export async function GET(req: Request) { try { await requireOperator(req); return json({ applications: await contributorApplications() }); } catch (e) { return failure(e, req); } }
export async function POST(req: Request) { try { sameOrigin(req); const op = await requireOperator(req); return json(await decideContributor(op.id, await input(req))); } catch (e) { return failure(e, req); } }
