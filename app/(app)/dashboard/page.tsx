"use client";

import { useState, useEffect } from "react";
import { useUser } from "@clerk/nextjs";
import { SystemPulse } from "@/components/SystemPulse";
import { AuditHistory } from "@/components/AuditHistory";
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
          <h1 className="text-h1" style={{ color: "var(--ui-text-1)" }}>Pulse</h1>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 w-fit">
          {(["Overview", "History"] as Tab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className="px-4 py-1.5 text-sm font-medium transition-colors"
              style={
                activeTab === tab
                  ? { background: "var(--ui-text-1)", color: "#fff", borderRadius: "var(--radius-xs)" }
                  : { color: "var(--ui-text-muted)", borderRadius: "var(--radius-xs)" }
              }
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
                <h3
                  className="mb-2 font-normal"
                  style={{ fontSize: "var(--text-body-4)", color: "var(--ui-text-muted)" }}
                >
                  Total rules
                </h3>
                <p
                  className="text-5xl font-bold tracking-tight mb-1"
                  style={{ color: "var(--ui-text-1)" }}
                >
                  {stats.totalRules}
                </p>
                <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>
                  Design system specifications
                </p>
              </div>

              <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm">
                <h3
                  className="mb-2 font-normal"
                  style={{ fontSize: "var(--text-body-4)", color: "var(--ui-text-muted)" }}
                >
                  Watches run
                </h3>
                <p
                  className="text-5xl font-bold tracking-tight mb-1"
                  style={{ color: "var(--ui-text-1)" }}
                >
                  {stats.totalAudits}
                </p>
                <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>
                  Watch checks performed
                </p>
              </div>

              <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm">
                <h3
                  className="mb-2 font-normal"
                  style={{ fontSize: "var(--text-body-4)", color: "var(--ui-text-muted)" }}
                >
                  Avg pulse
                </h3>
                <p className={`text-5xl font-bold tracking-tight mb-1 ${
                  stats.avgScore >= 80 ? "text-green-500" :
                  stats.avgScore >= 60 ? "text-yellow-500" :
                  "text-red-500"
                }`}>
                  {stats.avgScore}%
                </p>
                <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>
                  {stats.avgScore >= 80 ? "Excellent" : stats.avgScore >= 60 ? "Good" : "Needs work"}
                </p>
              </div>
            </div>

            {/* Full-width System Pulse chart */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm p-6">
              <SystemPulse />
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
