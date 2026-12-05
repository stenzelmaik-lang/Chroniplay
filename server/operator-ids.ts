import { env } from "cloudflare:workers";

/** Account ids (auth_users.id) allowed into the Betreiber-Dashboard. Worker variable OPERATOR_ACCOUNT_IDS; unset = nobody. */
export function operatorAccountIds() {
  const raw = (env as unknown as { OPERATOR_ACCOUNT_IDS?: string }).OPERATOR_ACCOUNT_IDS || process.env.OPERATOR_ACCOUNT_IDS || "";
  return raw.split(",").map(id => id.trim()).filter(Boolean);
}
