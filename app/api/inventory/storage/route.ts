import { z } from "zod";
import { actor, database, failure, HttpError, input, json, sameOrigin } from "@/server/access";
import { inventoryProjection, inventoryWriteContext } from "@/server/inventory";
import { storageTiers } from "@/domain/inventory";
export const dynamic = "force-dynamic";

const schema = z.object({ characterId: z.string().min(1).max(160), tier: z.number().int().min(1).max(storageTiers.length - 1), expectedRevision: z.number().int().min(0) }).strict();

/** Lager um eine Stufe ausbauen: bezahlt vom Konto der Figur, mit Beleg, genau einmal je Stufe. */
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const a = await actor(), raw = schema.safeParse(await input(req));
    if (!raw.success) throw new HttpError(400, raw.error.issues[0].message);
    const data = raw.data, db = database(), context = await inventoryWriteContext(db, a, data.characterId);
    if (context.character.owner_id !== a.id) throw new HttpError(403, "Das Lager baut nur der Eigentümer der Figur aus.");
    if (context.carry.revision !== data.expectedRevision) throw new HttpError(409, "Das Inventar wurde inzwischen geändert. Bitte den aktuellen Stand laden.");
    if (context.carry.storageTier !== data.tier - 1) throw new HttpError(409, "Das Lager wird Stufe für Stufe ausgebaut.");
    const tier = storageTiers[data.tier], price = tier.priceMinor;
    const account = await db.prepare("SELECT balance_minor FROM commerce_accounts WHERE campaign_id=? AND character_id=? AND owner_id=?").bind(a.campaignId, data.characterId, a.id).first<{ balance_minor: number }>();
    if (!account || account.balance_minor < price) throw new HttpError(409, `Für ${tier.label} fehlen ${((price - (account?.balance_minor ?? 0)) / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" })} auf dem Konto.`);
    const now = new Date().toISOString(), op = crypto.randomUUID(), carryId = "carry." + data.characterId, C = a.campaignId;
    const requestId = `storage:${data.characterId}:${data.tier}`;
    const guard = "EXISTS(SELECT 1 FROM records c WHERE c.id=? AND c.campaign_id=? AND c.owner_id=? AND c.kind='inventory_carry' AND json_extract(c.body,'$._storageOp')=?)";
    const g = [carryId, C, a.id, op];
    const result = await db.batch([
      db.prepare("INSERT OR IGNORE INTO records(id,campaign_id,owner_id,kind,visibility,title,body,gm_body,version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(carryId, C, a.id, "inventory_carry", "private", data.characterId, '{"profile":"BODY_ONLY"}', "", 0, now, now),
      db.prepare(`UPDATE records SET body=json_set(body,'$.storageTier',?,'$._storageOp',?,'$._inventoryMutation',?,'$._inventoryActor',?),version=version+1,updated_at=?
        WHERE id=? AND campaign_id=? AND owner_id=? AND kind='inventory_carry' AND version=? AND COALESCE(json_extract(body,'$.storageTier'),0)=?
        AND EXISTS(SELECT 1 FROM commerce_accounts WHERE campaign_id=? AND character_id=? AND owner_id=? AND balance_minor>=?)
        AND NOT EXISTS(SELECT 1 FROM commerce_receipts WHERE campaign_id=? AND actor_id=? AND client_request_id=?)`)
        .bind(data.tier, op, op, a.id, now, carryId, C, a.id, data.expectedRevision, data.tier - 1, C, data.characterId, a.id, price, C, a.id, requestId),
      db.prepare(`UPDATE commerce_accounts SET balance_minor=balance_minor-?,version=version+1,updated_at=? WHERE campaign_id=? AND character_id=? AND owner_id=? AND balance_minor>=? AND ${guard}`)
        .bind(price, now, C, data.characterId, a.id, price, ...g),
      db.prepare(`INSERT INTO commerce_receipts(id,campaign_id,actor_id,client_request_id,request_hash,operation_id,kind,body,created_at) SELECT ?,?,?,?,?,?,'adjustment',?,? WHERE ${guard}`)
        .bind("storage." + crypto.randomUUID(), C, a.id, requestId, requestId, op,
          JSON.stringify({ characterId: data.characterId, deltaMinor: -price, currency: "EUR", reason: `Lagerausbau: ${tier.label} (${tier.slots} Plätze)`, automatic: "storage", tier: data.tier }), now, ...g),
    ]);
    if (!result[1].meta.changes) throw new HttpError(409, "Der Ausbau konnte nicht gebucht werden. Bitte den aktuellen Stand laden.");
    return json(await inventoryProjection(db, { ...a, gm: false, role: "player" }, data.characterId));
  } catch (e) { return failure(e, req); }
}
