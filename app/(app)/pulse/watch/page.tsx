import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { WatchDashboard } from "@/components/WatchDashboard";
import PageHeader from "@/components/PageHeader";

export default async function WatchPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return (
    <>
      <PageHeader primary="Pulse" secondary="Watch" />
      <WatchDashboard />
    </>
  );
}
