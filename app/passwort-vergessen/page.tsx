import type { Metadata } from "next";
import { accountFeatures } from "@/server/registration";
import { ForgotForm } from "../registrieren/mail-forms";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Passwort vergessen · ChroniPlay", robots: { index: false, follow: false } };
export default function ForgotPage() { return <ForgotForm available={accountFeatures().selfReset} />; }
