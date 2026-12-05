import { startGoogleLogin } from "@/server/google-auth";
export async function GET(req: Request) { return startGoogleLogin(req); }
