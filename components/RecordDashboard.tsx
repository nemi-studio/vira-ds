"use client";

import { useState, useEffect, Fragment } from "react";
import Link from "next/link";
import { useProject } from "@/lib/context/ProjectContext";
import { Button, Chip } from "@/components/ui";
import { getDetailedAuditHistory } from "@/app/actions/audit";

// ── Types (scan history) ──────────────────────────────────────────────────────

interface AuditRecord {
  _id: string;
  targetType: string;
  targetIdentifier: string;
  complianceScore: number;
  totalViolations: number;
  createdAt: string;
}

// ── Types (counsel fixes) ─────────────────────────────────────────────────────

interface CounselFix {
  _id: string;
  tokenFound: string;
  suggestedReplacement: string;
  reason: string;
  category: string;
  status: "pending" | "applied" | "dismissed";
  createdAt: string;
}

// ── Types (inferences) ────────────────────────────────────────────────────────

interface SavedInference {
  _id: string;
  relationshipType: string;
  rationale: string;
  accessibilityNote?: string;
  styleNote?: string;
  confidence: string;
  sourceToken: { name: string } | null;
  targetToken: { name: string } | null;
  status: "pending" | "accepted" | "dismissed";
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface FixEntry {
  violation: string;
  diff?: string;
  linesChanged: number;
}

interface FixItem {
  _id: string;
  source: string;
  targetUrl?: string;
  fixes: FixEntry[];
  fixedCode: string;
  summary: { total: number; applied: number; skipped: number };
  status: "pending" | "applied" | "dismissed";
  prUrl?: string;
  prBranch?: string;
  createdAt: string;
}

type FilterTab = "all" | "pending" | "applied" | "dismissed";

// ── Helpers ───────────────────────────────────────────────────────────────────

const SOURCE_LABELS: Record<string, string> = {
  code: "Counsel",
  url: "Watch",
  file: "Inspect",
};

function relativeTime(date: string | Date): string {
  const diff = Date.now() - new Date(date).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function scoreColor(score: number): string {
  return score >= 80
    ? "var(--primary-500)"
    : score >= 60
    ? "var(--color-vira-accent-500)"
    : "var(--color-destructive)";
}

// ── Scan history row ──────────────────────────────────────────────────────────

function ScanHistoryRow({
  scan,
  isLast,
  isExpanded,
  expandedFixes,
  onToggle,
  onFixUpdate,
}: {
  scan: AuditRecord;
  isLast: boolean;
  isExpanded: boolean;
  expandedFixes: CounselFix[];
  onToggle: () => void;
  onFixUpdate: (id: string, patch: Partial<CounselFix>) => void;
}) {
  const [exportCopied, setExportCopied] = useState(false);
  const appliedFixes = expandedFixes.filter((f) => f.status === "applied");

  function handleExport() {
    const date = new Date(scan.createdAt).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
    const header = `/* Applied fixes — ${scan.targetIdentifier} ${date} */`;
    const lines = appliedFixes.map((f) => `${f.tokenFound} → ${f.suggestedReplacement}`);
    navigator.clipboard.writeText([header, ...lines].join("\n")).then(() => {
      setExportCopied(true);
      setTimeout(() => setExportCopied(false), 2000);
    }).catch(() => {});
  }

  return (
    <>
      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 70px 55px 80px 90px 90px",
        gap: "12px",
        padding: "10px 16px",
        alignItems: "center",
        borderBottom: isExpanded || !isLast ? "1px solid var(--ui-border)" : "none",
        background: isExpanded ? "var(--ui-fill-3)" : "var(--ui-fill-2)",
        transition: "background 100ms ease",
      }}>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {scan.targetIdentifier}
        </span>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", background: "var(--ui-fill-4)", borderRadius: "var(--radius-pill)", padding: "2px 8px", display: "inline-block", textAlign: "center" }}>
          {scan.targetType}
        </span>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 600, color: scoreColor(scan.complianceScore) }}>
          {scan.complianceScore}%
        </span>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
          {scan.totalViolations} issues
        </span>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
          {relativeTime(scan.createdAt)}
        </span>
        <button
          onClick={onToggle}
          style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, color: isExpanded ? "var(--ui-text-2)" : "var(--primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "right" }}
        >
          {isExpanded ? "Hide ↑" : "View fixes →"}
        </button>
      </div>

      {isExpanded && (
        <div style={{
          marginLeft: "16px",
          borderLeft: "2px solid var(--ui-border)",
          borderBottom: isLast ? "none" : "1px solid var(--ui-border)",
          background: "var(--ui-fill-1)",
        }}>
          {expandedFixes.length === 0 ? (
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", padding: "12px 16px", margin: 0 }}>
              No fixes from this scan. Fixes will appear here after saving from Counsel.
            </p>
          ) : (
            expandedFixes.map((fix, i) => (
              <CounselFixRow
                key={fix._id}
                fix={fix}
                isLast={i === expandedFixes.length - 1}
                onUpdate={onFixUpdate}
              />
            ))
          )}

          {/* Future: replace clipboard export with GitHub PR creation. */}
          {appliedFixes.length > 0 && (
            <div style={{ padding: "8px 16px", borderTop: "1px solid var(--ui-border)", display: "flex", justifyContent: "flex-end" }}>
              <button
                onClick={handleExport}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  fontWeight: 500,
                  color: exportCopied ? "var(--relationship-positive)" : "var(--primary-500)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                  transition: "color 150ms ease",
                }}
              >
                {exportCopied ? "Copied ✓" : "Export approved fixes"}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ── Diff renderer ─────────────────────────────────────────────────────────────

function DiffBlock({ diff }: { diff: string }) {
  return (
    <pre style={{
      fontFamily: "var(--font-jetbrains)",
      fontSize: "var(--text-small)",
      border: "1px solid var(--ui-border)",
      borderRadius: "6px",
      padding: "10px 12px",
      overflowX: "auto",
      margin: 0,
      lineHeight: "var(--line-height-prose)",
    }}>
      {diff.split("\n").map((line, i) => {
        const isAdd    = line.startsWith("+") && !line.startsWith("+++");
        const isRemove = line.startsWith("-") && !line.startsWith("---");
        return (
          <span
            key={i}
            style={{
              display: "block",
              background: isAdd
                ? "color-mix(in srgb, var(--primary-500) 12%, transparent)"
                : isRemove
                ? "color-mix(in srgb, var(--primary-500) 6%, transparent)"
                : "var(--ui-fill-3)",
              color: isAdd
                ? "var(--primary-500)"
                : "var(--ui-text-2)",
              padding: "0 4px",
              borderRadius: "2px",
            }}
          >
            {line || " "}
          </span>
        );
      })}
    </pre>
  );
}

// ── Skeleton cards ────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div style={{
      background: "var(--ui-fill-2)",
      border: "1px solid var(--ui-border)",
      borderRadius: "var(--card-radius-list)",
      padding: "16px",
      marginBottom: "12px",
    }}>
      <style>{`
        @keyframes record-pulse {
          0%, 100% { opacity: 0.5; }
          50%       { opacity: 1; }
        }
        .record-skeleton { animation: record-pulse 1.4s ease-in-out infinite; }
      `}</style>
      <div className="record-skeleton" style={{ height: "14px", width: "55%", borderRadius: "6px", background: "var(--ui-border)", marginBottom: "10px" }} />
      <div className="record-skeleton" style={{ height: "12px", width: "35%", borderRadius: "6px", background: "var(--ui-border)", marginBottom: "16px", animationDelay: "0.1s" }} />
      <div className="record-skeleton" style={{ height: "12px", width: "25%", borderRadius: "6px", background: "var(--ui-border)", animationDelay: "0.2s" }} />
    </div>
  );
}

