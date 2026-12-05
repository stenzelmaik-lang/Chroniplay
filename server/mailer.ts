import { env } from "cloudflare:workers";

// Transactional mail via the Cloudflare Email Service binding `EMAIL`.
// Fail-closed: without binding and sender, no feature that depends on mail is offered.
// Local tests (AUTH_ACCESS_ENVIRONMENT=local-test, no binding) collect mails in memory.
type Mail = { to: string; subject: string; text: string; html: string };
type SendEmail = { send(message: { from: { email: string; name: string } | string; to: string; subject: string; text: string; html: string }): Promise<{ messageId: string }> };
type MailEnv = { EMAIL?: SendEmail; MAIL_FROM?: string; AUTH_ACCESS_ENVIRONMENT?: string; PUBLIC_ORIGIN?: string; REGISTRATION_OPEN?: string };
const vars = () => env as unknown as MailEnv;
const outbox: (Mail & { at: string })[] = [];

export function localMailSink() { const v = vars(); return !v.EMAIL && v.AUTH_ACCESS_ENVIRONMENT === "local-test"; }
export function mailReady() { const v = vars(); return Boolean(v.EMAIL && v.MAIL_FROM) || localMailSink(); }
export function publicOrigin(request: Request) {
  const configured = vars().PUBLIC_ORIGIN;
  if (configured && /^https:\/\/[a-z0-9.-]+$/i.test(configured)) return configured.replace(/\/$/, "");
  return new URL(request.url).origin;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function renderMail(o: { title: string; intro: string; action?: { label: string; url: string }; outro: string }) {
  const text = [o.title, "", o.intro, ...(o.action ? ["", `${o.action.label}: ${o.action.url}`] : []), "", o.outro, "", "– ChroniPlay"].join("\n");
  const button = o.action ? `<p style="margin:28px 0"><a href="${esc(o.action.url)}" style="background:#d8b26a;color:#1d160d;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:700">${esc(o.action.label)}</a></p><p style="font-size:13px;color:#8a94a3">Falls der Knopf nicht geht: ${esc(o.action.url)}</p>` : "";
  const html = `<!doctype html><html lang="de"><body style="margin:0;background:#0f141a;padding:24px;font-family:Georgia,serif;color:#e8e2d6"><div style="max-width:560px;margin:0 auto;background:#161d26;border:1px solid #3a3326;border-radius:10px;padding:32px"><p style="letter-spacing:.2em;font-size:12px;color:#d8b26a;margin:0 0 12px">CHRONIPLAY</p><h1 style="font-weight:400;font-size:26px;margin:0 0 16px">${esc(o.title)}</h1><p style="line-height:1.6">${esc(o.intro)}</p>${button}<p style="line-height:1.6;color:#b8b0a2">${esc(o.outro)}</p></div></body></html>`;
  return { text, html };
}

export async function sendMail(mail: Mail) {
  const v = vars();
  if (v.EMAIL && v.MAIL_FROM) {
    try { await v.EMAIL.send({ from: { email: v.MAIL_FROM, name: "ChroniPlay" }, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html }); return true; }
    catch (error) { console.error("mail.send_failed", (error as { code?: string }).code ?? "unknown"); return false; }
  }
  if (localMailSink()) { outbox.push({ ...mail, at: new Date().toISOString() }); if (outbox.length > 50) outbox.shift(); return true; }
  return false;
}
// Test-only reader; the route refuses everything outside a local loopback test.
export function localOutbox(to: string) { return localMailSink() ? outbox.filter(m => m.to === to) : []; }
