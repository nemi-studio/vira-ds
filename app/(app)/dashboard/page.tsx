"use client";

import { useState, useEffect } from "react";
import { useUser } from "@clerk/nextjs";
import { PulseDashboard } from "@/components/PulseDashboard";
import { AuditHistory } from "@/components/AuditHistory";

type Tab = "Overview" | "History";

export default function DashboardPage() {
  const { user, isLoaded } = useUser();
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const [showWelcome, setShowWelcome] = useState(false);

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

  if (!isLoaded) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto space-y-6">

        {/* Header */}
        <div className="border-b pb-4" style={{ borderColor: "var(--color-border)" }}>
          <h1 className="text-h1" style={{ color: "var(--ui-text-1)" }}>Pulse</h1>
        </div>

        {/* Welcome banner */}
        {showWelcome && (
          <div
            className="relative rounded-xl p-4 pl-5"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--color-vira-primary-500) 8%, transparent)",
              border: "1px solid color-mix(in srgb, var(--color-vira-primary-500) 30%, transparent)",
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
                  ? {
                      background: "var(--ui-text-1)",
                      color: "var(--ui-bg-1)",
                      borderRadius: "var(--radius-xs)",
                    }
                  : {
                      color: "var(--ui-text-muted)",
                      borderRadius: "var(--radius-xs)",
                    }
              }
            >
              {tab}
            </button>
          ))}
        </div>

        {activeTab === "Overview" && <PulseDashboard />}

        {activeTab === "History" && (
          <div
            className="rounded-2xl border p-6"
            style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
          >
            <AuditHistory userId={user!.id} />
          </div>
        )}

      </div>
    </div>
  );
}
