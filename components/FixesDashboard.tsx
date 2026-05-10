"use client";

import { useState, useEffect, useCallback } from "react";
import { useProject } from "@/lib/context/ProjectContext";

type FixStatus = "pending" | "applied" | "dismissed";

interface Fix {
  violation: string;
  diff: string;
  linesChanged: number;
}

interface SuggestedFix {
  _id: string;
  source: "code" | "url" | "file";
  targetUrl?: string;
  fixes: Fix[];
  fixedCode: string;
  summary: { total: number; applied: number; skipped: number };
  status: FixStatus;
  prUrl?: string;
  prBranch?: string;
  createdAt: string;
}

const FILTER_TABS: Array<FixStatus | "all"> = ["all", "pending", "applied", "dismissed"];

const STATUS_LABEL: Record<FixStatus, string> = {
  pending:   "Pending",
  applied:   "Applied",
  dismissed: "Dismissed",
};

const STATUS_COLOR: Record<FixStatus, string> = {
  pending:   "var(--vira-primary-500, #7c5cfc)",
  applied:   "#22c55e",
  dismissed: "var(--ui-text-muted)",
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function SkeletonRow() {
  return (
    <div
      className="rounded-lg p-4 animate-pulse"
      style={{ background: "var(--ui-bg-2)", border: "1px solid var(--color-border)" }}
    >
      <div className="flex items-center gap-3">
        <div className="w-16 h-5 rounded" style={{ background: "var(--ui-bg-3)" }} />
        <div className="w-32 h-4 rounded" style={{ background: "var(--ui-bg-3)" }} />
        <div className="ml-auto w-20 h-4 rounded" style={{ background: "var(--ui-bg-3)" }} />
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div
      className="flex flex-col gap-1 px-5 py-4 rounded-xl"
      style={{ background: "var(--ui-bg-2)", border: "1px solid var(--color-border)" }}
    >
      <span className="text-2xl font-bold" style={{ color, fontFamily: "var(--font-jakarta)" }}>
        {value}
      </span>
      <span className="text-xs" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-jakarta)" }}>
        {label}
      </span>
    </div>
  );
}

function DiffBlock({ diff }: { diff: string }) {
  if (!diff) return null;
  return (
    <pre
      className="text-xs rounded-lg p-3 overflow-x-auto whitespace-pre-wrap font-mono"
      style={{ background: "var(--ui-bg-1)", color: "var(--ui-text-2)", border: "1px solid var(--color-border)" }}
    >
      {diff.split("\n").map((line, i) => {
        const color = line.startsWith("+") ? "#22c55e" : line.startsWith("-") ? "#ef4444" : "inherit";
        return (
          <span key={i} style={{ color, display: "block" }}>
            {line}
          </span>
        );
      })}
    </pre>
  );
}

function PRModal({
  fix,
  onClose,
  onSuccess,
}: {
  fix: SuggestedFix;
  onClose: () => void;
  onSuccess: (prUrl: string) => void;
}) {
  const [repoUrl, setRepoUrl] = useState("");
  const [filePath, setFilePath] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!repoUrl.trim() || !filePath.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/github/pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          fixes: fix.fixes.map((f) => ({ violation: f.violation, linesChanged: f.linesChanged })),
          fixedCode: fix.fixedCode,
          filePath: filePath.trim(),
          repoUrl: repoUrl.trim(),
          suggestedFixId: fix._id,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "PR creation failed");
      }
      const { prUrl } = await res.json();
      onSuccess(prUrl);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 flex flex-col gap-4"
        style={{ background: "var(--ui-bg-2)", border: "1px solid var(--color-border)" }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-jakarta)" }}>
            Open GitHub PR
          </h3>
          <button onClick={onClose} style={{ color: "var(--ui-text-muted)" }}>
            <span className="material-icons text-[18px]">close</span>
          </button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-jakarta)" }}>
            Repository URL
          </span>
          <input
            type="text"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="https://github.com/owner/repo"
            className="w-full rounded-lg px-3 py-2 text-sm outline-none"
            style={{
              background: "var(--ui-bg-1)",
              border: "1px solid var(--color-border)",
              color: "var(--ui-text-1)",
              fontFamily: "var(--font-jakarta)",
            }}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-jakarta)" }}>
            File path in repo
          </span>
          <input
            type="text"
            value={filePath}
            onChange={(e) => setFilePath(e.target.value)}
            placeholder="src/styles/tokens.css"
            className="w-full rounded-lg px-3 py-2 text-sm outline-none"
            style={{
              background: "var(--ui-bg-1)",
              border: "1px solid var(--color-border)",
              color: "var(--ui-text-1)",
              fontFamily: "var(--font-jakarta)",
            }}
          />
        </label>

        {error && (
          <p className="text-xs" style={{ color: "#ef4444" }}>{error}</p>
        )}

        <button
          onClick={submit}
          disabled={loading || !repoUrl.trim() || !filePath.trim()}
          className="rounded-lg px-4 py-2 text-sm font-medium transition-opacity disabled:opacity-50"
          style={{
            background: "var(--vira-primary-500, #7c5cfc)",
            color: "#fff",
            fontFamily: "var(--font-jakarta)",
          }}
        >
          {loading ? "Opening PR…" : "Open PR"}
        </button>
      </div>
    </div>
  );
}

