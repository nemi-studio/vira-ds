"use client";

import { useState, useEffect } from "react";
import { getDetailedAuditHistory } from "@/app/actions/audit";

interface AuditRecord {
  _id: string;
  targetType: string;
  targetIdentifier: string;
  complianceScore: number;
  totalViolations: number;
  violationsByCategory: Record<string, number>;
  createdAt: string;
}

export default function HistoryPage() {
  const [history, setHistory] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAudit, setSelectedAudit] = useState<AuditRecord | null>(null);
  const [filterType, setFilterType] = useState<string>("all");

  useEffect(() => {
    fetchHistory();
  }, []);

  async function fetchHistory() {
    try {
      const currentProjectId = localStorage.getItem("currentProjectId");
      const data = await getDetailedAuditHistory("", currentProjectId || undefined);
      setHistory(data);
    } catch (err) {
      console.error("Failed to fetch history:", err);
    } finally {
      setLoading(false);
    }
  }

  async function exportToCSV() {
    const csv = [
      ["Date", "Target", "Type", "Score", "Violations"].join(","),
      ...history.map(audit => [
        new Date(audit.createdAt).toLocaleDateString(),
        audit.targetIdentifier,
        audit.targetType,
        audit.complianceScore,
        audit.totalViolations,
      ].join(","))
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vira-audit-history-${Date.now()}.csv`;
    a.click();
  }

  const filteredHistory = filterType === "all"
    ? history
    : history.filter(h => h.targetType === filterType);

  const averageScore = filteredHistory.length > 0
    ? Math.round(filteredHistory.reduce((sum, h) => sum + h.complianceScore, 0) / filteredHistory.length)
    : 0;

  const totalViolations = filteredHistory.reduce((sum, h) => sum + h.totalViolations, 0);

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-h1 text-black dark:text-white mb-2">Audit History</h1>
            <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
              Track compliance over time
            </p>
          </div>
          <button
            onClick={exportToCSV}
            disabled={history.length === 0}
            className="px-4 py-2 rounded-lg text-sm font-semibold
              bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
              disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Export CSV
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-6">
            <div className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-1">
              Total Audits
            </div>
            <div className="text-3xl font-bold text-black dark:text-white">
              {filteredHistory.length}
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-6">
            <div className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-1">
              Average Score
            </div>
            <div className="text-3xl font-bold text-black dark:text-white">
              {averageScore}%
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-6">
            <div className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-1">
              Total Violations
            </div>
            <div className="text-3xl font-bold text-black dark:text-white">
              {totalViolations}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-2">
          {["all", "code", "url", "file"].map((type) => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${filterType === type
                ? "bg-vira-primary-500 text-white"
                : "bg-white dark:bg-zinc-900 text-black dark:text-white border border-vira-neutral-200 dark:border-white/5 hover:bg-vira-neutral-50 dark:hover:bg-zinc-800"
                }`}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </button>
          ))}
        </div>

        {/* Timeline */}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-6">
          {loading ? (
            <div className="text-center py-12 text-vira-neutral-500 dark:text-zinc-500">
              Loading history...
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-vira-neutral-500 dark:text-zinc-500 mb-2">
                No audit history yet
              </p>
              <p className="text-sm text-vira-neutral-400 dark:text-zinc-600">
                Run your first audit in Vira Console
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredHistory.map((audit) => (
                <button
                  key={audit._id}
                  onClick={() => setSelectedAudit(audit)}
                  className="w-full text-left p-4 rounded-lg border border-vira-neutral-200 dark:border-white/5
                    hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold ${audit.complianceScore >= 80
                          ? "bg-green-100 dark:bg-green-500/10 text-green-700 dark:text-green-400"
                          : audit.complianceScore >= 60
                            ? "bg-yellow-100 dark:bg-yellow-500/10 text-yellow-700 dark:text-yellow-400"
                            : "bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-400"
                          }`}>
                          {audit.complianceScore}% compliant
                        </span>
                        <span className="px-2 py-0.5 rounded text-xs font-semibold
                          bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400">
                          {audit.targetType}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-black dark:text-white mb-1">
                        {audit.targetIdentifier.length > 60
                          ? audit.targetIdentifier.substring(0, 60) + "..."
                          : audit.targetIdentifier}
                      </p>
                      <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                        {audit.totalViolations} violations • {new Date(audit.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <svg className="w-5 h-5 text-vira-neutral-400 dark:text-zinc-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detail Modal */}
      {selectedAudit && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setSelectedAudit(null)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-2xl w-full max-h-[80vh] overflow-auto p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-4">
              <h2 className="text-h2 text-black dark:text-white">Audit Details</h2>
              <button onClick={() => setSelectedAudit(null)} className="text-vira-neutral-500 hover:text-black dark:hover:text-white">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-1">Target</div>
                <div className="text-sm font-mono bg-vira-neutral-50 dark:bg-zinc-800 p-2 rounded">
                  {selectedAudit.targetIdentifier}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-1">Compliance Score</div>
                  <div className="text-2xl font-bold text-black dark:text-white">
                    {selectedAudit.complianceScore}%
                  </div>
                </div>
                <div>
                  <div className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-1">Total Violations</div>
                  <div className="text-2xl font-bold text-black dark:text-white">
                    {selectedAudit.totalViolations}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-2">Violations by Category</div>
                <div className="space-y-2">
                  {Object.entries(selectedAudit.violationsByCategory).map(([category, count]) => (
                    <div key={category} className="flex items-center justify-between text-sm">
                      <span className="text-black dark:text-white">{category}</span>
                      <span className="font-semibold text-vira-neutral-600 dark:text-zinc-400">{count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-xs text-vira-neutral-400 dark:text-zinc-600">
                Audited on {new Date(selectedAudit.createdAt).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}