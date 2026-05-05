"use client";

import { useState, useEffect } from "react";
import { useUser } from "@clerk/nextjs";
import { SystemPulse } from "@/components/SystemPulse";
import { AuditHistory } from "@/components/AuditHistory";
import { QuickActions } from "@/components/QuickActions";
import { getDashboardStats } from "@/app/actions/dashboard";

type Stats = Awaited<ReturnType<typeof getDashboardStats>>;
type Tab = "Overview" | "History";

export default function DashboardPage() {
  const { user, isLoaded } = useUser();
  const [stats, setStats] = useState<Stats | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("Overview");

  useEffect(() => {
    if (isLoaded && user?.id) {
      getDashboardStats(user.id).then(setStats);
    }
  }, [isLoaded, user?.id]);

  if (!isLoaded || !stats) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-8">

        {/* Header */}
        <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-4">
          <h1 className="text-h1 text-black dark:text-white mb-1">Pulse</h1>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
            Design system health and Watch metrics
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-vira-neutral-100 dark:bg-zinc-900 p-1 rounded-xl w-fit">
          {(["Overview", "History"] as Tab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                activeTab === tab
                  ? "bg-white dark:bg-zinc-800 text-black dark:text-white shadow-sm"
                  : "text-vira-neutral-500 dark:text-zinc-500 hover:text-black dark:hover:text-white"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {activeTab === "Overview" && (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm">
                <h3 className="text-vira-label font-semibold uppercase tracking-wider text-vira-neutral-400 dark:text-zinc-500 mb-2">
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
                <h3 className="text-vira-label font-semibold uppercase tracking-wider text-vira-neutral-400 dark:text-zinc-500 mb-2">
                  Watches Run
                </h3>
                <p className="text-5xl font-bold tracking-tight mb-1 text-blue-500">
                  {stats.totalAudits}
                </p>
                <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                  Watch checks performed
                </p>
              </div>

              <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm">
                <h3 className="text-vira-label font-semibold uppercase tracking-wider text-vira-neutral-400 dark:text-zinc-500 mb-2">
                  Avg Pulse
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
              <div className="lg:col-span-2">
                <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm p-6">
                  <SystemPulse />
                </div>
              </div>
              <div className="lg:col-span-1">
                <QuickActions stats={stats} />
              </div>
            </div>
          </>
        )}

        {activeTab === "History" && (
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm p-6">
            <AuditHistory userId={user!.id} />
          </div>
        )}

      </div>
    </div>
  );
}