// ── Fix card ──────────────────────────────────────────────────────────────────

function FixCard({
  fix,
  githubConnected,
  projectId,
  onUpdate,
  onDismiss,
}: {
  fix: FixItem;
  githubConnected: boolean;
  projectId: string;
  onUpdate: (id: string, patch: Partial<FixItem>) => void;
  onDismiss?: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [repoUrl, setRepoUrl]   = useState("");
  const [filePath, setFilePath] = useState("");
  const [prLoading, setPrLoading] = useState(false);
  const [prError, setPrError]     = useState("");

  const totalLines = fix.fixes.reduce((sum, f) => sum + f.linesChanged, 0);
  const sourceLabel = SOURCE_LABELS[fix.source] ?? fix.source;

  const dotColor =
    fix.status === "applied"
      ? "var(--primary-500)"
      : fix.status === "pending"
      ? "var(--primary-500)"
      : "var(--ui-border)";

  const dotOpacity = fix.status === "pending" ? 0.6 : 1;

  function dismiss() {
    if (onDismiss) {
      onDismiss(fix._id);
    } else {
      onUpdate(fix._id, { status: "dismissed" });
      fetch(`/api/fixes/${fix._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "dismissed" }),
      });
    }
  }

  async function openPR() {
    if (!repoUrl.trim() || !filePath.trim()) {
      setPrError("Both repo URL and file path are required.");
      return;
    }
    setPrError("");
    setPrLoading(true);
    try {
      const res = await fetch("/api/github/pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          fixes: fix.fixes,
          fixedCode: fix.fixedCode,
          filePath: filePath.trim(),
          repoUrl: repoUrl.trim(),
          projectId,
          suggestedFixId: fix._id,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setPrError(data.error ?? "Failed to open pull request"); return; }
      onUpdate(fix._id, { status: "applied", prUrl: data.prUrl, prBranch: data.branchName });
      setExpanded(false);
    } catch {
      setPrError("Failed to open pull request");
    } finally {
      setPrLoading(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    flex: 1,
    border: "1px solid var(--ui-border)",
    borderRadius: "8px",
    padding: "8px 12px",
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-secondary)",
    background: "var(--ui-fill-1)",
    color: "var(--ui-text-1)",
    outline: "none",
  };

  return (
    <div style={{
      background: "var(--ui-fill-2)",
      border: "1px solid var(--ui-border)",
      borderRadius: "var(--card-radius-list)",
      padding: "16px",
      marginBottom: "12px",
    }}>
      {/* Top row */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px", marginBottom: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
          <div style={{
            width: "6px", height: "6px", borderRadius: "50%", flexShrink: 0,
            backgroundColor: dotColor,
            opacity: dotOpacity,
          }} />
          <span style={{
            fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500,
            color: "var(--ui-text-1)", overflow: "hidden", textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}>
            {fix.targetUrl || "Code inspection"}
          </span>
          <span style={{ flexShrink: 0 }}>
            <Chip variant="badge">{sourceLabel}</Chip>
          </span>
        </div>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", flexShrink: 0 }}>
          {relativeTime(fix.createdAt)}
        </span>
      </div>

      {/* Summary row */}
      <p style={{
        fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)",
        margin: "0 0 12px 0",
      }}>
        {fix.summary.applied} of {fix.summary.total} fixes
        {totalLines > 0 && ` · ${totalLines} lines`}
      </p>

      {/* Action row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "16px" }}>
        {fix.status === "pending" && (
          <>
            <Button variant="text" size="sm" onClick={dismiss}>Dismiss</Button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              style={{
                fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500,
                color: "var(--primary-500)", background: "none",
                border: "none", cursor: "pointer", padding: 0,
              }}
            >
              {expanded ? "Hide fixes ↑" : "View fixes →"}
            </button>
          </>
        )}

        {fix.status === "applied" && fix.prUrl && (
          <a
            href={fix.prUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)",
              color: "var(--primary-500)", textDecoration: "none",
            }}
          >
            View PR →
          </a>
        )}

        {fix.status === "applied" && !fix.prUrl && (
          <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
            Applied
          </span>
        )}

        {fix.status === "dismissed" && (
          <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
            Dismissed
          </span>
        )}
      </div>

      {/* Expandable detail panel */}
      {expanded && fix.status === "pending" && (
        <div style={{
          background: "var(--ui-fill-3)",
          borderRadius: "8px",
          padding: "12px",
          marginTop: "12px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}>
          {/* Diffs */}
          {fix.fixes.map((entry, i) => (
            <div key={i}>
              <p style={{
                fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500,
                color: "var(--ui-text-1)", margin: "0 0 6px 0",
              }}>
                {entry.violation}
              </p>
              {entry.diff ? (
                <DiffBlock diff={entry.diff} />
              ) : (
                <p style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>
                  No diff available.
                </p>
              )}
            </div>
          ))}

          {/* GitHub PR section */}
          <div style={{ borderTop: "1px solid var(--ui-border)", paddingTop: "12px" }}>
            {githubConnected ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    type="text"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/owner/repo"
                    style={inputStyle}
                  />
                  <input
                    type="text"
                    value={filePath}
                    onChange={(e) => setFilePath(e.target.value)}
                    placeholder="src/styles/tokens.css"
                    style={inputStyle}
                  />
                </div>
                {prError && (
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--color-destructive)", margin: 0 }}>
                    {prError}
                  </p>
                )}
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <Button variant="primary" loading={prLoading} onClick={openPR}>Open PR →</Button>
                </div>
              </div>
            ) : (
              <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
                Connect GitHub in Settings to open a PR with these fixes.{" "}
                <Link href="/account" style={{ color: "var(--primary-500)", textDecoration: "none" }}>
                  Go to Settings →
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── CounselFix row ────────────────────────────────────────────────────────────

const STATUS_STYLE: Record<string, React.CSSProperties> = {
  pending:   { color: "var(--ui-text-2)",            background: "var(--ui-fill-3)",                              border: "1px solid var(--ui-border)" },
  applied:   { color: "var(--relationship-positive)", background: "var(--relationship-positive-subtle)",          border: "1px solid var(--relationship-positive)" },
  dismissed: { color: "var(--ui-text-2)",            background: "var(--ui-fill-3)",                              border: "1px solid var(--ui-border)" },
};

const CODE_CELL: React.CSSProperties = {
  fontFamily: "var(--font-jetbrains)",
  fontSize: "var(--text-small)",
  color: "var(--ui-text-1)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

function CounselFixRow({
  fix,
  isLast,
  onUpdate,
}: {
  fix: CounselFix;
  isLast: boolean;
  onUpdate: (id: string, patch: Partial<CounselFix>) => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "8px 16px",
        borderBottom: isLast ? "none" : "1px solid var(--ui-border)",
        background: "var(--ui-fill-2)",
        opacity: fix.status === "dismissed" ? 0.55 : 1,
        transition: "opacity 150ms ease",
      }}
    >
      {/* Category chip */}
      <span style={{
        flexShrink: 0,
        width: 80,
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-2)",
        background: "var(--ui-fill-4)",
        borderRadius: "var(--radius-pill)",
        padding: "2px 8px",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        display: "inline-block",
      }}>
        {fix.category}
      </span>

      {/* Token found — reason surfaces as tooltip */}
      <span
        title={fix.reason || undefined}
        style={{
          ...CODE_CELL,
          flexShrink: 0,
          width: 180,
          cursor: fix.reason ? "help" : undefined,
        }}
      >
        {fix.tokenFound || "—"}
      </span>

      {/* Arrow separator */}
      <span style={{
        flexShrink: 0,
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-2)",
      }}>→</span>

      {/* Replacement */}
      <span style={{ ...CODE_CELL, flexShrink: 0, width: 180 }}>
        {fix.suggestedReplacement || "—"}
      </span>

      {/* Actions column — always visible */}
      <div style={{ flexShrink: 0, width: 140, display: "flex", alignItems: "center", gap: 4 }}>
        {fix.status === "pending" ? (
          <>
            <button
              onClick={() => onUpdate(fix._id, { status: "applied" })}
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                fontWeight: 500,
                color: "var(--relationship-positive)",
                background: "color-mix(in srgb, var(--relationship-positive) 10%, transparent)",
                border: "1px solid color-mix(in srgb, var(--relationship-positive) 30%, transparent)",
                borderRadius: "var(--radius-pill)",
                padding: "2px 10px",
                cursor: "pointer",
                lineHeight: "var(--line-height-ui)",
              }}
            >
              Approve
            </button>
            <button
              onClick={() => onUpdate(fix._id, { status: "dismissed" })}
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                color: "var(--ui-text-2)",
                background: "transparent",
                border: "1px solid var(--ui-border)",
                borderRadius: "var(--radius-pill)",
                padding: "2px 10px",
                cursor: "pointer",
                lineHeight: "var(--line-height-ui)",
              }}
            >
              Dismiss
            </button>
          </>
        ) : (
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            fontWeight: 500,
            borderRadius: "var(--radius-pill)",
            padding: "2px 8px",
            whiteSpace: "nowrap",
            ...STATUS_STYLE[fix.status],
          }}>
            {fix.status === "applied" ? "Approved" : "Dismissed"}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Inference row ─────────────────────────────────────────────────────────────

const REL_LABELS: Record<string, string> = {
  works_well_with:  "works well with",
  doesnt_work_with: "doesn't work with",
  derived_from:     "derived from",
};

const REL_STYLE: Record<string, React.CSSProperties> = {
  works_well_with:  { color: "var(--relationship-positive)", background: "var(--relationship-positive-subtle)", border: "1px solid var(--relationship-positive)" },
  doesnt_work_with: { color: "var(--relationship-negative)", background: "var(--relationship-negative-subtle)", border: "1px solid var(--relationship-negative)" },
  derived_from:     { color: "var(--relationship-neutral)",  background: "var(--relationship-neutral-subtle)",  border: "1px solid var(--relationship-neutral)" },
};

const INF_STATUS_STYLE: Record<string, React.CSSProperties> = {
  pending:   { color: "var(--ui-text-2)",             background: "var(--ui-fill-3)",                    border: "1px solid var(--ui-border)" },
  accepted:  { color: "var(--relationship-positive)", background: "var(--relationship-positive-subtle)", border: "1px solid var(--relationship-positive)" },
  dismissed: { color: "var(--ui-text-2)",             background: "var(--ui-fill-3)",                    border: "1px solid var(--ui-border)", opacity: 0.5 },
};

const CONFIDENCE_TOKEN: Record<string, { color: string; bg: string; border: string }> = {
  high:   { color: "var(--confidence-high)",   bg: "var(--confidence-high-subtle)",   border: "1px solid var(--confidence-high)" },
  medium: { color: "var(--confidence-medium)", bg: "var(--confidence-medium-subtle)", border: "1px solid var(--confidence-medium)" },
  low:    { color: "var(--confidence-low)",    bg: "var(--confidence-low-subtle)",    border: "1px solid var(--confidence-low)" },
};

const TOKEN_CHIP: React.CSSProperties = {
  fontFamily: "var(--font-jetbrains)",
  fontSize: "var(--text-small)",
  color: "var(--ui-text-1)",
  background: "var(--ui-fill-4)",
  borderRadius: "var(--radius-pill)",
  padding: "2px 8px",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  display: "inline-block",
  maxWidth: "100%",
};

function InferenceRow({
  inf,
  isLast,
  isExpanded,
  projectId,
  onUpdate,
  onToggle,
}: {
  inf: SavedInference;
  isLast: boolean;
  isExpanded: boolean;
  projectId: string;
  onUpdate: (id: string, action: "accept" | "dismiss") => void;
  onToggle: () => void;
}) {
  const ct = CONFIDENCE_TOKEN[inf.confidence] ?? CONFIDENCE_TOKEN.low;
  const relStyle = REL_STYLE[inf.relationshipType] ?? { color: "var(--ui-text-2)", background: "var(--ui-fill-4)", border: "1px solid var(--ui-border)" };

  return (
    <>
      <div
        onClick={onToggle}
        style={{
          display: "grid",
          gridTemplateColumns: "120px 150px 120px 1fr 90px 24px",
          gap: "12px",
          padding: "10px 16px",
          alignItems: "center",
          borderBottom: isExpanded || !isLast ? "1px solid var(--ui-border)" : "none",
          background: isExpanded ? "var(--ui-fill-3)" : "var(--ui-fill-2)",
          transition: "background 100ms ease",
          cursor: "pointer",
        }}
      >
        <span style={TOKEN_CHIP}>{inf.sourceToken?.name ?? "—"}</span>

        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          fontWeight: 500,
          borderRadius: "var(--radius-pill)",
          padding: "2px 8px",
          display: "inline-block",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
          ...relStyle,
        }}>
          {REL_LABELS[inf.relationshipType] ?? inf.relationshipType.replace(/_/g, " ")}
        </span>

        <span style={TOKEN_CHIP}>{inf.targetToken?.name ?? "—"}</span>

        <span style={{
          fontFamily: "var(--font-lora)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          lineHeight: "var(--line-height-ui)",
        }}>
          {inf.rationale || "—"}
        </span>

        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          fontWeight: 500,
          borderRadius: "var(--radius-pill)",
          padding: "2px 8px",
          display: "inline-block",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
          ...INF_STATUS_STYLE[inf.status],
        }}>
          {inf.status === "accepted" ? "Accepted" : inf.status === "dismissed" ? "Dismissed" : "Pending"}
        </span>

        <span
          className="material-symbols-rounded"
          style={{
            fontSize: 18,
            color: "var(--ui-text-2)",
            transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 150ms ease",
            userSelect: "none",
            lineHeight: 1,
          }}
        >
          expand_more
        </span>
      </div>

      {isExpanded && (
        <div style={{
          marginLeft: "16px",
          borderLeft: "2px solid var(--ui-border)",
          borderBottom: isLast ? "none" : "1px solid var(--ui-border)",
          background: "var(--ui-fill-1)",
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}>
          {/* Token + relationship summary */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={TOKEN_CHIP}>{inf.sourceToken?.name ?? "—"}</span>
            <span style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              fontWeight: 500,
              borderRadius: "var(--radius-pill)",
              padding: "2px 8px",
              ...relStyle,
            }}>
              {REL_LABELS[inf.relationshipType] ?? inf.relationshipType.replace(/_/g, " ")}
            </span>
            <span style={TOKEN_CHIP}>{inf.targetToken?.name ?? "—"}</span>
          </div>

          {/* Rationale card */}
          <div style={{
            padding: "12px 16px",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--ui-border)",
            background: "var(--ui-fill-2)",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}>
            <p style={{
              fontFamily: "var(--font-lora)",
              fontSize: "var(--text-secondary)",
              color: "var(--ui-text-1)",
              margin: 0,
              lineHeight: "var(--line-height-prose)",
            }}>
              {inf.rationale}
            </p>

            {(inf.accessibilityNote || inf.styleNote) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {inf.accessibilityNote && (
                  <span style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-small)",
                    fontWeight: 500,
                    padding: "var(--0-25) var(--0-5)",
                    borderRadius: "var(--radius-pill)",
                    background: "var(--ui-fill-3)",
                    color: "var(--ui-text-2)",
                    whiteSpace: "nowrap",
                  }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 14, lineHeight: 1 }}>accessibility</span>
                    {inf.accessibilityNote}
                  </span>
                )}
                {inf.styleNote && (
                  <span style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-small)",
                    fontWeight: 500,
                    padding: "var(--0-25) var(--0-5)",
                    borderRadius: "var(--radius-pill)",
                    background: "var(--ui-fill-3)",
                    color: "var(--ui-text-2)",
                    whiteSpace: "nowrap",
                  }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 14, lineHeight: 1 }}>palette</span>
                    {inf.styleNote}
                  </span>
                )}
              </div>
            )}

            <div>
              <span style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: ct.bg,
                border: ct.border,
                borderRadius: "var(--radius-pill)",
                padding: "var(--0-25) var(--0-5)",
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                color: ct.color,
                textTransform: "capitalize",
              }}>
                {inf.confidence} confidence
              </span>
            </div>
          </div>

          {/* Actions */}
          {inf.status === "pending" && (
            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
              <button
                onClick={() => onUpdate(inf._id, "dismiss")}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  color: "var(--ui-text-2)",
                  background: "transparent",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-pill)",
                  padding: "4px 12px",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Dismiss
              </button>
              <button
                onClick={() => onUpdate(inf._id, "accept")}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  fontWeight: 500,
                  color: "var(--relationship-positive)",
                  background: "color-mix(in srgb, var(--relationship-positive) 10%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--relationship-positive) 30%, transparent)",
                  borderRadius: "var(--radius-pill)",
                  padding: "4px 12px",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Accept
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────

export default function RecordDashboard({ userId }: { userId: string }) {
  const { projectId } = useProject();
  const [fixes, setFixes]                   = useState<FixItem[]>([]);
  const [loading, setLoading]               = useState(true);
  const [filter, setFilter]                 = useState<FilterTab>("all");
  const [githubConnected, setGithubConnected] = useState(false);
  const [undoToast, setUndoToast]           = useState<{ fixId: string; timerId: ReturnType<typeof setTimeout> } | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing]             = useState(false);
  const [savedInferences, setSavedInferences] = useState<SavedInference[]>([]);
  const [counselFixes, setCounselFixes] = useState<CounselFix[]>([]);
  const [scanHistory, setScanHistory] = useState<AuditRecord[]>([]);
  const [expandedScanId, setExpandedScanId] = useState<string | null>(null);
  const [expandedInferenceId, setExpandedInferenceId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/github/status", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setGithubConnected(!!d.connected))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (projectId) {
      fetchFixes();
      fetch(`/api/projects/${projectId}/relationship-suggestions?status=saved`, { credentials: "include" })
        .then((r) => r.json())
        .then((d) => setSavedInferences((d.suggestions ?? []).map((s: any) => ({ ...s, status: "pending" as const }))))
        .catch(() => {});
      fetch(`/api/projects/${projectId}/counsel-fixes`, { credentials: "include" })
        .then((r) => r.json())
        .then((d) => setCounselFixes(d.fixes ?? []))
        .catch(() => {});
      getDetailedAuditHistory(userId, projectId, 50)
        .then((data) => setScanHistory(data as AuditRecord[]))
        .catch(() => {});
    } else {
      setFixes([]);
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function fetchFixes() {
    setLoading(true);
    try {
      const res = await fetch(`/api/fixes?projectId=${projectId}`, { credentials: "include" });
      const data = await res.json();
      setFixes(data.fixes ?? []);
    } catch {
      setFixes([]);
    } finally {
      setLoading(false);
    }
  }

  function handleUpdate(id: string, patch: Partial<FixItem>) {
    setFixes((prev) => prev.map((f) => (f._id === id ? { ...f, ...patch } : f)));
  }

  function handleDismiss(id: string) {
    handleUpdate(id, { status: "dismissed" });
    fetch(`/api/fixes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status: "dismissed" }),
    });
    if (undoToast) clearTimeout(undoToast.timerId);
    const timerId = setTimeout(() => setUndoToast(null), 5000);
    setUndoToast({ fixId: id, timerId });
  }

  function handleUndo() {
    if (!undoToast) return;
    clearTimeout(undoToast.timerId);
    const { fixId } = undoToast;
    setUndoToast(null);
    handleUpdate(fixId, { status: "pending" });
    fetch(`/api/fixes/${fixId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status: "pending" }),
    });
  }

  async function clearDismissed() {
    if (!projectId) return;
    setClearing(true);
    try {
      await Promise.all([
        fetch(`/api/fixes?projectId=${projectId}&status=dismissed`, { method: "DELETE", credentials: "include" }),
        fetch(`/api/projects/${projectId}/counsel-fixes?status=dismissed`, { method: "DELETE", credentials: "include" }),
      ]);
      setFixes((prev) => prev.filter((f) => f.status !== "dismissed"));
      setCounselFixes((prev) => prev.filter((f) => f.status !== "dismissed"));
      setShowClearConfirm(false);
    } finally {
      setClearing(false);
    }
  }

  const pending   = fixes.filter((f) => f.status === "pending").length   + counselFixes.filter((f) => f.status === "pending").length;
  const applied   = fixes.filter((f) => f.status === "applied").length   + counselFixes.filter((f) => f.status === "applied").length;
  const dismissed = fixes.filter((f) => f.status === "dismissed").length + counselFixes.filter((f) => f.status === "dismissed").length;

  const filteredFixes = filter === "all" ? fixes : fixes.filter((f) => f.status === filter);

  function handleInferenceUpdate(id: string, action: "accept" | "dismiss") {
    if (!projectId) return;
    const newStatus = action === "accept" ? "accepted" : "dismissed";
    setSavedInferences((prev) => prev.map((inf) => inf._id === id ? { ...inf, status: newStatus } : inf));
    fetch(`/api/projects/${projectId}/relationship-suggestions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action }),
    }).catch(() => {});
  }

  function handleCounselFixUpdate(id: string, patch: Partial<CounselFix>) {
    setCounselFixes((prev) => prev.map((f) => (f._id === id ? { ...f, ...patch } : f)));
    fetch(`/api/counsel-fixes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(patch),
    }).then(async (res) => {
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error("[counselFix] PATCH failed:", res.status, err);
      }
    }).catch((err) => {
      console.error("[counselFix] PATCH network error:", err);
    });
  }

  const FILTER_TABS: { key: FilterTab; label: string }[] = [
    { key: "all",       label: "All" },
    { key: "pending",   label: "Pending" },
    { key: "applied",   label: "Approved" },
    { key: "dismissed", label: "Dismissed" },
  ];

  const statCards = [
    { label: "Pending",   value: pending },
    { label: "Approved",  value: applied },
    { label: "Dismissed", value: dismissed },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div style={{
        padding: "var(--section-gap) var(--section-gap) 0",
        borderBottom: "1px solid var(--ui-border)",
        background: "var(--ui-fill-1)",
        position: "sticky",
        top: 0,
        zIndex: 10,
        flexShrink: 0,
      }}>
        {/* Compact stat strip */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "var(--block-gap)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {statCards.map(({ label, value }, i) => (
              <Fragment key={label}>
                {i > 0 && <span aria-hidden style={{ color: "var(--ui-border)", lineHeight: 1 }}>·</span>}
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                  <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-body-2)", fontWeight: 500, color: "var(--ui-text-1)" }}>
                    {value}
                  </span>
                  <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-body-2)", color: "var(--ui-text-2)" }}>
                    {label}
                  </span>
                </span>
              </Fragment>
            ))}
          </div>
          {dismissed > 0 && (
            <span style={{ opacity: 0.7 }}>
              <Button variant="text-danger" size="sm" onClick={() => setShowClearConfirm(true)}>Clear dismissed</Button>
            </span>
          )}
        </div>

        {/* Filter chips */}
        <div style={{ display: "flex", gap: "8px", paddingBottom: "var(--section-gap)" }}>
          {FILTER_TABS.map(({ key, label }) => (
            <Chip key={key} variant="filter" active={filter === key} onClick={() => setFilter(key)}>
              {label}
            </Chip>
          ))}
        </div>
      </div>

      {/* ── Content ──────────────────────────────────────────────────────── */}
      <div style={{ flex: "1 0 0", overflowY: "auto", padding: "24px", display: "flex", flexDirection: "column", gap: "32px" }}>

        {/* Loading */}
        {loading && <><SkeletonCard /><SkeletonCard /><SkeletonCard /></>}

        {/* Empty state */}
        {!loading && fixes.length === 0 && counselFixes.length === 0 && scanHistory.length === 0 && savedInferences.length === 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 24px", gap: "16px" }}>
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
              <rect x="4" y="2" width="26" height="34" rx="3" stroke="var(--ui-border)" strokeWidth="1.5" />
              <path d="M10 22l5 5 11-11" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="10" y1="10" x2="24" y2="10" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="10" y1="15" x2="20" y2="15" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <div style={{ textAlign: "center" }}>
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
                No fixes recorded yet
              </p>
              <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", maxWidth: "320px", lineHeight: "var(--line-height-prose)", margin: 0 }}>
                Run a scan in Counsel — Vira's suggested fixes will appear here.
              </p>
            </div>
          </div>
        )}

        {/* Scan History */}
        {!loading && scanHistory.length > 0 && (
          <div>
            <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-2)", margin: "0 0 8px 0" }}>
              Scan History
            </p>
            <div style={{ border: "1px solid var(--ui-border)", borderRadius: "var(--card-radius-list)", overflow: "hidden" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 70px 55px 80px 90px 90px", gap: "12px", padding: "8px 16px", background: "var(--ui-fill-3)", borderBottom: "1px solid var(--ui-border)" }}>
                {["Source", "Type", "Score", "Issues", "Date", ""].map((h) => (
                  <span key={h} style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, color: "var(--ui-text-2)" }}>{h}</span>
                ))}
              </div>
              {scanHistory.map((scan, i) => {
                const datePrefix = scan.createdAt.split("T")[0];
                const rowFixes = counselFixes.filter((f) => f.createdAt.split("T")[0] === datePrefix);
                const visibleFixes = filter === "all" ? rowFixes : rowFixes.filter((f) => f.status === filter);
                return (
                  <ScanHistoryRow
                    key={scan._id}
                    scan={scan}
                    isLast={i === scanHistory.length - 1}
                    isExpanded={expandedScanId === scan._id}
                    expandedFixes={visibleFixes}
                    onToggle={() => setExpandedScanId(expandedScanId === scan._id ? null : scan._id)}
                    onFixUpdate={handleCounselFixUpdate}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* SuggestedFix cards */}
        {!loading && filteredFixes.length > 0 && (
          <div>
            {filteredFixes.map((fix) => (
              <FixCard
                key={fix._id}
                fix={fix}
                githubConnected={githubConnected}
                projectId={projectId ?? ""}
                onUpdate={handleUpdate}
                onDismiss={handleDismiss}
              />
            ))}
          </div>
        )}

        {/* Filter empty state */}
        {!loading && filter !== "all" && filteredFixes.length === 0 && (fixes.length > 0 || counselFixes.length > 0) && (
          <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", padding: "32px 0", textAlign: "center", margin: 0 }}>
            No {filter} fixes.
          </p>
        )}

        {/* Inferences section */}
        {savedInferences.length > 0 && (
          <div>
            <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-2)", margin: "0 0 8px 0" }}>
              Inferences
            </p>
            <div style={{ border: "1px solid var(--ui-border)", borderRadius: "var(--card-radius-list)", overflow: "hidden" }}>
              <div style={{ display: "grid", gridTemplateColumns: "120px 150px 120px 1fr 90px 24px", gap: "12px", padding: "8px 16px", background: "var(--ui-fill-3)", borderBottom: "1px solid var(--ui-border)" }}>
                {["Source", "Relationship", "Target", "Rationale", "Status", ""].map((h) => (
                  <span key={h} style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, color: "var(--ui-text-2)" }}>{h}</span>
                ))}
              </div>
              {savedInferences.map((inf, i) => (
                <InferenceRow
                  key={inf._id}
                  inf={inf}
                  isLast={i === savedInferences.length - 1}
                  isExpanded={expandedInferenceId === inf._id}
                  projectId={projectId ?? ""}
                  onUpdate={handleInferenceUpdate}
                  onToggle={() => setExpandedInferenceId(expandedInferenceId === inf._id ? null : inf._id)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Undo dismiss toast */}
      {undoToast && (
        <div style={{ position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)", background: "var(--ui-text-1)", color: "var(--ui-fill-1)", borderRadius: "40px", padding: "10px 8px 10px 20px", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, zIndex: 100, display: "flex", alignItems: "center", gap: "12px", whiteSpace: "nowrap" }}>
          Fix dismissed.
          <button
            onClick={handleUndo}
            style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--primary-500)", background: "none", border: "none", cursor: "pointer", padding: "4px 12px 4px 0" }}
          >
            Undo
          </button>
        </div>
      )}

      {/* Clear dismissed confirmation modal */}
      {showClearConfirm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "16px" }} onClick={() => setShowClearConfirm(false)}>
          <div style={{ background: "var(--ui-fill-1)", border: "1px solid var(--ui-border)", borderRadius: "var(--modal-radius)", padding: "var(--modal-padding)", maxWidth: "var(--modal-sm)", maxHeight: "var(--modal-max-height)", overflowY: "auto", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
              Remove all dismissed fixes?
            </h3>
            <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 20px 0", lineHeight: "var(--line-height-ui)" }}>
              This can&apos;t be undone.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <Button variant="ghost" onClick={() => setShowClearConfirm(false)}>Cancel</Button>
              <Button variant="destructive" loading={clearing} onClick={clearDismissed}>
                {clearing ? "Clearing…" : "Remove dismissed"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