function FixRow({
  fix,
  onStatusChange,
}: {
  fix: SuggestedFix;
  onStatusChange: (id: string, status: FixStatus) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showPRModal, setShowPRModal] = useState(false);
  const [prUrl, setPrUrl] = useState(fix.prUrl ?? null);

  async function updateStatus(status: FixStatus) {
    try {
      await fetch(`/api/fixes/${fix._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      onStatusChange(fix._id, status);
    } catch {
      // silently fail — UI already reflects intent
    }
  }

  function handlePRSuccess(url: string) {
    setPrUrl(url);
    setShowPRModal(false);
    onStatusChange(fix._id, "applied");
  }

  const sourceIcon = fix.source === "url" ? "link" : fix.source === "file" ? "insert_drive_file" : "code";

  return (
    <>
      {showPRModal && (
        <PRModal
          fix={fix}
          onClose={() => setShowPRModal(false)}
          onSuccess={handlePRSuccess}
        />
      )}

      <div
        className="rounded-xl transition-all"
        style={{ background: "var(--ui-bg-2)", border: "1px solid var(--color-border)" }}
      >
        {/* Row header */}
        <button
          className="w-full flex items-center gap-3 px-4 py-3 text-left"
          onClick={() => setExpanded((v) => !v)}
        >
          <span className="material-icons text-[16px]" style={{ color: "var(--ui-text-muted)" }}>
            {sourceIcon}
          </span>

          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-jakarta)" }}>
              {fix.fixes.length} fix{fix.fixes.length !== 1 ? "es" : ""}
              {fix.targetUrl && (
                <span className="ml-2 font-normal" style={{ color: "var(--ui-text-muted)" }}>
                  — {fix.targetUrl}
                </span>
              )}
            </p>
            <p className="text-xs mt-0.5" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-jakarta)" }}>
              {formatDate(fix.createdAt)} · {fix.summary.total} violation{fix.summary.total !== 1 ? "s" : ""} audited
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="text-[11px] px-2 py-0.5 rounded-full font-medium"
              style={{
                background: `color-mix(in srgb, ${STATUS_COLOR[fix.status]} 12%, transparent)`,
                color: STATUS_COLOR[fix.status],
                fontFamily: "var(--font-jakarta)",
              }}
            >
              {STATUS_LABEL[fix.status]}
            </span>
            <span className="material-icons text-[16px]" style={{ color: "var(--ui-text-muted)" }}>
              {expanded ? "keyboard_arrow_up" : "keyboard_arrow_down"}
            </span>
          </div>
        </button>

        {/* Expanded panel */}
        {expanded && (
          <div
            className="px-4 pb-4 flex flex-col gap-4"
            style={{ borderTop: "1px solid var(--color-border)" }}
          >
            <div className="pt-3 flex flex-col gap-3">
              {fix.fixes.map((f, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="material-icons text-[14px]" style={{ color: "#22c55e" }}>check_circle</span>
                    <span className="text-xs font-medium" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-jakarta)" }}>
                      {f.violation}
                    </span>
                    <span className="text-xs ml-auto" style={{ color: "var(--ui-text-muted)" }}>
                      {f.linesChanged} line{f.linesChanged !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <DiffBlock diff={f.diff} />
                </div>
              ))}
            </div>

            {prUrl ? (
              <a
                href={prUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-xs font-medium w-fit"
                style={{ color: "var(--vira-primary-500, #7c5cfc)", fontFamily: "var(--font-jakarta)" }}
              >
                <span className="material-icons text-[14px]">open_in_new</span>
                View PR
              </a>
            ) : null}

            {/* Actions */}
            {fix.status === "pending" && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setShowPRModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity"
                  style={{
                    background: "var(--vira-primary-500, #7c5cfc)",
                    color: "#fff",
                    fontFamily: "var(--font-jakarta)",
                  }}
                >
                  <span className="material-icons text-[14px]">call_split</span>
                  Open PR
                </button>
                <button
                  onClick={() => updateStatus("dismissed")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity"
                  style={{
                    background: "var(--ui-bg-3)",
                    color: "var(--ui-text-muted)",
                    fontFamily: "var(--font-jakarta)",
                  }}
                >
                  Dismiss
                </button>
              </div>
            )}

            {fix.status === "dismissed" && (
              <button
                onClick={() => updateStatus("pending")}
                className="text-xs w-fit"
                style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-jakarta)" }}
              >
                Restore
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

export default function FixesDashboard() {
  const { projectId } = useProject();
  const [fixes, setFixes] = useState<SuggestedFix[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<FixStatus | "all">("all");

  const fetchFixes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectId) params.set("projectId", projectId);
      const res = await fetch(`/api/fixes?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load fixes");
      const { fixes: data } = await res.json();
      setFixes(data);
    } catch {
      // no-op
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchFixes(); }, [fetchFixes]);

  function handleStatusChange(id: string, status: FixStatus) {
    setFixes((prev) => prev.map((f) => f._id === id ? { ...f, status } : f));
  }

  const counts = {
    pending:   fixes.filter((f) => f.status === "pending").length,
    applied:   fixes.filter((f) => f.status === "applied").length,
    dismissed: fixes.filter((f) => f.status === "dismissed").length,
  };

  const displayed = tab === "all" ? fixes : fixes.filter((f) => f.status === tab);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div
        className="px-8 py-5 shrink-0 border-b"
        style={{ borderColor: "var(--color-border)" }}
      >
        <h1
          className="text-base font-semibold"
          style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-jakarta)" }}
        >
          Suggested Fixes
        </h1>
        <p className="text-xs mt-0.5" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-jakarta)" }}>
          Auto-generated fixes from your audits, ready to apply as GitHub PRs.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-8 py-6 flex flex-col gap-6">
        {/* Stat cards */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="Pending" value={counts.pending} color="var(--vira-primary-500, #7c5cfc)" />
          <StatCard label="Applied" value={counts.applied} color="#22c55e" />
          <StatCard label="Dismissed" value={counts.dismissed} color="var(--ui-text-muted)" />
        </div>

        {/* Filter tabs */}
        <div className="flex gap-1">
          {FILTER_TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors"
              style={{
                background: tab === t ? "var(--ui-bg-3)" : "transparent",
                color: tab === t ? "var(--ui-text-1)" : "var(--ui-text-muted)",
                fontFamily: "var(--font-jakarta)",
              }}
            >
              {t === "all" ? "All" : STATUS_LABEL[t]}
              {t !== "all" && (
                <span className="ml-1.5 opacity-60">{counts[t]}</span>
              )}
            </button>
          ))}
        </div>

        {/* Fix rows */}
        {loading ? (
          <div className="flex flex-col gap-3">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </div>
        ) : displayed.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <span className="material-icons text-[40px]" style={{ color: "var(--ui-text-muted)" }}>
              auto_fix_high
            </span>
            <p className="text-sm text-center" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-jakarta)" }}>
              {tab === "all"
                ? "No fixes yet. Run an audit in Counsel to generate suggested fixes."
                : `No ${STATUS_LABEL[tab as FixStatus].toLowerCase()} fixes.`}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {displayed.map((fix) => (
              <FixRow key={fix._id} fix={fix} onStatusChange={handleStatusChange} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
