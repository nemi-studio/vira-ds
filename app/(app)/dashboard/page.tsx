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
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    if (isLoaded && user?.id) {
      getDashboardStats(user.id).then(setStats);
    }
  }, [isLoaded, user?.id]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (
      params.get("welcome") === "1" &&
      localStorage.getItem("vira-welcome-dismissed") !== "1"
    ) {
      setShowWelcome(true);
    }
  }, []);

  function dismissWelcome() {
    localStorage.setItem("vira-welcome-dismissed", "1");
    setShowWelcome(false);
  }

  if (!isLoaded || !stats) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  const hasAuditData = stats.totalAudits > 0;

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-8">

        {/* Header */}
        <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-4">
          <h1 className="text-h1" style={{ color: "var(--ui-text-1)" }}>Pulse</h1>
        </div>

        {/* Welcome banner */}
        {showWelcome && (
          <div
            className="relative rounded-xl p-4 pl-5"
            style={{
              backgroundColor: "rgba(16, 185, 129, 0.08)",
              border: "1px solid rgba(16, 185, 129, 0.3)",
              borderLeft: "3px solid var(--color-vira-primary-500)",
            }}
          >
            <p
              className="text-sm font-medium pr-8"
              style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
            >
              Your workspace is ready — here&apos;s what Vira found during setup.
            </p>
            <button
              onClick={dismissWelcome}
              className="absolute top-3.5 right-4 text-xl leading-none transition-opacity hover:opacity-60"
              style={{ color: "var(--ui-text-muted)" }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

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

              <div className="p-6 rounded-2xl border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                <h3
                  className="mb-2 font-normal"
                  style={{ fontSize: "var(--text-body-4)", color: "var(--ui-text-muted)" }}
                >
                  Total rules
                </h3>
                <p
                  className="text-5xl font-bold tracking-tight mb-1"
                  style={{ color: stats.totalRules === 0 ? "var(--ui-text-muted)" : "var(--ui-text-1)" }}
                >
                  {stats.totalRules === 0 ? "—" : stats.totalRules}
                </p>
                <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>
                  Design system specifications
                </p>
              </div>

              <div className="p-6 rounded-2xl border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                <h3
                  className="mb-2 font-normal"
                  style={{ fontSize: "var(--text-body-4)", color: "var(--ui-text-muted)" }}
                >
                  Watches run
                </h3>
                <p
                  className="text-5xl font-bold tracking-tight mb-1"
                  style={{ color: stats.totalAudits === 0 ? "var(--ui-text-muted)" : "var(--ui-text-1)" }}
                >
                  {stats.totalAudits === 0 ? "—" : stats.totalAudits}
                </p>
                <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>
                  Watch checks performed
                </p>
              </div>

              <div className="p-6 rounded-2xl border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                <h3
                  className="mb-2 font-normal"
                  style={{ fontSize: "var(--text-body-4)", color: "var(--ui-text-muted)" }}
                >
                  Avg pulse
                </h3>
                <p
                  className="text-5xl font-bold tracking-tight mb-1"
                  style={{
                    color: !hasAuditData
                      ? "var(--ui-text-muted)"
                      : stats.avgScore >= 80
                      ? "var(--color-vira-primary-500)"
                      : stats.avgScore >= 60
                      ? "var(--color-vira-accent-500)"
                      : "#ef4444",
                  }}
                >
                  {!hasAuditData ? "—" : `${stats.avgScore}%`}
                </p>
                <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>
                  {!hasAuditData
                    ? "No audits yet"
                    : stats.avgScore >= 80
                    ? "Excellent"
                    : stats.avgScore >= 60
                    ? "Good"
                    : "Needs work"}
                </p>
              </div>

            </div>

            {/* Full-width System Pulse chart */}
            <div className="rounded-2xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
              <SystemPulse />
            </div>
          </>
        )}

        {activeTab === "History" && (
          <div className="rounded-2xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
            <AuditHistory userId={user!.id} />
          </div>
        )}

      </div>
    </div>
  );
}
