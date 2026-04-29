import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { SystemPulse } from "@/components/SystemPulse";
import { RecentActivity } from "@/components/RecentActivity";
import { QuickActions } from "@/components/QuickActions";
import { getDashboardStats } from "@/app/actions/dashboard";

export default async function DashboardPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const stats = await getDashboardStats(userId);

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-4">
          <h1 className="text-h1 text-black dark:text-white mb-1">
            Dashboard
          </h1>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
            Design system health and compliance metrics
          </p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm">
            <h3 className="text-label text-vira-neutral-400 dark:text-zinc-500 mb-2">
              Total Rules
            </h3>
            <p className="text-5xl font-bold tracking-tight mb-1 text-vira-primary-500">
              {stats.totalRules}
            </p>
            <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
              Design system specifications
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm">
            <h3 className="text-label text-vira-neutral-400 dark:text-zinc-500 mb-2">
              Visual Assets
            </h3>
            <p className="text-5xl font-bold tracking-tight mb-1 text-vira-accent-500">
              {stats.totalAssets}
            </p>
            <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
              Brand materials uploaded
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm">
            <h3 className="text-label text-vira-neutral-400 dark:text-zinc-500 mb-2">
              Audits Run
            </h3>
            <p className="text-5xl font-bold tracking-tight mb-1 text-blue-500">
              {stats.totalAudits}
            </p>
            <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
              Compliance checks performed
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm">
            <h3 className="text-label text-vira-neutral-400 dark:text-zinc-500 mb-2">
              Avg Compliance
            </h3>
            <p className={`text-5xl font-bold tracking-tight mb-1 ${
              stats.avgScore >= 80 ? "text-green-500" :
              stats.avgScore >= 60 ? "text-yellow-500" :
              "text-red-500"
            }`}>
              {stats.avgScore}%
            </p>
            <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
              {stats.avgScore >= 80 ? "Excellent" : stats.avgScore >= 60 ? "Good" : "Needs work"}
            </p>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chart - 2 columns */}
          <div className="lg:col-span-2">
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm p-6">
              <SystemPulse />
            </div>
          </div>

          {/* Quick Actions - 1 column */}
          <div className="lg:col-span-1">
            <QuickActions stats={stats} />
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm p-6">
          <RecentActivity userId={userId} />
        </div>
      </div>
    </div>
  );
}