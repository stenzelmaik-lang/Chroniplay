import { z } from "zod";

/** Plattform-Öffnung Phase 1: inputs for the SL access request and the operator's decision. */
export const gmRequestInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request"), message: z.string().trim().max(1000) }).strict(),
  z.object({ action: z.literal("withdraw"), id: z.string().min(1).max(100), version: z.number().int().min(1) }).strict(),
]);
export const gmDecisionInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), id: z.string().min(1).max(100), version: z.number().int().min(1), reason: z.string().trim().max(500) }).strict(),
  z.object({ action: z.literal("reject"), id: z.string().min(1).max(100), version: z.number().int().min(1), reason: z.string().trim().min(3).max(500) }).strict(),
  z.object({ action: z.literal("revoke"), memberId: z.string().min(1).max(100), version: z.number().int().min(1), reason: z.string().trim().min(3).max(500) }).strict(),
]);
/** Operator assigns an account to a campaign or pauses/restores it there. Only Spieler and SL; never owner or editor. */
export const membershipInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), accountId: z.string().min(1).max(100), campaignId: z.string().min(1).max(100), role: z.enum(["player", "campaign_gm"]), reason: z.string().trim().min(3).max(500) }).strict(),
  z.object({ action: z.literal("set_status"), accountId: z.string().min(1).max(100), campaignId: z.string().min(1).max(100), status: z.enum(["active", "blocked"]), version: z.number().int().min(1), reason: z.string().trim().min(3).max(500) }).strict(),
]);
export type GmRequestStatus = "pending" | "approved" | "rejected" | "withdrawn";
export const gmRequestStatusLabels: Record<GmRequestStatus, string> = {
  pending: "Wartet auf Entscheidung", approved: "Freigegeben", rejected: "Abgelehnt", withdrawn: "Zurückgezogen",
};
/** What the profile offers: ask, wait, or nothing because the right already exists. */
export function gmAccessState(entitled: boolean, latest: { status: GmRequestStatus } | null) {
  if (entitled) return "entitled" as const;
  if (latest?.status === "pending") return "pending" as const;
  return "can_request" as const;
}
