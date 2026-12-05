import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { HttpError } from "@/server/database";
import { currentUserFromContext } from "@/server/platform-auth";
import { platformUserOverview } from "@/server/platform-users";
import { adminCampaigns, gmAccessData } from "@/server/gm-access";
import { AdminDashboard } from "./admin-dashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Betreiber-Dashboard · ChroniPlay", robots: { index: false, follow: false } };

/** Plattform-Öffnung Phase 1: the operator's own dashboard. Only active platform admins; everyone else gets 404. */
export default async function AdminPage() {
  const current = await currentUserFromContext();
  if (!current) redirect("/anmelden");
  let data: [Awaited<ReturnType<typeof gmAccessData>>, Awaited<ReturnType<typeof platformUserOverview>>, Awaited<ReturnType<typeof adminCampaigns>>];
  try {
    data = await Promise.all([gmAccessData(current.memberId), platformUserOverview(current.memberId), adminCampaigns(current.memberId)]);
  } catch (error) {
    if (error instanceof HttpError && error.status === 403) notFound();
    throw error;
  }
  return <AdminDashboard operatorName={current.displayName ?? "Betreiber"} selfId={current.id} gm={data[0]} accounts={data[1]} campaigns={data[2]} />;
}
