import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { AuditHistory } from "@/components/AuditHistory";

export default async function HistoryPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-4">
          <h1 className="text-h1 text-black dark:text-white mb-1">Watch History</h1>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
            All Watch records and Pulse tracking
          </p>
        </div>
        <div className="rounded-2xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
          <AuditHistory userId={userId} />
        </div>
      </div>
    </div>
  );
}
