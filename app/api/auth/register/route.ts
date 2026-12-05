import { failure, input, json, sameOrigin } from "@/server/access";
import { register } from "@/server/registration";

// Open registration only when REGISTRATION_OPEN=1 and mail delivery is configured (fail-closed).
export async function POST(req: Request) { try { sameOrigin(req); return json(await register(req, await input(req)), 202); } catch (e) { return failure(e, req); } }
