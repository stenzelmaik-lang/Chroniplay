import type { Metadata } from "next";
import { accountFeatures } from "@/server/registration";
import { RegisterForm } from "./mail-forms";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Konto erstellen · ChroniPlay", robots: { index: false, follow: true } };
export default function RegisterPage() { return <RegisterForm open={accountFeatures().registration} />; }
