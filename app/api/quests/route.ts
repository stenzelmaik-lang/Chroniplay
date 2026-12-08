import { z } from "zod";
import { actor, database, failureWith, input, json, sameOrigin } from "@/server/access";
import { QuestError, questAct, questBoard, questStart } from "@/server/quest-runs";
export const dynamic = "force-dynamic";
const failure = failureWith(QuestError);
const schema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("start"), characterId: z.string().min(1).max(160), questId: z.string().regex(/^q-[a-z0-9-]{2,60}$/) }).strict(),
  z.object({ op: z.literal("act"), runId: z.string().regex(/^quest\.[0-9a-f-]{36}$/), expectedRevision: z.number().int().min(1),
    action: z.discriminatedUnion("type", [
      z.object({ type: z.literal("choose"), index: z.number().int().min(0).max(12), willpower: z.boolean().optional() }).strict(),
      z.object({ type: z.literal("flee") }).strict(),
      z.object({ type: z.literal("joker"), npcId: z.string().min(1).max(160) }).strict(),
    ]) }).strict(),
]);

/** Auftragsbrett der Woche für die gewählte eigene Figur. */
export async function GET(req: Request) {
  try {
    const a = await actor(), url = new URL(req.url);
    return json(await questBoard(database(), a, url.searchParams.get("characterId")));
  } catch (e) { return failure(e, req); }
}
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const a = await actor(), db = database(), parsed = schema.safeParse(await input(req, 2000));
    if (!parsed.success) throw new QuestError(400, "Ungültige Eingabe.");
    const body = parsed.data;
    if (body.op === "start") return json(await questStart(db, a, body));
    return json(await questAct(db, a, body));
  } catch (e) { return failure(e, req); }
}
