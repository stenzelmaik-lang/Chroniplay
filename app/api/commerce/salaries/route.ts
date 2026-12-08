import { actor, database, failure, gmOnly, json, sameOrigin } from "@/server/access";
import { runSalaries, salaryOverview } from "@/server/commerce-salary";
import { SALARY_TABLE } from "@/domain/salary";
export const dynamic = "force-dynamic";

/** Gehaltsübersicht des laufenden Monats für die Spielleitung. */
export async function GET(req: Request) {
  try { const a = await actor(); gmOnly(a); return json({ ...(await salaryOverview(database(), a.campaignId)), table: SALARY_TABLE }); }
  catch (e) { return failure(e, req); }
}
/** Lauf sofort anstoßen (sonst täglich per Cron). Doppelt zahlt er nie. */
export async function POST(req: Request) {
  try { sameOrigin(req); const a = await actor(); gmOnly(a); const result = await runSalaries(database()); return json({ result, ...(await salaryOverview(database(), a.campaignId)), table: SALARY_TABLE }); }
  catch (e) { return failure(e, req); }
}
