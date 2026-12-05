// Checks for an ID token received directly from Google's token endpoint.
export type GoogleClaims = { iss?: string; aud?: string | string[]; azp?: string; sub: string; email?: string; email_verified?: boolean | string; exp?: number; iat?: number; nonce?: string; name?: string; given_name?: string };
export function googleClaimsValid(c: GoogleClaims, o: { clientId: string; issuers: string[]; nonce: string; nowSeconds: number }) {
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  return Boolean(
    c && typeof c.sub === "string" && /^[A-Za-z0-9_-]{1,255}$/.test(c.sub)
    && c.iss && o.issuers.includes(c.iss)
    && aud.includes(o.clientId) && (aud.length === 1 || c.azp === o.clientId)
    && typeof c.exp === "number" && c.exp > o.nowSeconds - 60
    && (typeof c.iat !== "number" || c.iat < o.nowSeconds + 300)
    && c.nonce === o.nonce
    && (c.email_verified === true || c.email_verified === "true")
    && typeof c.email === "string" && c.email.length <= 320 && /^[^@\s]+@[^@\s]+$/.test(c.email),
  );
}
export const googleLoginMessages: Record<string, string> = {
  unavailable: "Die Anmeldung mit Google ist noch nicht eingerichtet.",
  cancelled: "Die Anmeldung mit Google wurde abgebrochen.",
  invalid: "Die Anmeldung mit Google konnte nicht bestätigt werden. Bitte erneut versuchen.",
  busy: "Zu viele Versuche. Bitte später erneut versuchen.",
  blocked: "Dieses Konto ist gesperrt.",
  exists: "Mit dieser Adresse gibt es schon ein ChroniPlay-Konto. Melde dich mit deinem Passwort an und verbinde Google danach im Profil.",
  signup: "Für dieses Google-Konto gibt es noch kein ChroniPlay-Konto. Registriere dich zuerst über „Mitwirken“ und verbinde Google danach im Profil.",
  closed: "Neue Konten sind im Moment noch nicht möglich. Für dieses Google-Konto gibt es kein ChroniPlay-Konto.",
};
