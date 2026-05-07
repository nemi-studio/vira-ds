import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { WatchDashboard } from "@/components/WatchDashboard";

export default async function HistoryPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="border-b pb-4" style={{ borderColor: "var(--color-border)" }}>
          <h1 className="text-h1" style={{ color: "var(--ui-text-1)" }}>Watch</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-serif)", fontStyle: "italic" }}>
            Continuous compliance monitoring for your live product.
          </p>
        </div>
        <WatchDashboard userId={userId} />
      </div>
    </div>
  );
}
