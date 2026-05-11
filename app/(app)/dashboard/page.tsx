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
      <div style={{ padding: "32px", display: "flex", alignItems: "center", justifyContent: "center", minHeight: "60vh" }}>
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>

      {/* Header */}
      <h1 style={{
        fontFamily: "var(--font-sans)",
        fontSize: "28px",
        fontWeight: 500,
        color: "var(--ui-text-1)",
        padding: "24px 24px 0 24px",
        margin: 0,
      }}>
        Pulse
      </h1>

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
            fontSize: "14px",
            fontWeight: 500,
            paddingRight: "32px",
            color: "var(--ui-text-1)",
            fontFamily: "var(--font-sans)",
          }}>
            Your workspace is ready — here&apos;s what Vira found during setup.
          </p>
          <button
            onClick={dismissWelcome}
            style={{
              position: "absolute",
              top: "12px",
              right: "16px",
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: "18px",
              lineHeight: 1,
              color: "var(--ui-text-2)",
              opacity: 0.6,
            }}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      {/* Tabs */}
      <div style={{
        display: "flex",
        padding: "0 24px",
        marginTop: "8px",
        borderBottom: "0.8px solid var(--ui-border)",
      }}>
        {(["Overview", "History"] as Tab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "14px",
              fontWeight: activeTab === tab ? 500 : 400,
              color: activeTab === tab ? "var(--ui-text-1)" : "var(--ui-text-2)",
              padding: "8px 0",
              marginRight: "24px",
              marginBottom: "-0.8px",
              background: "none",
              border: "none",
              borderBottom: activeTab === tab ? "2px solid var(--ui-text-1)" : "2px solid transparent",
              cursor: "pointer",
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "16px",
        flex: "1 0 0",
        overflow: "auto",
      }}>
        {activeTab === "Overview" && <PulseDashboard />}

        {activeTab === "History" && (
          <div style={{
            background: "var(--ui-fill-2)",
            border: "0.8px solid var(--ui-border)",
            borderRadius: "16px",
            padding: "16px",
          }}>
            <AuditHistory userId={user!.id} />
          </div>
        )}
      </div>

    </div>
  );
}
