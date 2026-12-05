import { json } from "@/server/platform-auth";
import { accountFeatures } from "@/server/registration";
export async function GET() { return json(accountFeatures()); }
