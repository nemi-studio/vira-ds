"use client";

import { useState, useEffect, useRef } from "react";
import { getDetailedAuditHistory } from "@/app/actions/audit";
import { useProject } from "@/lib/context/ProjectContext";
import { Button, Chip, IconButton } from "@/components/ui";

interface AuditRecord {
  _id: string;
  targetType: string;
  targetIdentifier: string;
  complianceScore: number;
  totalViolations: number;
  violationsByCategory: Map<string, number>;
  violations: Array<{
    rule: string;
    category: string;
    severity: string;
    message: string;
    suggestion?: string;
  }>;
  createdAt: string;
}

export function AuditHistory({ userId, refreshTrigger }: { userId: string; refreshTrigger?: number }) {
  const { projectId } = useProject();
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("All");
  const [selectedAudit, setSelectedAudit] = useState<AuditRecord | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [plan, setPlan] = useState<"free" | "pro" | "enterprise">("free");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/subscription", { credentials: "include" })
      .then((r) => r.json())
      .then((data) => { if (data?.plan) setPlan(data.plan); })
      .catch(() => {});
  }, []);

  async function handleUpgrade() {
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro" }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch (err) {
      console.error("Upgrade error:", err);
    }
  }

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShowMenu(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [projectId, refreshTrigger]);

  async function fetchHistory() {
    try {
      const data = await getDetailedAuditHistory(userId, projectId || undefined, 20);
      setAudits(data);
    } catch (err) {
      console.error("Failed to fetch audit history:", err);
    } finally {
      setLoading(false);
    }
  }

  const filteredAudits = filter === "All" 
    ? audits 
    : audits.filter(a => a.targetType === filter.toLowerCase());

  const stats = {
    total: audits.length,
    avgScore: audits.length > 0 
      ? Math.round(audits.reduce((sum, a) => sum + a.complianceScore, 0) / audits.length)
      : 0,
    totalViolations: audits.reduce((sum, a) => sum + a.totalViolations, 0),
  };

  function exportToCSV() {
    const headers = ["Date", "Target", "Type", "Score", "Violations"];
    const rows = filteredAudits.map(audit => [
      new Date(audit.createdAt).toLocaleDateString(),
      audit.targetIdentifier,
      audit.targetType,
      `${audit.complianceScore}%`,
      audit.totalViolations,
    ]);

    const csv = [
      headers.join(","),
      ...rows.map(row => row.join(","))
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `watch-history-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
  }

  async function clearHistory() {
    if (!projectId) return;
    setClearing(true);
    try {
      await fetch(`/api/audit/history?projectId=${projectId}`, { method: "DELETE", credentials: "include" });
      setAudits([]);
      setShowClearConfirm(false);
      showToast("Audit history cleared. Run a fresh scan to establish a new baseline.");
    } finally {
      setClearing(false);
    }
  }

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 5000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="mb-1" style={{ fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)" }}>
            Watch History
          </h2>
          <p style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
            Complete Watch records and Pulse tracking
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {audits.length > 0 && (
            plan === "free" ? (
              <Button variant="ghost" onClick={handleUpgrade}>Export CSV — Pro only</Button>
            ) : (
              <Button variant="ghost" onClick={exportToCSV}>Export CSV</Button>
            )
          )}
          <div ref={menuRef} style={{ position: "relative" }}>
            <IconButton icon="more_horiz" title="More options" onClick={() => setShowMenu((v) => !v)} />
            {showMenu && (
              <div style={{
                position: "absolute",
                top: "calc(100% + 4px)",
                right: 0,
                background: "var(--ui-bg-1)",
                border: "1px solid var(--color-border)",
                borderRadius: "10px",
                padding: "4px",
                minWidth: "160px",
                zIndex: 20,
                boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
              }}>
                <button
                  onClick={() => { setShowMenu(false); setShowClearConfirm(true); }}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: "var(--0-5) var(--0-75)",
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--body-3)",
                    color: "var(--color-destructive)",
                    borderRadius: "var(--radius-xs)",
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                >
                  Clear history
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {audits.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" style={{ opacity: 0.3 }}>
            <circle cx="20" cy="20" r="18" stroke="currentColor" strokeWidth="2" />
            <path d="M20 12v9l5 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <p style={{ fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>No watch history yet</p>
          <p style={{ fontSize: "var(--text-body-2)", color: "var(--ui-text-2)", fontFamily: "var(--font-jakarta)" }}>
            Head to Watch to configure a URL and enable scheduling — or trigger a manual scan.
          </p>
        </div>
      ) : (
        <>
          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10">
              <p className="mb-1" style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Total Watches</p>
              <p style={{ fontSize: "var(--text-page-title)", fontWeight: 500, color: "var(--ui-text-1)" }}>{stats.total}</p>
            </div>
            <div className="p-4 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10">
              <p className="mb-1" style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Avg Score</p>
              <p style={{ fontSize: "var(--text-page-title)", fontWeight: 500, color: stats.avgScore >= 80 ? "var(--primary-500)" : stats.avgScore >= 60 ? "var(--color-vira-accent-500)" : "var(--color-destructive)" }}>{stats.avgScore}%</p>
            </div>
            <div className="p-4 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10">
              <p className="mb-1" style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Total Violations</p>
              <p style={{ fontSize: "var(--text-page-title)", fontWeight: 500, color: "var(--ui-text-1)" }}>{stats.totalViolations}</p>
            </div>
          </div>

          {/* Filters */}
          <div className="flex gap-2">
            {["All", "Code", "URL", "File"].map((f) => (
              <Chip key={f} variant="filter" active={filter === f} onClick={() => setFilter(f)}>{f}</Chip>
            ))}
          </div>

          {/* Timeline */}
          <div className="space-y-3">
            {filteredAudits.map((audit) => (
              <div
                key={audit._id}
                onClick={() => setSelectedAudit(audit)}
                className="flex items-center gap-4 p-4 rounded-lg border border-vira-neutral-200 dark:border-white/10
                  hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: audit.complianceScore >= 80 ? "var(--primary-500)" : audit.complianceScore >= 60 ? "var(--color-vira-accent-500)" : "var(--color-destructive)" }} />
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="truncate" style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>
                      {audit.targetIdentifier}
                    </p>
                    <span className="px-2 py-0.5 rounded bg-vira-neutral-200 dark:bg-zinc-700" style={{ fontSize: "var(--text-small)", fontWeight: 500, color: "var(--ui-text-2)" }}>
                      {audit.targetType}
                    </span>
                  </div>
                  <p style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
                    {audit.totalViolations} violations • {new Date(audit.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="shrink-0" style={{ fontSize: "var(--text-section)", fontWeight: 500, color: audit.complianceScore >= 80 ? "var(--primary-500)" : audit.complianceScore >= 60 ? "var(--color-vira-accent-500)" : "var(--color-destructive)" }}>
                  {audit.complianceScore}%
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Detail Modal */}
      {selectedAudit && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-50" style={{ backgroundColor: "var(--color-overlay)" }} onClick={() => setSelectedAudit(null)}>
          <div className="rounded-2xl max-w-3xl w-full max-h-[80vh] overflow-auto p-6 border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-6">
              <div>
                <h3 className="mb-1" style={{ fontSize: "var(--text-section)", fontWeight: 500, color: "var(--ui-text-1)" }}>
                  {selectedAudit.targetIdentifier}
                </h3>
                <p style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
                  {new Date(selectedAudit.createdAt).toLocaleString()}
                </p>
              </div>
              <div
                style={{ fontSize: "var(--text-metric)", fontWeight: 500, color: selectedAudit.complianceScore >= 80 ? "var(--primary-500)" : selectedAudit.complianceScore >= 60 ? "var(--color-vira-accent-500)" : "var(--color-destructive)" }}
              >
                {selectedAudit.complianceScore}%
              </div>
            </div>

            {/* Violations by Category */}
            <div className="space-y-4">
              {Object.entries(selectedAudit.violationsByCategory || {}).map(([category, count]) => {
                const categoryViolations = selectedAudit.violations.filter(v => v.category === category);
                
                return (
                  <div key={category} className="border border-vira-neutral-200 dark:border-white/10 rounded-lg p-4">
                    <h4 className="mb-3" style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>
                      {category} ({count})
                    </h4>
                    <div className="space-y-2">
                      {categoryViolations.map((violation, idx) => (
                        <div key={idx}>
                          <div className="flex items-start gap-2 mb-1">
                            <span
                              className="px-2 py-0.5 rounded shrink-0"
                              style={
                                violation.severity === "high"
                                  ? { fontSize: "var(--text-small)", fontWeight: 500, background: "color-mix(in srgb, var(--color-destructive) 12%, transparent)", color: "var(--color-destructive)" }
                                  : violation.severity === "medium"
                                  ? { fontSize: "var(--text-small)", fontWeight: 500, background: "color-mix(in srgb, var(--color-vira-accent-500) 12%, transparent)", color: "var(--color-vira-accent-500)" }
                                  : { fontSize: "var(--text-small)", fontWeight: 500, background: "color-mix(in srgb, var(--primary-500) 12%, transparent)", color: "var(--primary-500)" }
                              }
                            >
                              {violation.severity}
                            </span>
                            <p style={{ color: "var(--ui-text-1)" }}>{violation.message}</p>
                          </div>
                          {violation.suggestion && (
                            <p className="ml-14" style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
                              💡 {violation.suggestion}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Clear history confirmation modal */}
      {showClearConfirm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "16px" }} onClick={() => setShowClearConfirm(false)}>
          <div style={{ background: "var(--ui-bg-1)", border: "1px solid var(--color-border)", borderRadius: "16px", padding: "24px", maxWidth: "400px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
              Clear audit history?
            </h3>
            <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 20px 0", lineHeight: "var(--line-height-ui)" }}>
              This will permanently remove all audit records for this project. Your current brand health score will reset.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <Button variant="ghost" onClick={() => setShowClearConfirm(false)}>Cancel</Button>
              <Button variant="destructive" loading={clearing} onClick={clearHistory}>
                {clearing ? "Clearing…" : "Clear history"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMsg && (
        <div style={{ position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)", background: "var(--ui-text-1)", color: "var(--ui-fill-1)", borderRadius: "40px", padding: "10px 20px", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, zIndex: 100, pointerEvents: "none", whiteSpace: "nowrap", maxWidth: "480px" }}>
          {toastMsg}
        </div>
      )}
    </div>
  );
}