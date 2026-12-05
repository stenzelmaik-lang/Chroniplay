import { localMailSink, localOutbox } from "@/server/mailer";
import { json } from "@/server/platform-auth";

// Local integration tests only: loopback host, local-test environment, no mail binding.
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!localMailSink() || !["127.0.0.1", "localhost"].includes(url.hostname)) return json({ error: "Nicht gefunden." }, 404);
  return json({ mails: localOutbox((url.searchParams.get("to") ?? "").trim().toLowerCase()) });
}
