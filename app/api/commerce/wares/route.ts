import { env } from "cloudflare:workers";
import { actor, database, failure, gmOnly, HttpError, json, sameOrigin } from "@/server/access";
import { customWareImage, listCustomWares, saveCustomWare } from "@/server/commerce-wares";
export const dynamic = "force-dynamic";

/** ?image=<id> liefert das Bild einer eigenen Ware; ohne Parameter die Liste für die Spielleitung. */
export async function GET(req: Request) {
  try {
    const a = await actor(), db = database(), image = new URL(req.url).searchParams.get("image");
    if (image) {
      const file = await customWareImage(db, a, image);
      if (!env.BUCKET) throw new HttpError(503, "Bildspeicher momentan nicht erreichbar.");
      const object = await env.BUCKET.get(file.key);
      if (!object) throw new HttpError(404, "Bild nicht gefunden.");
      return new Response(object.body as ReadableStream, { headers: { "content-type": file.mime, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" } });
    }
    gmOnly(a);
    return json({ wares: await listCustomWares(db, a.campaignId, true) });
  } catch (e) { return failure(e, req); }
}

export async function POST(req: Request) {
  try {
    sameOrigin(req);
    if (Number(req.headers.get("content-length") || 0) > 6 * 1024 * 1024) throw new HttpError(413, "Bitte maximal 5 MB hochladen.");
    const a = await actor();
    return json(await saveCustomWare(database(), env.BUCKET, a, await req.formData()));
  } catch (e) { return failure(e, req); }
}
