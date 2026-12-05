import type { Metadata } from "next";
import { VerifyForm } from "../mail-forms";
export const metadata: Metadata = { title: "E-Mail bestätigen · ChroniPlay", robots: { index: false, follow: false } };
export default function VerifyPage() { return <VerifyForm />; }
