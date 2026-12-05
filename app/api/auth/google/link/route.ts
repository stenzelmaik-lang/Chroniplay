import { failure, input, json, sameOrigin } from "@/server/access";
import { googleLinkState, startGoogleLink, unlinkGoogle } from "@/server/google-auth";
export async function GET(req: Request) { try { return json(await googleLinkState(req)); } catch (e) { return failure(e, req); } }
export async function POST(req: Request) { try { sameOrigin(req); return await startGoogleLink(req, await input(req)); } catch (e) { return failure(e, req); } }
export async function DELETE(req: Request) { try { sameOrigin(req); return json(await unlinkGoogle(req, await input(req))); } catch (e) { return failure(e, req); } }
