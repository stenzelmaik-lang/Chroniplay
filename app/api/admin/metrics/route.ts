import { failure, json } from "@/server/access";
import { requireOperator } from "@/server/operator";
import { cloudMetrics, platformMetrics } from "@/server/operator-metrics";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireOperator(req);
    const [platform, cloud] = await Promise.all([platformMetrics(), cloudMetrics()]);
    return json({ platform, cloud });
  } catch (error) { return failure(error); }
}
