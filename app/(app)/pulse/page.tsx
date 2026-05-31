"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { PulseDashboard } from "@/components/PulseDashboard";
import { WatchDashboard } from "@/components/WatchDashboard";
import RecordDashboard from "@/components/RecordDashboard";
import { Chip, IconButton } from "@/components/ui";

type Tab = "Overview" | "Watch" | "Record";

const PULSE_TAB_MAP: Record<string, Tab> = { overview: "Overview", watch: "Watch", record: "Record" };

function DashboardPageInner() {
  const { user, isLoaded } = useUser();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>(
    PULSE_TAB_MAP[searchParams.get("tab") ?? ""] ?? "Overview"
  );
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
      <div style={{ padding: "32px", display: "flex", alignItems: "center", justifyContent: "center", minHeight: "60vh" }}>
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>

      {/* Level 1 — page title */}
      <div style={{
        display: "flex",
        padding: "16px 24px 12px 24px",
        alignItems: "center",
        borderBottom: "1px solid var(--ui-border)",
      }}>
        <h1 style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-page-title)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
        }}>
          Pulse
        </h1>
      </div>

      {/* Welcome banner */}
      {showWelcome && (
        <div style={{
          margin: "12px 24px 0",
          position: "relative",
          borderRadius: "12px",
          padding: "12px 16px 12px 20px",
          backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 8%, transparent)",
          border: "1px solid color-mix(in srgb, var(--color-vira-primary-500) 30%, transparent)",
          borderLeft: "3px solid var(--color-vira-primary-500)",
        }}>
          <p style={{
            margin: 0,
            fontSize: "var(--text-secondary)",
            fontWeight: 500,
            paddingRight: "32px",
            color: "var(--ui-text-1)",
            fontFamily: "var(--font-jakarta)",
          }}>
            Your workspace is ready — here&apos;s what Vira found during setup.
          </p>
          <div style={{ position: "absolute", top: "8px", right: "12px" }}>
            <IconButton icon="close" onClick={dismissWelcome} />
          </div>
        </div>
      )}

      {/* Level 2 — pill tabs */}
      <div style={{ display: "flex", gap: "8px", padding: "16px 24px" }}>
        {(["Overview", "Watch", "Record"] as Tab[]).map((tab) => {
          const icons: Record<Tab, string> = { Overview: "analytics", Watch: "visibility", Record: "assignment" };
          return (
            <Chip key={tab} variant="nav" active={activeTab === tab} icon={icons[tab]} onClick={() => { setActiveTab(tab); router.push(`?tab=${tab.toLowerCase()}`); }}>
              {tab}
            </Chip>
          );
        })}
      </div>

      {/* Content */}
      <div style={{
        display: "flex",
        flexDirection: "column",
        gap: "16px",
        flex: "1 0 0",
        overflow: "auto",
        borderTop: "1px solid var(--ui-border)",
        ...(activeTab === "Overview" ? { padding: "24px" } : {}),
      }}>
        {activeTab === "Overview" && <PulseDashboard />}

        {activeTab === "Watch" && user && (
          <WatchDashboard userId={user.id} />
        )}

        {activeTab === "Record" && user && (
          <RecordDashboard userId={user.id} />
        )}
      </div>

    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardPageInner />
    </Suspense>
  );
}
