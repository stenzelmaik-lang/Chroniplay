import { accountFeatures } from "@/server/registration";
import { googleAvailable } from "@/server/google-auth";
import AuthForm from "./auth-form";
export const dynamic = "force-dynamic";
export default function SignInPage() {
  const f = accountFeatures();
  return <main className="auth-page"><section className="auth-card"><p className="eyebrow">{f.registration ? "CHRONIPLAY" : "CHRONIPLAY · GESCHLOSSENE ALPHA"}</p><h1>Willkommen zurück</h1><p>{f.registration ? "Melde dich mit deinem ChroniPlay-Konto an." : "Melde dich mit dem Konto an, das dir für die Alpha eingerichtet wurde."}</p><AuthForm registration={f.registration} google={googleAvailable()} /></section></main>;
}
