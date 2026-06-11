import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import ScansListView from "@/components/ScansListView";

export default async function ScansPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return <ScansListView userId={userId} />;
}
