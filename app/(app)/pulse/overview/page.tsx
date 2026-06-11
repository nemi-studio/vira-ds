import { auth } from "@clerk/nextjs/server";
import { getUserPlan } from "@/lib/getUserPlan";
import { PulseDashboard } from "@/components/PulseDashboard";
import PageHeader from "@/components/PageHeader";

export default async function OverviewPage() {
  const { userId } = await auth();
  const { tier } = userId ? await getUserPlan(userId) : { tier: "free" as const };
  return (
    <>
      <PageHeader primary="Pulse" secondary="Overview" />
      <div style={{ padding: "24px" }}>
        <PulseDashboard plan={tier} />
      </div>
    </>
  );
}
