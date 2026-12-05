import { failure, input, json, sameOrigin } from "@/server/access";
import { requestPasswordReset } from "@/server/registration";
export async function POST(req: Request) { try { sameOrigin(req); return json(await requestPasswordReset(req, await input(req)), 202); } catch (e) { return failure(e, req); } }
