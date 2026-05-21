"use client";

import { useState, useEffect, useRef } from "react";
import { useUser } from "@clerk/nextjs";
import { PulseDashboard } from "@/components/PulseDashboard";
import { AuditHistory } from "@/components/AuditHistory";
import { Chip, IconButton, Button } from "@/components/ui";
import { useProject } from "@/lib/context/ProjectContext";
import { getDetailedAuditHistory } from "@/app/actions/audit";

type Tab = "Overview" | "History";

const CATEGORIES = ["Typography", "Colors", "Size", "Spacing", "Radius", "Motion", "Other"];

export default function DashboardPage() {
  const { user, isLoaded } = useUser();
  const { projectId } = useProject();
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const [showWelcome, setShowWelcome] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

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

  // Close export menu on click-outside
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function showExportToast(msg: string) {
    setExportToast(msg);
    setTimeout(() => setExportToast(null), 3000);
  }

  async function exportCSV() {
    if (!user) return;
    setShowExportMenu(false);
    const history = await getDetailedAuditHistory(user.id, projectId || undefined, 100);
    const headers = ["Date", "Target", "Type", "Overall Score", ...CATEGORIES, "Total Violations"];
    const rows = (history as any[]).map((audit) => {
      const cats = audit.violationsByCategory || {};
      return [
        new Date(audit.createdAt).toLocaleDateString(),
        `"${audit.targetIdentifier || ""}"`,
        audit.targetType || "",
        `${audit.complianceScore}%`,
        ...CATEGORIES.map((c) => cats[c] ?? 0),
        audit.totalViolations,
      ];
    });
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vira-pulse-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportPDF() {
    setShowExportMenu(false);
    window.print();
  }

  function copyLink() {
    setShowExportMenu(false);
    const url = new URL(window.location.href);
    url.searchParams.set("period", "30d");
    url.searchParams.set("display", "overall");
    if (projectId) url.searchParams.set("project", projectId);
    navigator.clipboard.writeText(url.toString()).then(() => showExportToast("Link copied"));
  }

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
        justifyContent: "space-between",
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

        {/* Export button */}
        <div ref={exportMenuRef} style={{ position: "relative" }}>
          <Button
            variant="ghost"
            icon="download"
            iconPosition="left"
            onClick={() => setShowExportMenu((v) => !v)}
          >
            Export
          </Button>
          {showExportMenu && (
            <div style={{
              position: "absolute",
              top: "calc(100% + 4px)",
              right: 0,
              background: "var(--ui-bg-1)",
              border: "1px solid var(--color-border)",
              borderRadius: "10px",
              padding: "4px",
              minWidth: "180px",
              zIndex: 30,
              boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
            }}>
              {[
                { label: "Export as PDF", action: exportPDF },
                { label: "Export as CSV", action: exportCSV },
                { label: "Copy shareable link", action: copyLink },
              ].map(({ label, action }) => (
                <button
                  key={label}
                  type="button"
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: "var(--0-5) var(--0-75)",
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-secondary)",
                    color: "var(--ui-text-1)",
                    borderRadius: "var(--radius-xs)",
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                  }}
                  onClick={action}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Export toast */}
      {exportToast && (
        <div style={{
          position: "fixed",
          bottom: "24px",
          left: "50%",
          transform: "translateX(-50%)",
          background: "var(--ui-text-1)",
          color: "var(--ui-fill-1)",
          borderRadius: "40px",
          padding: "10px 20px",
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          fontWeight: 500,
          zIndex: 100,
          pointerEvents: "none",
          whiteSpace: "nowrap",
        }}>
          {exportToast}
        </div>
      )}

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
        {(["Overview", "History"] as Tab[]).map((tab) => (
          <Chip key={tab} variant="nav" active={activeTab === tab} onClick={() => setActiveTab(tab)}>
            {tab}
          </Chip>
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
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--card-radius-list)",
            padding: "16px",
          }}>
            <AuditHistory userId={user!.id} />
          </div>
        )}
      </div>

    </div>
  );
}
