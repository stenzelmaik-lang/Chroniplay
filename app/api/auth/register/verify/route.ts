import { failure, input, json, sameOrigin } from "@/server/access";
import { verifyRegistration } from "@/server/registration";
export async function POST(req: Request) { try { sameOrigin(req); return json(await verifyRegistration(req, await input(req))); } catch (e) { return failure(e, req); } }
