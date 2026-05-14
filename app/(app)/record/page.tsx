import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import RecordDashboard from "@/components/RecordDashboard";

export default async function RecordPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return <RecordDashboard userId={userId} />;
}
