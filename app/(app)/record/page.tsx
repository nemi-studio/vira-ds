import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import PulseFixesDashboard from "@/components/PulseFixesDashboard";

// needs-follow-up: decide fate of this top-level /record route
// (likely redirect to /pulse/fixes or delete in a separate chunk)
export default async function RecordPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return <PulseFixesDashboard userId={userId} />;
}
