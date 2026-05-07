"use client";

import { useState, useEffect } from "react";
import { getDetailedAuditHistory } from "@/app/actions/audit";
import { useProject } from "@/lib/context/ProjectContext";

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
          <h2 className="text-lg font-semibold text-black dark:text-white mb-1">
            Watch History
          </h2>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
            Complete Watch records and Pulse tracking
          </p>
        </div>
        {audits.length > 0 && (
          <button
            onClick={exportToCSV}
            className="px-4 py-2 rounded-lg text-sm font-semibold
              border border-vira-neutral-200 dark:border-white/10
              text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
          >
            Export CSV
          </button>
        )}
      </div>

      {audits.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" style={{ opacity: 0.3 }}>
            <circle cx="20" cy="20" r="18" stroke="currentColor" strokeWidth="2" />
            <path d="M20 12v9l5 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <p className="text-sm font-medium" style={{ color: "var(--ui-text-1)" }}>No watch history yet</p>
          <p className="text-xs" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-serif)", fontStyle: "italic" }}>
            Configure a URL above and enable scheduling — or trigger a manual scan.
          </p>
        </div>
      ) : (
        <>
          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10">
              <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mb-1">Total Watches</p>
              <p className="text-2xl font-bold text-black dark:text-white">{stats.total}</p>
            </div>
            <div className="p-4 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10">
              <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mb-1">Avg Score</p>
              <p className="text-2xl font-bold" style={{ color: stats.avgScore >= 80 ? "var(--color-vira-primary-500)" : stats.avgScore >= 60 ? "var(--color-vira-accent-500)" : "#ef4444" }}>{stats.avgScore}%</p>
            </div>
            <div className="p-4 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10">
              <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mb-1">Total Violations</p>
              <p className="text-2xl font-bold text-black dark:text-white">{stats.totalViolations}</p>
            </div>
          </div>

          {/* Filters */}
          <div className="flex gap-2">
            {["All", "Code", "URL", "File"].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  filter === f
                    ? "bg-vira-primary-500 text-white"
                    : "bg-vira-neutral-100 dark:bg-zinc-800 text-black dark:text-white hover:bg-vira-neutral-200 dark:hover:bg-zinc-700"
                }`}
              >
                {f}
              </button>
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
                <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: audit.complianceScore >= 80 ? "var(--color-vira-primary-500)" : audit.complianceScore >= 60 ? "var(--color-vira-accent-500)" : "#ef4444" }} />
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-sm font-semibold text-black dark:text-white truncate">
                      {audit.targetIdentifier}
                    </p>
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-vira-neutral-200 dark:bg-zinc-700 text-vira-neutral-600 dark:text-zinc-400">
                      {audit.targetType}
                    </span>
                  </div>
                  <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                    {audit.totalViolations} violations • {new Date(audit.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="text-lg font-bold shrink-0" style={{ color: audit.complianceScore >= 80 ? "var(--color-vira-primary-500)" : audit.complianceScore >= 60 ? "var(--color-vira-accent-500)" : "#ef4444" }}>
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
                <h3 className="text-xl font-semibold text-black dark:text-white mb-1">
                  {selectedAudit.targetIdentifier}
                </h3>
                <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                  {new Date(selectedAudit.createdAt).toLocaleString()}
                </p>
              </div>
              <div
                className="text-3xl font-bold"
                style={{ color: selectedAudit.complianceScore >= 80 ? "var(--color-vira-primary-500)" : selectedAudit.complianceScore >= 60 ? "var(--color-vira-accent-500)" : "#ef4444" }}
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
                    <h4 className="text-sm font-semibold text-black dark:text-white mb-3">
                      {category} ({count})
                    </h4>
                    <div className="space-y-2">
                      {categoryViolations.map((violation, idx) => (
                        <div key={idx} className="text-sm">
                          <div className="flex items-start gap-2 mb-1">
                            <span
                              className="px-2 py-0.5 rounded text-xs font-semibold shrink-0"
                              style={
                                violation.severity === "high"
                                  ? { background: "color-mix(in srgb, #ef4444 12%, transparent)", color: "#ef4444" }
                                  : violation.severity === "medium"
                                  ? { background: "color-mix(in srgb, var(--color-vira-accent-500) 12%, transparent)", color: "var(--color-vira-accent-500)" }
                                  : { background: "color-mix(in srgb, var(--color-vira-primary-500) 12%, transparent)", color: "var(--color-vira-primary-500)" }
                              }
                            >
                              {violation.severity}
                            </span>
                            <p className="text-black dark:text-white">{violation.message}</p>
                          </div>
                          {violation.suggestion && (
                            <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 ml-14">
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
    </div>
  );
}