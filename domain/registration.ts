import { z } from "zod";

// Phase 2: self-service registration and password reset by e-mail.
// Tokens travel only in the URL fragment (#token), never in a query string.
export const emailToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const password = z.string().min(12).max(200);

export const registerInput = z.object({
  email: z.string().trim().email().max(320),
  displayName: z.string().trim().min(2).max(80),
  password, confirmation: password,
  acceptPrivacy: z.literal(true),
}).strict().refine(v => v.password === v.confirmation, { message: "Die Passwörter stimmen nicht überein." });

export const verifyInput = z.object({ token: emailToken }).strict();
export const forgotInput = z.object({ email: z.string().trim().email().max(320) }).strict();
export const forgotConfirmInput = z.object({ token: emailToken, password, confirmation: password }).strict()
  .refine(v => v.password === v.confirmation, { message: "Die Passwörter stimmen nicht überein." });

export const REGISTRATION_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TTL_MS = 30 * 60 * 1000;
// Home campaign marker for self-registered members. No campaign rights follow from it.
export const PLATFORM_HOME_CAMPAIGN = "plattform";

export type MailFeatures = { registration: boolean; selfReset: boolean; inviteMail: boolean };
export function mailFeatures(vars: { REGISTRATION_OPEN?: string }, mailReady: boolean): MailFeatures {
  return { registration: mailReady && vars.REGISTRATION_OPEN === "1", selfReset: mailReady, inviteMail: mailReady };
}
