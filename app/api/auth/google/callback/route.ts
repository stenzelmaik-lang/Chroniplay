import { googleCallback } from "@/server/google-auth";
export async function GET(req: Request) { return googleCallback(req); }
