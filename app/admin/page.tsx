import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { currentUserFromContext } from "@/server/platform-auth";
import { platformUserOverview } from "@/server/platform-users";
import { adminCampaigns, gmAccessData } from "@/server/gm-access";
import { operatorStateFromContext } from "@/server/operator";
import { cloudMetrics, platformMetrics } from "@/server/operator-metrics";
import { contributorApplications } from "@/server/registration";
import { AdminDashboard } from "./admin-dashboard";
import { UnlockScreen } from "./unlock-screen";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Betreiber-Dashboard · ChroniPlay", robots: { index: false, follow: false } };

/** Betreiber-Dashboard: only the listed operator account, after re-entering the password (server/operator.ts). */
export default async function AdminPage() {
  const access = await operatorStateFromContext();
  if (access.state === "denied") {
    if (!(await currentUserFromContext())) redirect("/anmelden");
    notFound();
  }
  if (access.state === "locked") return <UnlockScreen name={access.user.displayName ?? "Betreiber"} />;
  const memberId = access.user.memberId;
  const [gm, accounts, campaigns, platform, cloud, applications] = await Promise.all([
    gmAccessData(memberId), platformUserOverview(memberId), adminCampaigns(memberId), platformMetrics(), cloudMetrics(), contributorApplications(),
  ]);
  return <AdminDashboard operatorName={access.user.displayName ?? "Betreiber"} selfId={access.user.id} elevatedUntil={access.elevatedUntil}
    gm={gm} accounts={accounts} campaigns={campaigns} platform={platform} cloud={cloud} applications={applications} />;
}
