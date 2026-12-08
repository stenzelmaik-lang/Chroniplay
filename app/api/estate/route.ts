import { z } from "zod";
import { actor, database, failureWith, gmOnly, input, json, sameOrigin } from "@/server/access";
import { EstateError, estateDeal, estateEnd, estateManagement, estateMarket, saveEstateOffer } from "@/server/estate-core";
export const dynamic = "force-dynamic";
const failure = failureWith(EstateError);
const money = z.number().int().positive().max(9_000_000_000_000).nullable();
const requestId = z.string().regex(/^[A-Za-z0-9-]{8,80}$/);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["rent", "buy"]), characterId: z.string().min(1).max(160), propertyId: z.string().regex(/^estate\.[a-z0-9-]+$/), expectedRevision: z.number().int().min(1), clientRequestId: requestId }).strict(),
  z.object({ action: z.literal("end"), holdingId: z.string().regex(/^holding\.[0-9a-f-]{36}$/), expectedRevision: z.number().int().min(1), clientRequestId: requestId }).strict(),
  z.object({ action: z.literal("offer"), propertyId: z.string().regex(/^estate\.[a-z0-9-]+$/), status: z.enum(["draft", "active", "archived"]), rentMinor: money, priceMinor: money, expectedRevision: z.number().int().min(0) }).strict(),
]);

/** Spieler: freigegebene Objekte und eigene Verträge. Spielleitung mit ?verwalten=1: ganzer Katalog. */
export async function GET(req: Request) {
  try {
    const a = await actor(), db = database(), url = new URL(req.url);
    if (url.searchParams.get("verwalten")) { gmOnly(a); return json(await estateManagement(db, a.campaignId)); }
    return json(await estateMarket(db, { campaignId: a.campaignId, actorId: a.id }, url.searchParams.get("characterId")));
  } catch (e) { return failure(e, req); }
}
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const a = await actor(), db = database(), parsed = schema.safeParse(await input(req, 4000));
    if (!parsed.success) throw new EstateError(400, "Ungültige Eingabe.");
    const body = parsed.data, who = { campaignId: a.campaignId, actorId: a.id };
    if (body.action === "offer") { gmOnly(a); const { action: _a, ...offer } = body; void _a; await saveEstateOffer(db, a.campaignId, offer); return json(await estateManagement(db, a.campaignId)); }
    if (body.action === "end") return json(await estateEnd(db, who, body));
    return json(await estateDeal(db, who, body));
  } catch (e) { return failure(e, req); }
}
