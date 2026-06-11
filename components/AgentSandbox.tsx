"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { auditCode, auditUrl, patchAuditViolationClassifications } from "@/app/actions/audit";
import { useProject } from "@/lib/context/ProjectContext";
import { useViraPanel } from "@/lib/context/ViraPanelContext";
import ViraThinking from "@/components/ViraThinking";
import { Icon } from "@/components/Icon";
import { Button, IconButton } from "@/components/ui";
import { SessionListRow } from "@/components/SessionListRow";
import type { SessionListItem } from "@/components/SessionListRow";


type FixPreviewData = {
  fixes: Array<{ violation: string; diff: string; linesChanged: number }>;
  fixedCode: string;
  summary: { total: number; applied: number; skipped: number };
  suggestedFixId?: string;
};

type LatitudeInfo = {
  withinLatitude: number;
  activeContext: string | null;
  tolerances: Record<string, number>;
};

type AuditCheckResult = {
  status: "pass" | "fail" | "within-latitude";
  rule: string;
  detail: string;
  suggestion?: string;
  deviation?: number;
  foundValue?: string;
  tokenVar?: string;
};

type AuditReportData = {
  score: number;
  passed: number;
  total: number;
  failed: number;
  categories: Record<string, AuditCheckResult[]>;
  classifiedMap: [string, any][];
  source?: string;
  sourceCode?: string;
  latitudeInfo?: LatitudeInfo;
  // Stable per-scan dedup key — generated once when the scan runs and persisted
  // in the message data so remounts/page-reload don't produce a new ID.
  batchId?: string;
  auditHistoryId?: string;
};

type Message = {
  role: string;
  content: string;
  type?: "project-switch" | "audit-report" | "fix-preview" | "scan-summary";
  data?: AuditReportData;
  fixData?: FixPreviewData;
  scanSummary?: { url: string; score: number; violations: number; scanId?: string };
  imageUrl?: string;
  // Hidden from the UI but included in the API payload for model context.
  hidden?: boolean;
};

// Enforces { role, content: string } for every message before sending to the API.
// Strips type, data, fixData, imageUrl and any other display-only fields.
// Excludes system/project-switch messages (role !== user|assistant, or type present).
// Messages with hidden: true are intentionally included — they carry audit context for
// the model but are skipped by the UI renderer.
function sanitiseMessages(msgs: Message[]): Array<{ role: "user" | "assistant"; content: string }> {
  return msgs
    .filter((m) => (m.role === "user" || m.role === "assistant") && !m.type)
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? ""),
    }));
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateAuditSummary(result: {
  score: number;
  passed: number;
  failed: number;
  categories: Record<string, Array<{ status: string }>>;
}): string {
  const totalChecks = result.passed + result.failed;
  const topCategory = Object.entries(result.categories)
    .map(([cat, items]) => ({ cat, failed: items.filter((r) => r.status === "fail").length }))
    .sort((a, b) => b.failed - a.failed)
    .find((x) => x.failed > 0)?.cat ?? null;
  const top = topCategory ? ` — mainly in ${topCategory}` : "";
  const topWith = topCategory ? `, with ${topCategory} accounting for most of it` : "";
  const topOffender = topCategory ? ` — ${topCategory} is the main offender` : "";

  // No tokens to audit against — distinct from "all checks passed".
  // Without this guard, the next branch reports "Everything passed"
  // for what is actually an empty audit.
  if (totalChecks === 0) {
    return "There's nothing in Memory to audit against yet — your token store is empty. Add tokens to Memory or sync from Figma, then try the scan again for a meaningful result.";
  }

  if (result.failed === 0) {
    return `Everything passed — ${result.passed} checks, nothing to flag. Your tokens are consistent with Memory on this one.`;
  }
  if (result.score >= 80) {
    return `Looking mostly clean. ${result.failed} of ${totalChecks} checks flagged a drift${top}. Worth a look but nothing urgent.`;
  }
  if (result.score >= 50) {
    return `There's some drift to address here. ${result.failed} of ${totalChecks} checks failed${topWith}. The detail is below — the fixes are straightforward.`;
  }
  return `Significant drift. ${result.failed} of ${totalChecks} checks failed${topOffender}. This usually means tokens aren't being pulled from Memory in production. The full breakdown is below.`;
}

function buildAuditContextText(data: AuditReportData): string {
  const source = data.source ?? "code snippet";
  const breakdown = Object.entries(data.categories)
    .flatMap(([cat, items]) => {
      const failed = items.filter((r) => r.status === "fail").length;
      return failed > 0 ? [`${cat}: ${failed}/${items.length} failed`] : [];
    })
    .join(", ");
  const toleranceCount = data.latitudeInfo?.withinLatitude ?? 0;
  return (
    `[Audit result for ${source}: ${data.score}% — ${data.passed} of ${data.total} checks passed. ` +
    `${data.failed} violation${data.failed !== 1 ? "s" : ""} found.` +
    (breakdown ? ` Breakdown: ${breakdown}.` : "") +
    (toleranceCount > 0 ? ` ${toleranceCount} deviation${toleranceCount !== 1 ? "s" : ""} within your configured tolerance — not flagged as violations.` : "") +
    `]`
  );
}

function softenReasoning(text: string): string {
  return text
    .replace(/^(The|This|A|An)\s+(classifier|model|system|check|rule|analysis)\s+/i, "")
    .replace(/\bdetected\b/gi, "found")
    .replace(/\bidentified\b/gi, "noticed")
    .replace(/\bcompliance violation\b/gi, "drift")
    .replace(/\bnon-compliant\b/gi, "inconsistent")
    .replace(/\bexpected value\b/gi, "token value")
    .replace(/\bactual value\b/gi, "current value")
    .trim();
}

// ─── Message rendering helpers ────────────────────────────────────────────────

function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);
  async function copyToClipboard() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div style={{ margin: "8px 0" }}>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "6px 12px",
        background: "var(--ui-fill-3)",
        borderRadius: "8px 8px 0 0",
        borderBottom: "1px solid var(--ui-border)",
      }}>
        <span style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>{language || "code"}</span>
        <button onClick={copyToClipboard} style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", background: "none", border: "none", cursor: "pointer" }}>
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <pre style={{
        background: "var(--ui-fill-3)",
        border: "1px solid var(--ui-border)",
        borderTop: "none",
        borderRadius: "0 0 8px 8px",
        padding: "12px",
        overflowX: "auto",
        margin: 0,
      }}>
        <code style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-1)" }}>{code}</code>
      </pre>
    </div>
  );
}

function TextWithSwatches({ text }: { text: string }) {
  if (!text.trim()) return null;
  const hexRegex = /(#[0-9A-Fa-f]{6}|#[0-9A-Fa-f]{3})/g;
  const segments = text.split(hexRegex);
  return (
    <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>
      {segments.map((seg, i) =>
        hexRegex.test(seg) ? (
          <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 4, margin: "0 2px" }}>
            <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", border: "1px solid var(--ui-border)", flexShrink: 0, backgroundColor: seg }} />
            <span style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", opacity: 0.9 }}>{seg}</span>
          </span>
        ) : (
          <span key={i}>{seg}</span>
        )
      )}
    </p>
  );
}

function ViraMessage({ content }: { content: string }) {
  const [images, setImages] = useState<Record<string, string>>({});
  const [loadingImages, setLoadingImages] = useState<Record<string, boolean>>({});

  const codeBlockRegex = /```(\w+)?\n([\s\S]*?)```/g;
  const imageTagRegex = /<vira-image>([\s\S]*?)<\/vira-image>/g;

  const parts: { type: "text" | "code" | "image"; value: string; language?: string }[] = [];
  let lastIndex = 0;

  const processedContent = content.replace(codeBlockRegex, (full, lang, code, offset) => {
    if (offset > lastIndex) parts.push({ type: "text", value: content.slice(lastIndex, offset) });
    parts.push({ type: "code", value: code.trim(), language: lang });
    lastIndex = offset + full.length;
    return "";
  });

  let match;
  while ((match = imageTagRegex.exec(processedContent)) !== null) {
    if (match.index > lastIndex) parts.push({ type: "text", value: processedContent.slice(lastIndex, match.index) });
    parts.push({ type: "image", value: match[1].trim() });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    const remaining = content.slice(lastIndex);
    if (remaining.trim()) parts.push({ type: "text", value: remaining });
  }

  useEffect(() => {
    parts.forEach((part) => {
      if (part.type === "image" && !images[part.value] && !loadingImages[part.value]) {
        setLoadingImages((prev) => ({ ...prev, [part.value]: true }));
        fetch("/api/generate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: part.value }),
        })
          .then((r) => r.json())
          .then((data) => {
            setImages((prev) => ({ ...prev, [part.value]: data.url }));
            setLoadingImages((prev) => ({ ...prev, [part.value]: false }));
          })
          .catch(() => {
            setImages((prev) => ({ ...prev, [part.value]: "error" }));
            setLoadingImages((prev) => ({ ...prev, [part.value]: false }));
          });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {parts.map((part, i) => {
        if (part.type === "code") return <CodeBlock key={i} code={part.value} language={part.language} />;
        if (part.type === "text") return <TextWithSwatches key={i} text={part.value} />;
        if (part.type === "image") {
          return (
            <div key={i} style={{ borderRadius: 8, overflow: "hidden", border: "1px solid var(--ui-border)", marginTop: 4 }}>
              {loadingImages[part.value] && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: 12, fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", opacity: 0.5 }}>
                  <span style={{ animation: "spin 1s linear infinite" }}>⚙</span> Rendering asset...
                </div>
              )}
              {images[part.value] === "error" && (
                <p style={{ padding: 12, fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--color-destructive)" }}>⚠ Image generation failed</p>
              )}
              {images[part.value] && images[part.value] !== "error" && (
                <img src={images[part.value]} alt="Vira generated" style={{ width: "100%", display: "block" }} />
              )}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

// ─── Project switch divider ────────────────────────────────────────────────────

function ProjectSwitchDivider({ content }: { content: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "4px 0", userSelect: "none" }}>
      <div style={{ flex: 1, height: "1px", background: "var(--ui-border)" }} />
      <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", flexShrink: 0 }}>
        {content}
      </span>
      <div style={{ flex: 1, height: "1px", background: "var(--ui-border)" }} />
    </div>
  );
}

// ─── Scan summary card ─────────────────────────────────────────────────────────

function ScanSummaryCard({
  url,
  score,
  violations,
  scanId,
}: {
  url: string;
  score: number;
  violations: number;
  scanId?: string;
}) {
  return (
    <div style={{
      padding: "var(--card-padding)",
      background: "var(--ui-fill-1)",
      border: "1px solid var(--ui-border)",
      borderRadius: "var(--card-radius)",
      display: "flex",
      flexDirection: "column",
      gap: "var(--0-25)",
    }}>
      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-secondary)",
        color: "var(--ui-text-1)",
      }}>
        Scanned {url}
      </span>
      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-2)",
      }}>
        {violations} violation{violations !== 1 ? "s" : ""} · score {score}
      </span>
      {scanId && (
        <Link
          href={`/pulse/scans/${scanId}`}
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            color: "var(--primary-500)",
            textDecoration: "none",
          }}
        >
          View scan →
        </Link>
      )}
    </div>
  );
}

// ─── Audit report card ─────────────────────────────────────────────────────────

function buildAuditPRUrl(repoUrl: string, fixes: { tokenFound: string; suggestedReplacement: string }[]): string | null {
  const match = repoUrl.replace(/\.git$/, "").match(/(?:github\.com\/)?([^/]+)\/([^/]+)$/);
  if (!match) return null;
  const [, owner, repo] = match;
  const rows = fixes.map((f) => `| \`${f.tokenFound}\` | \`${f.suggestedReplacement}\` |`).join("\n");
  const body = `## Token fix summary\n\nApply token corrections identified by Vira.\n\n| Token found | Replace with |\n|-------------|-------------|\n${rows}\n\n*Generated by [Vira](https://vira.tools)*`;
  return `https://github.com/${owner}/${repo}/compare?quick_pull=1&title=${encodeURIComponent("Vira: apply token fixes")}&body=${encodeURIComponent(body)}`;
}

function AuditReportCard({
  data,
  projectId,
  githubConnected,
}: {
  data: AuditReportData;
  projectId?: string;
  githubConnected?: boolean;
}) {
  const classifiedMap = new Map<string, any>(data.classifiedMap ?? []);
  // Use the batchId stored in message data — stable across remounts and page reloads.
  // Fallback ref covers messages saved in localStorage before this field was added.
  const fallbackBatchId = useRef(`${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const batchId = data.batchId ?? fallbackBatchId.current;
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "duplicate">("idle");
  const [approveState, setApproveState] = useState<"idle" | "approving" | "approved">("idle");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [ghInputOpen, setGhInputOpen] = useState(false);
  const [ghRepoUrl, setGhRepoUrl] = useState("");

  function toggleCategory(cat: string) {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat); else next.add(cat);
      return next;
    });
  }

  const failedFixes = Object.entries(data.categories).flatMap(([category, results]) =>
    results
      .filter((r) => r.status === "fail")
      .map((r) => {
        const cls = classifiedMap.get(r.rule);
        return {
          tokenFound: r.rule,
          suggestedReplacement: r.suggestion ?? "",
          reason: cls?.reasoning ? softenReasoning(cls.reasoning) : (r.detail ?? ""),
          category,
        };
      })
  );

  // Empty-audit early return. When there are no tokens in Memory to
  // audit against, total === 0. The default render path would show
  // "0% — 0 of 0 checks passed", which reads as a failure. Render a
  // clear empty state instead.
  if (data.total === 0) {
    return (
      <div style={{
        border: "1px solid var(--ui-border)",
        borderRadius: 16,
        background: "var(--ui-fill-1)",
        padding: "var(--card-padding)",
        width: "100%",
      }}>
        <p style={{
          fontFamily: "var(--font-lora)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-1)",
          lineHeight: "var(--line-height-prose)",
          margin: 0,
        }}>
          Nothing to audit yet — your Memory is empty.{" "}
          <Link
            href="/memory"
            style={{
              color: "var(--primary-500)",
              textDecoration: "none",
              fontWeight: 500,
            }}
          >
            Add tokens →
          </Link>
        </p>
      </div>
    );
  }

  async function saveToFixes() {
    if (!projectId || saveState !== "idle" || failedFixes.length === 0) return;
    setSaveState("saving");
    try {
      const res = await fetch(`/api/projects/${projectId}/counsel-fixes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ fixes: failedFixes, batchId, auditHistoryId: data.auditHistoryId }),
      });
      if (res.status === 409) { setSaveState("duplicate"); return; }
      if (!res.ok) throw new Error("save failed");
      setSaveState("saved");
    } catch {
      setSaveState("idle");
    }
  }

  async function approveAll() {
    if (!projectId || approveState !== "idle" || failedFixes.length === 0) return;
    setApproveState("approving");
    try {
      if (saveState === "idle") {
        setSaveState("saving");
        const res = await fetch(`/api/projects/${projectId}/counsel-fixes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ fixes: failedFixes, batchId, auditHistoryId: data.auditHistoryId }),
        });
        if (!res.ok && res.status !== 409) throw new Error("save failed");
        setSaveState(res.status === 409 ? "duplicate" : "saved");
      }
      const patchRes = await fetch(`/api/projects/${projectId}/counsel-fixes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ batchId, status: "applied" }),
      });
      if (!patchRes.ok) throw new Error("approve failed");
      setApproveState("approved");
    } catch {
      setApproveState("idle");
    }
  }

  return (
    <div style={{
      border: "1px solid var(--ui-border)",
      borderRadius: 16,
      background: "var(--ui-fill-1)",
      overflow: "hidden",
      width: "100%",
    }}>
      {/* Campaign context banner */}
      {data.latitudeInfo?.activeContext && (
        <div style={{
          padding: "8px 16px",
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "color-mix(in srgb, var(--primary-500) 6%, transparent)",
          borderLeft: "2px solid color-mix(in srgb, var(--primary-500) 40%, transparent)",
        }}>
          <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--primary-500)", fontWeight: 500 }}>
            Campaign context active: {data.latitudeInfo.activeContext} — tolerances adjusted
          </span>
        </div>
      )}

      {/* Score header */}
      <div style={{ padding: 16, display: "flex", alignItems: "baseline", gap: 12 }}>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-display)", fontWeight: 500, lineHeight: "var(--line-height-tight)", color: "var(--ui-text-1)" }}>
          {data.score}%
        </span>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
          {data.passed} of {data.total} checks passed
        </span>
      </div>

      {/* Progress bar */}
      <div style={{ height: 4, background: "var(--ui-border)", width: "100%" }}>
        <div style={{
          height: 4,
          width: `${data.score}%`,
          background: "var(--primary-500)",
          transition: "width 600ms ease",
        }} />
      </div>

      {/* Category rows */}
      {Object.entries(data.categories).map(([category, results]) => {
        const catFailed = results.filter((r) => r.status === "fail").length;
        const catTotal = results.length;
        const hasFailed = catFailed > 0;
        const isExpanded = expandedCategories.has(category);

        return (
          <div key={category} style={{ borderTop: "1px solid var(--ui-border)" }}>
            {/* Header row */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => toggleCategory(category)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleCategory(category); } }}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 16px",
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>
                {category}
                <span
                  className="material-symbols-rounded"
                  style={{
                    fontSize: 16,
                    color: "var(--ui-text-2)",
                    transition: "transform 200ms ease",
                    transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
                    display: "block",
                  }}
                >
                  expand_more
                </span>
              </span>
              <span style={{
                background: hasFailed
                  ? "var(--ui-fill-4)"
                  : "color-mix(in srgb, var(--relationship-positive) 15%, transparent)",
                color: hasFailed ? "var(--ui-text-1)" : "var(--relationship-positive)",
                borderRadius: 6,
                padding: "2px 8px",
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
              }}>
                {hasFailed ? `${catFailed}/${catTotal} failed` : `${catTotal}/${catTotal}`}
              </span>
            </div>

            {/* Expanded check list */}
            {isExpanded && (
              <div style={{ borderTop: "1px solid var(--ui-border)", background: "var(--ui-fill-2)" }}>
                {results.map((r, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: 12,
                      padding: "8px 16px 8px 20px",
                      borderBottom: i < results.length - 1 ? "1px solid var(--ui-border)" : "none",
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span style={{
                        fontFamily: "var(--font-jetbrains)",
                        fontSize: "var(--text-small)",
                        color: "var(--ui-text-1)",
                        display: "block",
                      }}>
                        {`--${r.rule}`}
                      </span>
                      <span style={{
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-small)",
                        color: "var(--ui-text-2)",
                        display: "block",
                        marginTop: 2,
                      }}>
                        {r.foundValue && r.tokenVar
                          ? `Found: ${r.foundValue} — Expected: var(${r.tokenVar})`
                          : r.detail}
                      </span>
                    </div>
                    <span style={{
                      flexShrink: 0,
                      borderRadius: 6,
                      padding: "2px 8px",
                      fontFamily: "var(--font-jakarta)",
                      fontSize: "var(--text-small)",
                      background: r.status === "pass"
                        ? "color-mix(in srgb, var(--relationship-positive) 12%, transparent)"
                        : r.status === "within-latitude"
                        ? "color-mix(in srgb, var(--ui-text-2) 12%, transparent)"
                        : "color-mix(in srgb, var(--ui-text-1) 8%, transparent)",
                      color: r.status === "pass"
                        ? "var(--relationship-positive)"
                        : r.status === "within-latitude"
                        ? "var(--ui-text-2)"
                        : "var(--ui-text-1)",
                    }}>
                      {r.status === "pass" ? "Pass" : r.status === "within-latitude" ? "Within tolerance" : "Fail"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {/* Action row */}
      {failedFixes.length > 0 && projectId && (
        <div style={{ padding: "var(--card-padding)", borderTop: "1px solid var(--ui-border)" }}>
          {approveState === "approved" ? (
            <Link
              href="/pulse/fixes"
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                color: "var(--primary-500)",
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              All fixes approved — View in Fixes →
            </Link>
          ) : saveState === "saved" ? (
            <Link
              href="/pulse/fixes"
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                color: "var(--primary-500)",
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              Saved — View in Fixes →
            </Link>
          ) : saveState === "duplicate" ? (
            <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
              Already saved
            </span>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-5)" }}>
              <button
                onClick={saveToFixes}
                disabled={saveState === "saving" || approveState === "approving"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--0-5)",
                  width: "100%",
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-text-1)",
                  background: "transparent",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--0-5) var(--0-75)",
                  cursor: saveState === "saving" || approveState === "approving" ? "default" : "pointer",
                  opacity: saveState === "saving" || approveState === "approving" ? 0.5 : 1,
                  textAlign: "left",
                }}
              >
                <span className="material-symbols-rounded" style={{ fontSize: 16, flexShrink: 0 }}>
                  {saveState === "saving" ? "hourglass_empty" : "save"}
                </span>
                {saveState === "saving" ? "Saving…" : `Save ${failedFixes.length} fix${failedFixes.length === 1 ? "" : "es"} to Fixes`}
              </button>
              <button
                onClick={approveAll}
                disabled={approveState === "approving"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--0-5)",
                  width: "100%",
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-text-1)",
                  background: "transparent",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--0-5) var(--0-75)",
                  cursor: approveState === "approving" ? "default" : "pointer",
                  opacity: approveState === "approving" ? 0.5 : 1,
                  textAlign: "left",
                }}
              >
                <span className="material-symbols-rounded" style={{ fontSize: 16, flexShrink: 0 }}>
                  {approveState === "approving" ? "hourglass_empty" : "done_all"}
                </span>
                {approveState === "approving" ? "Approving…" : "Approve all"}
              </button>
              <button
                onClick={() => setGhInputOpen((v) => !v)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--0-5)",
                  width: "100%",
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-text-1)",
                  background: "transparent",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--0-5) var(--0-75)",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <span className="material-symbols-rounded" style={{ fontSize: 16, flexShrink: 0 }}>merge</span>
                Open as GitHub PR
              </button>
              {ghInputOpen && (
                githubConnected ? (
                  <div style={{ display: "flex", gap: "var(--0-5)", alignItems: "center" }}>
                    <input
                      type="text"
                      value={ghRepoUrl}
                      onChange={(e) => setGhRepoUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const url = buildAuditPRUrl(ghRepoUrl, failedFixes);
                          if (url) window.open(url, "_blank", "noopener,noreferrer");
                        }
                      }}
                      placeholder="github.com/owner/repo"
                      style={{
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-small)",
                        color: "var(--ui-text-1)",
                        background: "var(--ui-fill-3)",
                        border: "1px solid var(--ui-border)",
                        borderRadius: "var(--radius-pill)",
                        padding: "var(--0-25) var(--0-625)",
                        outline: "none",
                        flex: 1,
                      }}
                    />
                    <button
                      onClick={() => {
                        const url = buildAuditPRUrl(ghRepoUrl, failedFixes);
                        if (url) window.open(url, "_blank", "noopener,noreferrer");
                      }}
                      disabled={!ghRepoUrl.trim()}
                      style={{
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-small)",
                        fontWeight: 500,
                        color: "var(--primary-500)",
                        background: "none",
                        border: "none",
                        cursor: ghRepoUrl.trim() ? "pointer" : "default",
                        opacity: ghRepoUrl.trim() ? 1 : 0.4,
                        padding: 0,
                        whiteSpace: "nowrap",
                      }}
                    >
                      Open PR →
                    </button>
                  </div>
                ) : (
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>
                    Connect your GitHub repo to push fixes directly.{" "}
                    <Link href="/account#integrations" style={{ color: "var(--primary-500)", textDecoration: "none" }}>Connect GitHub →</Link>
                  </p>
                )
              )}
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-ui)" }}>
                Fixes is your fix queue in Pulse — review, approve, and export fixes from there.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Fix preview message ───────────────────────────────────────────────────────

function FixPreviewMessage({
  fixData,
  onOpenPR,
  githubConnected,
}: {
  fixData: FixPreviewData;
  onOpenPR: (data: FixPreviewData) => void;
  githubConnected: boolean;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-1)", margin: 0 }}>
        Applied <strong>{fixData.summary.applied}</strong> auto-fix{fixData.summary.applied !== 1 ? "es" : ""}
        {fixData.summary.skipped > 0 ? ` · ${fixData.summary.skipped} skipped` : ""}
      </p>
      {fixData.fixes.map((f, i) => (
        <div key={i}>
          <p style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", marginBottom: 4 }}>
            {f.violation} — {f.linesChanged} line{f.linesChanged !== 1 ? "s" : ""} changed
          </p>
          <CodeBlock code={f.diff} language="diff" />
        </div>
      ))}
      <div>
        {githubConnected ? (
          <Button variant="primary" onClick={() => onOpenPR(fixData)}>
            <svg style={{ width: 16, height: 16, flexShrink: 0 }} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
            </svg>
            Open PR on GitHub
          </Button>
        ) : (
          <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
            Connect GitHub in Account Settings to open a pull request with these fixes.
          </p>
        )}
      </div>
    </div>
  );
}

const SUGGESTED_PROMPTS = [
  "Audit a URL for brand drift",
  "Check this code against my tokens",
  "What does my brand health look like?",
];

// ─── Main component ────────────────────────────────────────────────────────────

export function AgentSandbox() {
  const { user } = useUser();
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionCount, setSessionCount] = useState<number | null>(null);
  const [sessionLimit, setSessionLimit] = useState<number | null>(null);
  const [sessionUsed, setSessionUsed] = useState<number | null>(null);
  const [resetsAt, setResetsAt] = useState<string | null>(null);
  const [sessionLimitReached, setSessionLimitReached] = useState(false);
  const [messageLimitServerBlock, setMessageLimitServerBlock] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uptime, setUptime] = useState("");
  const [mounted, setMounted] = useState(false);
  const { projectId } = useProject();
  const { togglePanel } = useViraPanel();
  const [isClassifying, setIsClassifying] = useState(false);
  const [githubConnected, setGithubConnected] = useState(false);
  const [showPRModal, setShowPRModal] = useState(false);
  const [pendingPRData, setPendingPRData] = useState<FixPreviewData | null>(null);
  const [prRepoUrl, setPrRepoUrl] = useState("");
  const [prFilePath, setPrFilePath] = useState("");
  const [prLoading, setPrLoading] = useState(false);
  const [prResultUrl, setPrResultUrl] = useState<string | null>(null);

  // Sessions drawer state
  const [sessionsListOpen, setSessionsListOpen] = useState(false);
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [messageLimit, setMessageLimit] = useState<number | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteSessionId, setConfirmDeleteSessionId] = useState<string | null>(null);
  const [isCreatingSession, setIsCreatingSession] = useState(false);

  // Input mode state
  const [inputMode, setInputMode] = useState<'chat' | 'url' | 'code'>('chat');

  // Image attachment
  const [imageAttachment, setImageAttachment] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const imageFileRef = useRef<HTMLInputElement>(null);

  // Bottom bar dropdown/menu state
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isFirstRender = useRef(true);
  const sessionCreationRef = useRef<Promise<string | null> | null>(null);
  const locallyCreatedSessionsRef = useRef<Set<string>>(new Set());
  // Ref mirror of activeSessionId — always current regardless of which render closure is executing.
  const activeSessionIdRef = useRef<string | null>(null);

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  async function ensureSession(): Promise<string | null> {
    // Read from the ref, not the closure — guarantees we see the latest activeSessionId
    // even if the component hasn't re-rendered since a concurrent handleCreateNewSession call.
    if (activeSessionIdRef.current) return activeSessionIdRef.current;
    if (!projectId) return null;

    // If a session creation is already in flight (from CTA or a prior ensureSession call),
    // await that result instead of creating a duplicate.
    if (sessionCreationRef.current) return sessionCreationRef.current;

    sessionCreationRef.current = (async () => {
      try {
        const res = await fetch("/api/chat-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (data.upgrade) { setSessionLimitReached(true); }
          return null;
        }
        locallyCreatedSessionsRef.current.add(data.session._id);
        activeSessionIdRef.current = data.session._id; // sync ref before state update
        setActiveSessionId(data.session._id);
        setSessionCount((c) => (c !== null ? c + 1 : c));
        const params = new URLSearchParams(searchParams.toString());
        params.delete("scan");  // ← prevent reintroducing the scan trigger
        params.set("session", data.session._id);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        return data.session._id;
      } catch (err) {
        console.error("Failed to create session:", err);
        return null;
      } finally {
        sessionCreationRef.current = null;
      }
    })();

    return sessionCreationRef.current;
  }

  const fetchSessions = useCallback(async () => {
    if (!projectId) return;
    setSessionsLoading(true);
    try {
      const res = await fetch(
        `/api/chat-sessions?projectId=${projectId}`,
        { credentials: "include" }
      );
      if (!res.ok) {
        console.error("Failed to fetch sessions:", res.status);
        return;
      }
      const data = await res.json();
      const fetched: SessionListItem[] = data.sessions ?? [];
      setSessions(fetched);
      if (data.sessionLimit !== undefined) setSessionLimit(data.sessionLimit);
      if (data.messageLimit !== undefined) setMessageLimit(data.messageLimit);
      if (data.sessionUsed !== undefined) setSessionUsed(data.sessionUsed);
      if (data.resetsAt !== undefined) setResetsAt(data.resetsAt);
      // Keep sessionCount and sessionLimitReached in sync
      setSessionCount(fetched.length);
      const limit = data.sessionLimit ?? null;
      const used = data.sessionUsed ?? fetched.length;
      setSessionLimitReached(limit !== null && used >= limit);
    } catch (err) {
      console.error("Failed to fetch sessions:", err);
    } finally {
      setSessionsLoading(false);
    }
  }, [projectId]);

  async function persistMessage(message: Message): Promise<string | null> {
    const sid = await ensureSession();
    if (!sid) return null;
    try {
      const res = await fetch(`/api/chat-sessions/${sid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "(no body)");
        console.error(`Failed to persist message: ${res.status}`, body);
        return null;
      }
    } catch (err) {
      console.error("Failed to persist message:", err);
      return null;
    }
    return sid;
  }

  async function persistMessageUpdate(
    messageIndex: number,
    dataUpdate: Record<string, any>
  ): Promise<boolean> {
    const sid = await ensureSession();
    if (!sid) return false;
    try {
      const res = await fetch(`/api/chat-sessions/${sid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageIndex, dataUpdate }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "(no body)");
        console.error(`Failed to update message: ${res.status}`, body);
        return false;
      }
      return true;
    } catch (err) {
      console.error("Failed to update message:", err);
      return false;
    }
  }

  // Load messages on mount
  useEffect(() => {
    setUptime(new Date().toLocaleTimeString());
    setMounted(true);

    fetch("/api/github/status", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setGithubConnected(!!d.connected))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const scanUrl = searchParams.get("scan");
    if (scanUrl) {
      handleInspect(decodeURIComponent(scanUrl), "manual");
      const params = new URLSearchParams(searchParams.toString());
      params.delete("scan");
      const newUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
      router.replace(newUrl);
    }
  }, [searchParams]);

  useEffect(() => {
    const sessionParam = searchParams.get("session");
    if (sessionParam && sessionParam !== activeSessionId) {
      setActiveSessionId(sessionParam);
      return;
    }
    if (!sessionParam && !activeSessionId) {
      const stored = localStorage.getItem("vira-active-session-id");
      if (stored) {
        setActiveSessionId(stored);
      }
    }
  }, [searchParams]);

  useEffect(() => {
    const promptParam = searchParams.get("prompt");
    if (promptParam) {
      setInput(promptParam);
      const params = new URLSearchParams(searchParams.toString());
      params.delete("prompt");
      const newUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
      router.replace(newUrl, { scroll: false });
    }
  }, [searchParams]);

  useEffect(() => {
    setMessageLimitServerBlock(false);
    setSendError(null);
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    if (locallyCreatedSessionsRef.current.has(activeSessionId)) {
      // We created this session ourselves — local messages state is already correct
      return;
    }
    setSessionLoading(true);
    fetch(`/api/chat-sessions/${activeSessionId}`)
      .then(async (r) => {
        if (r.status === 404) {
          localStorage.removeItem("vira-active-session-id");
          setActiveSessionId(null);
          setMessages([]);
          return null;
        }
        if (!r.ok) {
          throw new Error(`Session load failed with status ${r.status}`);
        }
        return r.json();
      })
      .then((data) => {
        if (data?.session) setMessages(data.session.messages || []);
      })
      .catch((err) => console.error("Session load error:", err))
      .finally(() => setSessionLoading(false));
  }, [activeSessionId]);

  useEffect(() => {
    if (activeSessionId) {
      localStorage.setItem("vira-active-session-id", activeSessionId);
    } else {
      localStorage.removeItem("vira-active-session-id");
    }
  }, [activeSessionId]);

  // Keep ref in sync with state so closure-independent reads always see the latest value.
  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    if (projectId) fetchSessions();
  }, [projectId, fetchSessions]);

  useEffect(() => {
    if (sessionsListOpen) fetchSessions();
  }, [sessionsListOpen, fetchSessions]);

  // Refresh active session messages when the tab regains focus — handles cross-tab edits.
  useEffect(() => {
    if (!activeSessionId) return;

    const refreshActiveSession = async () => {
      if (isLoading) return; // don't clobber an in-flight stream
      try {
        const res = await fetch(`/api/chat-sessions/${activeSessionId}`, {
          credentials: "include",
        });
        if (!res.ok) return;
        const data = await res.json();
        const fresh: Message[] = data.session?.messages ?? [];
        setMessages((prev) => {
          if (prev.length !== fresh.length) return fresh;
          return prev;
        });
      } catch {
        // Fail silently — this is a best-effort refresh.
      }
    };

    const onFocus = () => refreshActiveSession();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshActiveSession();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeSessionId, isLoading]);

  // Create / revoke object URL for image attachment preview
  useEffect(() => {
    if (!imageAttachment) { setImagePreviewUrl(null); return; }
    const url = URL.createObjectURL(imageAttachment);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageAttachment]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-grow textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  // Close menus on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) setShowPlusMenu(false);
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) setShowMoreMenu(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  async function fetchProjectMeta(pid: string): Promise<{ name: string; tokenCount: number }> {
    const [projRes, rulesRes] = await Promise.all([
      fetch("/api/projects", { credentials: "include" }),
      fetch(`/api/rules?projectId=${pid}`, { credentials: "include" }),
    ]);
    const projects = projRes.ok ? await projRes.json() : [];
    const rules = rulesRes.ok ? await rulesRes.json() : [];
    const project = projects.find((p: any) => p._id === pid);
    return { name: project?.name ?? "Unknown Project", tokenCount: Array.isArray(rules) ? rules.length : 0 };
  }

  useEffect(() => {
    if (!projectId) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      fetchProjectMeta(projectId).then(() => {});
      return;
    }
    // Project switched — discard stale session state so the next
    // message doesn't send a session ID that belongs to the old project.
    setActiveSessionId(null);
    setMessages([]);
    const params = new URLSearchParams(searchParams.toString());
    if (params.has("session")) {
      params.delete("session");
      const qs = params.toString();
      router.replace(`${pathname}${qs ? "?" + qs : ""}`, { scroll: false });
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    setSessionLimitReached(false);
    fetch(`/api/chat-sessions?projectId=${projectId}&countOnly=true`)
      .then((r) => r.json())
      .then((data) => {
        const count = typeof data.count === "number" ? data.count : null;
        const limit = data.limit !== undefined ? data.limit : null;
        if (count !== null) setSessionCount(count);
        if (data.limit !== undefined) setSessionLimit(limit);
        if (data.used !== undefined) setSessionUsed(data.used);
        if (data.resetsAt !== undefined) setResetsAt(data.resetsAt);
        const used = typeof data.used === "number" ? data.used : count;
        setSessionLimitReached(limit !== null && used !== null && used >= limit);
      })
      .catch(() => {});
  }, [projectId]);

  async function clearHistory() {
    if (activeSessionId) {
      try {
        await fetch(`/api/chat-sessions/${activeSessionId}`, { method: "DELETE" });
      } catch (err) {
        console.error("Failed to archive session:", err);
      }
    }
    setMessages([]);
    setActiveSessionId(null);
    setSessionCount((c) => (c !== null && c > 0 ? c - 1 : c));
    setSessionLimitReached(false);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("session");
    const newUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
    router.replace(newUrl, { scroll: false });
  }

  async function handleCreateNewSession(): Promise<string | null> {
    if (!projectId || sessionLimitReached) return null;

    // If a creation is already in flight (from ensureSession or a prior CTA click),
    // wait for that result — no duplicate session.
    if (sessionCreationRef.current) return sessionCreationRef.current;

    setIsCreatingSession(true);

    sessionCreationRef.current = (async () => {
      try {
        const res = await fetch("/api/chat-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId }),
          credentials: "include",
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({})) as any;
          if (err.upgrade) setSessionLimitReached(true);
          console.error("Failed to create session:", res.status, err);
          return null;
        }
        const data = await res.json();
        const newSessionId = data.session._id as string;
        locallyCreatedSessionsRef.current.add(newSessionId);
        activeSessionIdRef.current = newSessionId; // sync ref before state update
        setActiveSessionId(newSessionId);
        setMessages([]);
        setMessageLimitServerBlock(false);
        setSendError(null);
        setSessionsListOpen(false);
        const params = new URLSearchParams(searchParams.toString());
        params.set("session", newSessionId);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        await fetchSessions();
        return newSessionId;
      } catch (err) {
        console.error("Failed to create session:", err);
        return null;
      } finally {
        sessionCreationRef.current = null;
        setIsCreatingSession(false);
      }
    })();

    return sessionCreationRef.current;
  }

  async function handleSelectSession(sessionId: string) {
    if (sessionId === activeSessionId) {
      setSessionsListOpen(false);
      return;
    }
    // Clear messages immediately so the chat area blanks while the new session loads.
    // The activeSessionId useEffect will populate messages once the fetch completes.
    setMessages([]);
    setMessageLimitServerBlock(false);
    setSendError(null);
    setActiveSessionId(sessionId);
    setSessionsListOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    params.set("session", sessionId);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  async function handleSaveRename(sessionId: string, newTitle: string) {
    const trimmed = newTitle.trim();
    if (!trimmed || trimmed.length > 100) {
      setRenamingSessionId(null);
      setRenameValue("");
      return;
    }
    try {
      const res = await fetch(`/api/chat-sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
        credentials: "include",
      });
      if (!res.ok) {
        console.error("Failed to rename session:", res.status);
      } else {
        await fetchSessions();
      }
    } catch (err) {
      console.error("Failed to rename session:", err);
    } finally {
      setRenamingSessionId(null);
      setRenameValue("");
    }
  }

  async function handleDeleteSession(sessionId: string) {
    try {
      const res = await fetch(`/api/chat-sessions/${sessionId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) return;
      if (sessionId === activeSessionId) {
        setActiveSessionId(null);
        setMessages([]);
        setMessageLimitServerBlock(false);
        setSendError(null);
        const params = new URLSearchParams(searchParams.toString());
        params.delete("session");
        const newUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
        router.replace(newUrl, { scroll: false });
      }
      await fetchSessions();
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  }

  async function handleUpgrade() {
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: "pro" }) });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch (err) { console.error("Upgrade failed:", err); }
  }

  async function sendMessage(content: string) {
    const userMsg: Message = { role: "user", content };
    const sid = await persistMessage(userMsg);
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "" }]);
    setInput("");
    setIsLoading(true);
    try {
      setSendError(null);
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: sanitiseMessages([...messages, userMsg]),
          projectId,
          sessionId: sid,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({} as any));

        if (res.status === 403 && body?.error === "MESSAGE_LIMIT_REACHED") {
          setMessages((prev) => prev.slice(0, -1));
          setMessageLimitServerBlock(true);
          setInput(content);
          setIsLoading(false);
          return;
        }

        console.error("[counsel] sendMessage: non-OK response", res.status, body);
        setMessages((prev) => prev.slice(0, -1));
        setInput(content);
        setSendError("Couldn't send that message. Please try again.");
        setIsLoading(false);
        return;
      }
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";
      if (!reader) throw new Error("No response body");
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullContent += decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { ...updated[updated.length - 1], content: fullContent };
          return updated;
        });
      }
      try {
        const ch = new BroadcastChannel("vira-memory");
        ch.postMessage({ type: "memory-changed" });
        ch.close();
      } catch {}
      await persistMessage({ role: "assistant", content: fullContent });
    } catch (err: any) {
      console.error("[counsel] sendMessage error:", err);
      setMessages((prev) => prev.slice(0, -1));
      setInput(content);
      setSendError("Couldn't send that message. Please try again.");
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function sendImageMessage(file: File, textInput: string) {
    if (!projectId) {
      setMessages((prev) => [...prev, { role: "assistant", content: "⚠ No project selected. Please select a project first." }]);
      return;
    }
    const text = textInput.trim() || "Check this asset against my brand rules.";
    const objectUrl = URL.createObjectURL(file);
    const displayMsg: Message = { role: "user", content: text, imageUrl: objectUrl };
    setMessages((prev) => [...prev, displayMsg, { role: "assistant", content: "" }]);
    setInput("");
    setImageAttachment(null);
    setIsLoading(true);
    try {
      const base64 = await fileToBase64(file);
      const apiUserMsg = {
        role: "user" as const,
        content: [
          { type: "image" as const, source: { type: "base64" as const, media_type: file.type, data: base64 } },
          { type: "text" as const, text },
        ],
      };
      setSendError(null);
      const prevApiMessages = sanitiseMessages(messages);
      const sid = await ensureSession();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...prevApiMessages, apiUserMsg],
          projectId,
          sessionId: sid,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({} as any));

        if (res.status === 403 && body?.error === "MESSAGE_LIMIT_REACHED") {
          setMessages((prev) => prev.slice(0, -1));
          setMessageLimitServerBlock(true);
          setImageAttachment(file);
          setInput(textInput);
          setIsLoading(false);
          return;
        }

        console.error("[counsel] sendImageMessage: non-OK response", res.status, body);
        setMessages((prev) => prev.slice(0, -1));
        setImageAttachment(file);
        setInput(textInput);
        setSendError("Couldn't send that message. Please try again.");
        setIsLoading(false);
        return;
      }
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";
      if (!reader) throw new Error("No response body");
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullContent += decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { ...updated[updated.length - 1], content: fullContent };
          return updated;
        });
      }
    } catch (err: any) {
      console.error("[counsel] sendImageMessage error:", err);
      setMessages((prev) => prev.slice(0, -1));
      setImageAttachment(file);
      setInput(textInput);
      setSendError("Couldn't send that message. Please try again.");
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  function handleInput() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }

  async function handleModeSubmit() {
    if (isLoading || isCreatingSession) return;
    if (imageAttachment) {
      await sendImageMessage(imageAttachment, input);
      return;
    }
    const val = input.trim();
    if (!val) return;
    if (inputMode === "url") {
      setInputMode("chat");
      await handleInspect(val);
    } else if (inputMode === "code") {
      setInputMode("chat");
      setInput("");
      if (inputRef.current) inputRef.current.style.height = "auto";
      await handleAuditSubmit(val);
    } else {
      await sendMessage(val);
    }
  }

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    await handleModeSubmit();
  }

  async function classifyViolations(results: any[], pid: string): Promise<Map<string, any>> {
    const violations = results
      .filter((r) => r.status === "fail" && r.foundValue && r.tokenVar)
      .map((r) => ({ name: r.rule, foundValue: r.foundValue, expectedValue: `var(${r.tokenVar})`, file: "Counsel", line: 0 }));
    if (violations.length === 0) return new Map();
    try {
      const res = await fetch("/api/audit/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ violations, projectId: pid }),
      });
      if (!res.ok) return new Map();
      const data = await res.json();
      return new Map((data.classified ?? []).map((c: any) => [c.name, c]));
    } catch { return new Map(); }
  }

  async function handleAuditSubmit(code: string) {
    if (!projectId) {
      setMessages((prev) => [...prev, { role: "assistant", content: "⚠ No project selected. Please select a project first." }]);
      return;
    }
    const userMsg: Message = { role: "user", content: `/code\n\`\`\`\n${code.slice(0, 150)}${code.length > 150 ? "..." : ""}\n\`\`\`` };
    await persistMessage(userMsg);
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "⚙ Running Watch against Memory rules..." }]);
    setIsLoading(true);
    try {
      const result = await auditCode(code, projectId, "Counsel", "counsel");
      const batchId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const auditData: AuditReportData = { score: result.score, passed: result.passed, total: result.total, failed: result.failed, categories: result.categories, classifiedMap: [], source: "Code Sandbox", sourceCode: code, latitudeInfo: result.latitudeInfo, batchId, auditHistoryId: result.auditHistoryId };
      const scanSummaryMsg: Message = {
        role: "assistant",
        type: "scan-summary" as const,
        content: "",
        scanSummary: {
          url: auditData.source ?? "Code Sandbox",
          score: auditData.score,
          violations: auditData.failed,
          scanId: auditData.auditHistoryId,
        },
      };
      const hiddenContextMsg: Message = { role: "assistant", content: buildAuditContextText(auditData), hidden: true };
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = scanSummaryMsg;
        return [...updated, hiddenContextMsg];
      });
      await persistMessage(scanSummaryMsg);
      await persistMessage(hiddenContextMsg);
      if (result.failed > 0 && result.auditHistoryId) {
        classifyViolations(result.results, projectId)
          .then((classifiedMap) => {
            if (classifiedMap.size === 0) return;
            patchAuditViolationClassifications(result.auditHistoryId!, Array.from(classifiedMap.values())).catch(console.error);
          });
      }
    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { ...updated[updated.length - 1], content: `⚠ Watch failed: ${err.message}\n\nEnsure your Memory has active rules and try again.` };
        return updated;
      });
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  async function handleInspect(url: string, source: "watch" | "counsel" | "manual" = "counsel") {
    const userMsg: Message = { role: "user", content: `/scan ${url}` };
    await persistMessage(userMsg);
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "🔍 Inspecting live URL..." }]);
    setInput("");
    setIsLoading(true);
    try {
      if (!projectId) throw new Error("No project selected — please select a project first.");
      const result = await auditUrl(url, projectId, source);
      const batchId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const auditData: AuditReportData = { score: result.score, passed: result.passed, total: result.total, failed: result.failed, categories: result.categories, classifiedMap: [], source: url, latitudeInfo: result.latitudeInfo, batchId, auditHistoryId: result.auditHistoryId };
      const scanSummaryMsg: Message = {
        role: "assistant",
        type: "scan-summary" as const,
        content: "",
        scanSummary: {
          url: auditData.source ?? url,
          score: auditData.score,
          violations: auditData.failed,
          scanId: auditData.auditHistoryId,
        },
      };
      const hiddenContextMsg: Message = { role: "assistant", content: buildAuditContextText(auditData), hidden: true };
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = scanSummaryMsg;
        return [...updated, hiddenContextMsg];
      });
      await persistMessage(scanSummaryMsg);
      await persistMessage(hiddenContextMsg);
      if (result.failed > 0 && result.auditHistoryId) {
        classifyViolations(result.results, projectId)
          .then((classifiedMap) => {
            if (classifiedMap.size === 0) return;
            patchAuditViolationClassifications(result.auditHistoryId!, Array.from(classifiedMap.values())).catch(console.error);
          });
      }
    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { ...updated[updated.length - 1], content: `⚠ Inspection failed: ${err.message}\n\nEnsure the URL is publicly accessible and try again.` };
        return updated;
      });
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  function handleOpenPR(data: FixPreviewData) {
    setPendingPRData(data);
    setPrResultUrl(null);
    setShowPRModal(true);
  }

  async function submitPR() {
    if (!pendingPRData || !prRepoUrl.trim() || !prFilePath.trim() || !projectId) return;
    setPrLoading(true);
    try {
      const res = await fetch("/api/github/pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ fixes: pendingPRData.fixes.map((f) => ({ violation: f.violation, linesChanged: f.linesChanged })), fixedCode: pendingPRData.fixedCode, filePath: prFilePath.trim(), repoUrl: prRepoUrl.trim(), projectId, suggestedFixId: pendingPRData.suggestedFixId }),
      });
      if (!res.ok) { const body = await res.json().catch(() => ({})); throw new Error(body.error ?? "PR creation failed"); }
      const { prUrl } = await res.json();
      setPrResultUrl(prUrl);
      setMessages((prev) => [...prev, { role: "assistant", content: `PR opened: ${prUrl}` }]);
    } catch (err: any) {
      setMessages((prev) => [...prev, { role: "assistant", content: `⚠ PR creation failed: ${err.message}` }]);
      setShowPRModal(false);
    } finally {
      setPrLoading(false);
    }
  }

  const firstName =
    user?.firstName ??
    user?.primaryEmailAddress?.emailAddress?.split("@")[0] ??
    "there";
  const userMessageCount = messages.filter((m) => m.role === "user").length;
  const assistantTurnCount = messages.filter(
    (m) => m.role === "assistant" && !m.hidden && !m.type
  ).length;
  const messageLimitReached =
    messageLimitServerBlock || (messageLimit !== null && assistantTurnCount >= messageLimit);
  const messageSoftWarnThreshold = messageLimit !== null ? Math.max(messageLimit - 3, 0) : null;
  const messageLimitSoftWarn =
    messageSoftWarnThreshold !== null &&
    assistantTurnCount >= messageSoftWarnThreshold &&
    !messageLimitReached;
  const messagesRemaining = messageLimit !== null ? Math.max(0, messageLimit - assistantTurnCount) : 0;
  const sessionLimitSoftWarn =
    sessionLimit !== null &&
    (sessionUsed ?? sessionCount) === sessionLimit - 1 &&
    !sessionLimitReached;

  const resetsDate = resetsAt
    ? new Date(resetsAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : "next month";

  // Priority cascade for the single active limit banner. Hard blocks
  // outrank soft warns. Mixed states (one hard + one soft) get
  // combined copy so the user is informed about the secondary limit
  // before they act on the primary one.
  const limitBanner = ((): { variant: "hard" | "soft"; text: string } | null => {
    if (messageLimitReached && sessionLimitReached) {
      return {
        variant: "hard",
        text: `You've hit both limits — ${messageLimit} messages in this chat and ${sessionLimit} conversations this month. Upgrade to Pro for unlimited.`,
      };
    }
    if (messageLimitReached && sessionLimitSoftWarn) {
      return {
        variant: "hard",
        text: `You've reached ${messageLimit} messages in this chat. Start a new chat to continue — one conversation left this month — or upgrade for unlimited.`,
      };
    }
    if (messageLimitReached) {
      return {
        variant: "hard",
        text: `You've reached ${messageLimit} messages in this chat. Start a new chat to continue, or upgrade for unlimited.`,
      };
    }
    if (sessionLimitReached && messageLimitSoftWarn) {
      return {
        variant: "hard",
        text: `You've used all ${sessionLimit} conversations this month, and this chat has ${messagesRemaining} message${messagesRemaining === 1 ? "" : "s"} left. Resets ${resetsDate}, or upgrade for unlimited.`,
      };
    }
    if (sessionLimitReached) {
      return {
        variant: "hard",
        text: `You've used all ${sessionLimit} conversations this month. Resets ${resetsDate}, or upgrade for unlimited.`,
      };
    }
    if (messageLimitSoftWarn && sessionLimitSoftWarn) {
      return {
        variant: "soft",
        text: `Heads up — ${messagesRemaining} message${messagesRemaining === 1 ? "" : "s"} left in this chat, and you've used ${sessionUsed ?? sessionCount} of ${sessionLimit} conversations this month.`,
      };
    }
    if (messageLimitSoftWarn) {
      return {
        variant: "soft",
        text: `Heads up — ${messagesRemaining} message${messagesRemaining === 1 ? "" : "s"} left in this chat. After that you'll need to start a new one to keep talking.`,
      };
    }
    if (sessionLimitSoftWarn) {
      return {
        variant: "soft",
        text: `Heads up — last conversation this month. Resets ${resetsDate}, or upgrade for unlimited.`,
      };
    }
    return null;
  })();

  // Dropdown menu style shared
  const dropdownStyle: React.CSSProperties = {
    position: "absolute",
    background: "var(--ui-fill-1)",
    border: "1px solid var(--ui-border)",
    borderRadius: 8,
    padding: 4,
    zIndex: 20,
    minWidth: 160,
    boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
  };

  const dropdownItemStyle: React.CSSProperties = {
    display: "block",
    width: "100%",
    padding: "8px 12px",
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-secondary)",
    color: "var(--ui-text-1)",
    borderRadius: 6,
    background: "transparent",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
  };

  return (
    <>
      <div style={{ position: "relative", display: "flex", flexDirection: "column", width: "100%", height: "100%", minHeight: 0, overflow: "hidden" }}>

        {/* Sessions list drawer — full-panel overlay */}
        {sessionsListOpen && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "var(--ui-fill-1)",
              zIndex: 10,
              display: "flex",
              flexDirection: "column",
              animation: "slideInLeft 200ms ease-out",
            }}
          >
            {/* Drawer header */}
            <div style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--0-5)",
              padding: "var(--1) var(--1-25)",
              borderBottom: "1px solid var(--ui-border)",
              flexShrink: 0,
              borderTopLeftRadius: "var(--card-radius-metric)",
              borderTopRightRadius: "var(--card-radius-metric)",
            }}>
              <button
                type="button"
                onClick={() => setSessionsListOpen(false)}
                aria-label="Close history"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--ui-text-2)",
                  padding: "var(--0-5)",
                  borderRadius: "var(--radius-sm)",
                  flexShrink: 0,
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-3)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
              >
                <span
                  className="material-symbols-rounded"
                  style={{ fontVariationSettings: "'FILL' 0", fontSize: "var(--text-body)" }}
                >
                  arrow_back
                </span>
              </button>
              <h2 style={{
                margin: 0,
                flex: 1,
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-section)",
                fontWeight: 500,
                color: "var(--ui-text-1)",
              }}>
                Chats
              </h2>
              <button
                type="button"
                onClick={() => handleCreateNewSession()}
                disabled={sessionLimitReached}
                aria-label="New chat"
                title={sessionLimitReached ? "Session limit reached for this project" : "New chat"}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "var(--0-25)",
                  background: sessionLimitReached ? "var(--ui-fill-2)" : "var(--ui-fill-3)",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--0-25) var(--0-75)",
                  cursor: sessionLimitReached ? "not-allowed" : "pointer",
                  opacity: sessionLimitReached ? 0.5 : 1,
                  color: "var(--ui-text-1)",
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                }}
              >
                <span
                  className="material-symbols-rounded"
                  style={{ fontVariationSettings: "'FILL' 0", fontSize: "var(--text-body)" }}
                >
                  add
                </span>
                New chat
              </button>
            </div>

            {/* Session count + limit */}
            {sessionLimit !== null && (
              <div style={{
                padding: "var(--0-5) var(--1-25)",
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                color: "var(--ui-text-2)",
                borderBottom: "1px solid var(--ui-border)",
                flexShrink: 0,
              }}>
                {sessionUsed ?? sessions.length} of {sessionLimit} conversations this month
              </div>
            )}

            {/* Session list */}
            <div style={{ flex: 1, overflowY: "auto", padding: "var(--0-5)" }}>
              {sessionsLoading ? (
                <div style={{
                  padding: "var(--card-padding)",
                  textAlign: "center",
                  color: "var(--ui-text-2)",
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                }}>
                  Loading…
                </div>
              ) : sessions.length === 0 ? (
                <div style={{
                  padding: "var(--card-padding)",
                  textAlign: "center",
                  color: "var(--ui-text-2)",
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                }}>
                  No chats yet. Start one to begin.
                </div>
              ) : (
                sessions.map((session) => (
                  <SessionListRow
                    key={session._id}
                    session={session}
                    isActive={session._id === activeSessionId}
                    isRenaming={renamingSessionId === session._id}
                    renameValue={renameValue}
                    onSelect={() => handleSelectSession(session._id)}
                    onStartRename={() => {
                      setRenamingSessionId(session._id);
                      setRenameValue(session.title || "");
                    }}
                    onCancelRename={() => {
                      setRenamingSessionId(null);
                      setRenameValue("");
                    }}
                    onSaveRename={() => handleSaveRename(session._id, renameValue)}
                    onChangeRename={setRenameValue}
                    onDelete={() => setConfirmDeleteSessionId(session._id)}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {/* Header */}
        <div style={{
          width: "100%",
          padding: "var(--1) var(--1-25)",
          borderBottom: "1px solid var(--ui-border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
          borderTopLeftRadius: "var(--card-radius-metric)",
          borderTopRightRadius: "var(--card-radius-metric)",
        }}>
          <h1 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-page-title)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
            Counsel
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)" }}>
            <button
              type="button"
              onClick={() => setSessionsListOpen(true)}
              aria-label="Chat history"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                background: "var(--ui-fill-2)",
                border: "1px solid var(--ui-border)",
                borderRadius: "var(--radius-md)",
                width: "var(--icon-button-size)",
                height: "var(--icon-button-size)",
                cursor: "pointer",
                color: "var(--ui-text-2)",
                flexShrink: 0,
              }}
            >
              <span
                className="material-symbols-rounded"
                style={{ fontVariationSettings: "'FILL' 0", fontSize: "var(--text-body)" }}
              >
                forum
              </span>
            </button>
            <button
              onClick={togglePanel}
              title="Collapse panel (⌘\)"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                background: "var(--ui-fill-2)",
                border: "1px solid var(--ui-border)",
                borderRadius: "var(--radius-md)",
                width: "var(--icon-button-size)",
                height: "var(--icon-button-size)",
                cursor: "pointer",
                color: "var(--ui-text-2)",
                flexShrink: 0,
              }}
            >
              <Icon name="chevron_right" size={16} />
            </button>
          </div>
        </div>

        {/* 650px column */}
        <div style={{ width: "100%", flex: "1 0 0", display: "flex", flexDirection: "column", minHeight: 0 }}>

          {/* Messages area */}
          <div style={{
            flex: 1,
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            justifyContent: messages.length === 0 ? "center" : "flex-start",
            alignItems: "center",
            padding: "var(--1-5) var(--1-25)",
            minHeight: 0,
          }}>
            {messages.length === 0 ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
                <img src="/vira-mark.svg" width={24} height={30} alt="Vira" />
                {activeSessionId ? (
                  // Session exists but no messages yet — prompt the user to start typing
                  <p style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-secondary)",
                    color: "var(--ui-text-2)",
                    textAlign: "center",
                    margin: 0,
                  }}>
                    Ready when you are. What are you working on?
                  </p>
                ) : (
                  // No active session — show explicit CTA
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        handleCreateNewSession().then(() => {
                          setTimeout(() => inputRef.current?.focus(), 0);
                        });
                      }}
                      disabled={sessionLimitReached}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "var(--0-5)",
                        background: "var(--ui-fill-3)",
                        border: "1px solid var(--ui-border)",
                        borderRadius: "var(--radius-pill)",
                        padding: "var(--0-5) var(--1)",
                        cursor: sessionLimitReached ? "not-allowed" : "pointer",
                        opacity: sessionLimitReached ? 0.5 : 1,
                        color: "var(--ui-text-1)",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                      }}
                    >
                      <span
                        className="material-symbols-rounded"
                        style={{ fontVariationSettings: "'FILL' 0", fontSize: "var(--text-body)" }}
                      >
                        add
                      </span>
                      Start a new chat
                    </button>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--0-5)", justifyContent: "center" }}>
                      {SUGGESTED_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => { if (!isCreatingSession) sendMessage(prompt); }}
                          style={{
                            fontFamily: "var(--font-jakarta)",
                            fontSize: "var(--text-small)",
                            color: "var(--ui-text-1)",
                            background: "var(--ui-fill-2)",
                            border: "1px solid var(--ui-border)",
                            borderRadius: "var(--radius-pill)",
                            padding: "var(--0-25) var(--1)",
                            cursor: "pointer",
                          }}
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div style={{ width: "100%", maxWidth: "var(--chat-content-max)", display: "flex", flexDirection: "column", gap: "var(--block-gap)" }}>
                {messages.map((m, i) => {
                  if (m.hidden) return null;

                  if (m.type === "project-switch") {
                    return <ProjectSwitchDivider key={i} content={m.content} />;
                  }

                  if (m.role === "user") {
                    const inspectMatch = m.content.match(/^\/inspect\s+(.+)$/);
                    const codeMatch = m.content.match(/^\/code\n/);
                    if (inspectMatch || codeMatch) {
                      return (
                        <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{
                            background: "#9ED7BA",
                            color: "var(--ui-text-1)",
                            borderRadius: 4,
                            padding: "2px 8px",
                            fontFamily: "var(--font-jetbrains)",
                            fontSize: "var(--text-secondary)",
                            flexShrink: 0,
                          }}>
                            {inspectMatch ? "/inspect" : "/code"}
                          </span>
                          <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-1)" }}>
                            {inspectMatch ? inspectMatch[1] : "code snippet"}
                          </span>
                        </div>
                      );
                    }

                    return (
                      <div key={i} style={{ display: "flex", justifyContent: "flex-end" }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6, maxWidth: "80%" }}>
                          {m.imageUrl && (
                            <img
                              src={m.imageUrl}
                              alt="attached"
                              style={{ maxWidth: 200, maxHeight: 200, borderRadius: 10, objectFit: "contain", border: "1px solid var(--ui-border)" }}
                            />
                          )}
                          {m.content && (
                            <div style={{
                              background: "var(--ui-fill-4)",
                              borderRadius: "16px 16px 4px 16px",
                              padding: "12px 16px",
                              fontFamily: "var(--font-jakarta)",
                              fontSize: "var(--text-secondary)",
                              color: "var(--ui-text-1)",
                              whiteSpace: "pre-wrap",
                              lineHeight: "var(--line-height-prose)",
                            }}>
                              {m.content}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  if (m.role === "assistant" && m.content === "" && isLoading && !m.type) {
                    return (
                      <div key={i} style={{ display: "flex", justifyContent: "flex-start" }}>
                        <ViraThinking />
                      </div>
                    );
                  }

                  return (
                    <div key={i} style={{ display: "flex", justifyContent: "flex-start" }}>
                      <div style={{ width: "100%" }}>
                        {m.type === "scan-summary" && m.scanSummary ? (
                          <ScanSummaryCard
                            url={m.scanSummary.url}
                            score={m.scanSummary.score}
                            violations={m.scanSummary.violations}
                            scanId={m.scanSummary.scanId}
                          />
                        ) : m.type === "audit-report" && m.data ? (
                          <ScanSummaryCard
                            url={m.data.source ?? "Unknown"}
                            score={m.data.score}
                            violations={m.data.failed}
                            scanId={m.data.auditHistoryId}
                          />
                        ) : m.type === "fix-preview" && m.fixData ? (
                          <div style={{ padding: 16, borderRadius: 16, border: "1px solid var(--ui-border)", background: "var(--ui-fill-2)" }}>
                            <FixPreviewMessage fixData={m.fixData} onOpenPR={handleOpenPR} githubConnected={githubConnected} />
                          </div>
                        ) : (
                          <div style={{
                            fontFamily: "var(--font-lora)",
                            fontSize: "var(--text-secondary)",
                            lineHeight: "var(--line-height-prose)",
                            color: "var(--ui-text-1)",
                          }}>
                            <ViraMessage content={m.content} />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Active limit banner — consolidated priority cascade */}
          {limitBanner && (
            <div style={{
              margin: "0 var(--1-25) var(--1)",
              padding: "var(--0-75) var(--0-875)",
              borderRadius: "var(--radius-md)",
              border: limitBanner.variant === "hard"
                ? "0.5px solid color-mix(in srgb, var(--color-vira-primary-500) 30%, transparent)"
                : "0.5px solid var(--ui-border)",
              background: limitBanner.variant === "hard"
                ? "color-mix(in srgb, var(--color-vira-primary-500) 8%, transparent)"
                : "var(--ui-fill-2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: limitBanner.variant === "hard" ? "var(--0-75)" : "var(--0-5)",
              flexShrink: 0,
            }}>
              <span style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                color: limitBanner.variant === "hard" ? "var(--ui-text-1)" : "var(--ui-text-2)",
                flex: limitBanner.variant === "hard" ? 1 : undefined,
              }}>
                {limitBanner.text}
              </span>
              {limitBanner.variant === "hard" ? (
                <div style={{ flexShrink: 0, whiteSpace: "nowrap" }}>
                  <Button variant="primary" onClick={handleUpgrade}>
                    Upgrade to Pro
                  </Button>
                </div>
              ) : (
                <button onClick={handleUpgrade} style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  color: "var(--color-vira-primary-500)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                  whiteSpace: "nowrap",
                }}>
                  Upgrade for unlimited
                </button>
              )}
            </div>
          )}

          {/* Send error — transient, dismissible */}
          {sendError && (
            <div style={{
              margin: "0 var(--1-25) var(--1)",
              padding: "var(--0-75) var(--0-875)",
              border: "0.5px solid var(--ui-border)",
              borderRadius: "var(--radius-md)",
              background: "var(--ui-fill-2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "var(--0-5)",
              flexShrink: 0,
            }}>
              <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
                {sendError}
              </span>
              <button onClick={() => setSendError(null)} style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", background: "none", border: "none", cursor: "pointer", padding: 0, whiteSpace: "nowrap" }}>
                Dismiss
              </button>
            </div>
          )}

          {/* Bottom input */}
          <div style={{ flexShrink: 0, padding: "0 var(--1-25) var(--1-5) var(--1-25)", width: "100%", maxWidth: "var(--chat-content-max)", alignSelf: "center" }}>
            <div style={{
              border: "1px solid var(--ui-border)",
              borderRadius: 16,
              background: "var(--ui-fill-2)",
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}>
              {/* Image attachment chip */}
              {imageAttachment && imagePreviewUrl && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <img
                    src={imagePreviewUrl}
                    alt="attachment preview"
                    style={{ width: 36, height: 36, borderRadius: 6, objectFit: "cover", border: "1px solid var(--ui-border)", flexShrink: 0 }}
                  />
                  <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {imageAttachment.name}
                  </span>
                  <IconButton icon="close" size="sm" onClick={() => setImageAttachment(null)} />
                </div>
              )}

              {/* Mode pill */}
              {inputMode !== "chat" && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{
                    background: "#9ED7BA",
                    borderRadius: 4,
                    padding: "2px 8px",
                    fontFamily: "var(--font-jetbrains)",
                    fontSize: "var(--text-small)",
                    color: "var(--ui-text-1)",
                  }}>
                    {inputMode === "url" ? "/inspect" : "/code"}
                  </span>
                  <IconButton icon="close" size="sm" onClick={() => setInputMode("chat")} />
                </div>
              )}

              {/* Textarea */}
              <textarea
                ref={inputRef}
                value={input}
                rows={1}
                disabled={messageLimitReached || isCreatingSession}
                onChange={(e) => { setInput(e.target.value); if (sendError) setSendError(null); }}
                onInput={handleInput}
                onKeyDown={(e) => {
                  if (messageLimitReached || isCreatingSession) return;
                  if (e.key === "Escape") { e.preventDefault(); setInputMode("chat"); return; }
                  if (inputMode === "code") {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); handleModeSubmit(); }
                  } else {
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleModeSubmit(); }
                  }
                }}
                placeholder={
                  messageLimitReached
                    ? "Message limit reached — start a new chat to continue"
                    : isCreatingSession
                    ? "Starting a new chat…"
                    : inputMode === "url"
                    ? "https://"
                    : inputMode === "code"
                    ? "// Paste CSS, Tailwind classes, or component code..."
                    : "Write a message..."
                }
                autoComplete="off"
                style={{
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  fontFamily: inputMode === "code" ? "var(--font-jetbrains)" : "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  color: "var(--ui-text-1)",
                  resize: "none",
                  width: "100%",
                  height: "auto",
                  minHeight: inputMode === "code" ? 120 : 52,
                  maxHeight: 200,
                  overflowY: "auto",
                  lineHeight: "var(--line-height-prose)",
                }}
              />

              {/* Toolbar */}
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>

                {/* Scan button — left */}
                <div ref={moreMenuRef} style={{ position: "relative" }}>
                  <button
                    style={{
                      background: "var(--ui-fill-4)",
                      border: "none",
                      borderRadius: 10,
                      padding: "10px 16px",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                    onClick={() => { setShowMoreMenu((v) => !v); setShowPlusMenu(false); }}
                  >
                    <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>
                      Scan
                    </span>
                    <span style={{ color: "var(--ui-text-2)", display: "flex" }}>
                      <Icon name="more_horiz" size={20} />
                    </span>
                  </button>

                  {showMoreMenu && (
                    <div style={{ ...dropdownStyle, bottom: "calc(100% + 4px)", left: 0 }}>
                      <button
                        title="Image upload — coming soon"
                        style={{ ...dropdownItemStyle, opacity: 0.4, pointerEvents: "none", cursor: "not-allowed", display: "flex", alignItems: "center", justifyContent: "space-between" }}
                      >
                        Image
                        <span style={{ fontSize: "var(--text-micro)", fontFamily: "var(--font-jakarta)", color: "var(--ui-text-2)", background: "var(--ui-fill-3)", borderRadius: 4, padding: "1px 5px" }}>Soon</span>
                      </button>
                      <button style={{ ...dropdownItemStyle, opacity: 0.4, pointerEvents: "none", cursor: "default", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        Copy
                        <span style={{ fontSize: "var(--text-micro)", fontFamily: "var(--font-jakarta)", color: "var(--ui-text-2)", background: "var(--ui-fill-3)", borderRadius: 4, padding: "1px 5px" }}>Soon</span>
                      </button>
                      <button
                        onClick={() => { setInputMode("code"); setShowMoreMenu(false); setTimeout(() => inputRef.current?.focus(), 0); }}
                        style={{ ...dropdownItemStyle }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                      >
                        Paste code
                      </button>
                      <button
                        onClick={() => { setInputMode("url"); setShowMoreMenu(false); setTimeout(() => inputRef.current?.focus(), 0); }}
                        style={{ ...dropdownItemStyle }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                      >
                        URL
                      </button>
                    </div>
                  )}
                </div>

                {/* Spacer */}
                <div style={{ flex: 1 }} />

                {/* Send button */}
                {(input.trim() || imageAttachment) && (
                  <button
                    onClick={(e) => handleSubmit(e)}
                    disabled={isLoading || messageLimitReached}
                    style={{
                      background: "transparent",
                      border: "none",
                      cursor: messageLimitReached ? "not-allowed" : "pointer",
                      padding: "8px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--primary-500)",
                      opacity: (isLoading || messageLimitReached) ? 0.4 : 1,
                      transition: "opacity 150ms ease",
                    }}
                  >
                    <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                  </button>
                )}

                {/* + button — right */}
                <div ref={plusMenuRef} style={{ position: "relative" }}>
                  <button
                    onClick={() => { setShowPlusMenu((v) => !v); setShowMoreMenu(false); }}
                    style={{
                      width: 40,
                      height: 40,
                      background: "var(--ui-fill-4)",
                      border: "none",
                      borderRadius: 10,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  >
                    <span style={{ color: "var(--ui-text-1)", display: "flex" }}>
                      <Icon name="add_2" size={20} />
                    </span>
                  </button>

                  {showPlusMenu && (
                    <div style={{ ...dropdownStyle, bottom: "calc(100% + 4px)", right: 0 }}>
                      {[
                        {
                          label: "Design Profile",
                          onClick: () => { router.push("/memory/design-profile"); setShowPlusMenu(false); },
                        },
                        {
                          label: "Add files or photos",
                          onClick: () => setShowPlusMenu(false),
                          stub: true,
                        },
                        {
                          label: "Delete chat",
                          onClick: () => { setShowDeleteConfirm(true); setShowPlusMenu(false); },
                        },
                      ].map(({ label, onClick, stub }) => (
                        <button
                          key={label}
                          onClick={onClick}
                          title={stub ? "Coming soon" : undefined}
                          style={{ ...dropdownItemStyle, opacity: stub ? 0.4 : 1 }}
                          onMouseEnter={(e) => { if (!stub) e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

              </div>

            </div>
          </div>

        </div>

      </div>

      {/* Hidden image file input */}
      <input
        ref={imageFileRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/svg+xml"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setImageAttachment(file);
          if (!input.trim()) setInput("Check this asset against my brand rules.");
          e.target.value = "";
        }}
      />

      {/* Drawer session delete confirmation modal */}
      {confirmDeleteSessionId && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "16px" }}
          onClick={() => setConfirmDeleteSessionId(null)}
        >
          <div
            style={{ background: "var(--ui-fill-1)", border: "1px solid var(--ui-border)", borderRadius: "var(--modal-radius)", padding: "var(--modal-padding)", maxWidth: "var(--modal-sm)", maxHeight: "var(--modal-max-height)", overflowY: "auto", width: "100%" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
              Delete this chat?
            </h3>
            <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 20px 0", lineHeight: "var(--line-height-ui)" }}>
              This conversation will be permanently removed. This can&apos;t be undone.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <Button variant="ghost" onClick={() => setConfirmDeleteSessionId(null)}>Cancel</Button>
              <button
                onClick={async () => {
                  const id = confirmDeleteSessionId;
                  setConfirmDeleteSessionId(null);
                  await handleDeleteSession(id);
                }}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Delete chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete chat confirmation modal */}
      {showDeleteConfirm && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "16px" }}
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            style={{ background: "var(--ui-fill-1)", border: "1px solid var(--ui-border)", borderRadius: "var(--modal-radius)", padding: "var(--modal-padding)", maxWidth: "var(--modal-sm)", maxHeight: "var(--modal-max-height)", overflowY: "auto", width: "100%" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
              Delete this chat?
            </h3>
            <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 20px 0", lineHeight: "var(--line-height-ui)" }}>
              This conversation will be permanently removed. This can&apos;t be undone.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <Button variant="ghost" onClick={() => setShowDeleteConfirm(false)}>Cancel</Button>
              <button
                onClick={() => { clearHistory(); setShowDeleteConfirm(false); }}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Delete chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GitHub PR modal */}
      {showPRModal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 50 }}
          onClick={() => { if (!prLoading) setShowPRModal(false); }}
        >
          <div
            style={{ background: "var(--ui-fill-1)", borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-lg)", width: "100%", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", border: "1px solid var(--ui-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {prResultUrl ? (
              <>
                <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-body)", fontWeight: 500, color: "var(--ui-text-1)", marginBottom: 16 }}>Pull request opened</h3>
                <a
                  href={prResultUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: "block", padding: "12px 16px", borderRadius: 12, background: "var(--ui-fill-3)", border: "1px solid var(--ui-border)", fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-secondary)", color: "var(--primary-500)", marginBottom: 16, textDecoration: "none", wordBreak: "break-all" }}
                >
                  {prResultUrl}
                </a>
                <Button variant="primary" onClick={() => setShowPRModal(false)} className="w-full">Done</Button>
              </>
            ) : (
              <>
                <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-body)", fontWeight: 500, color: "var(--ui-text-1)", marginBottom: 4 }}>Open PR on GitHub</h3>
                <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", marginBottom: 20 }}>
                  Vira will create a branch, commit the fixed file, and open a pull request.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
                  {[
                    { label: "Repository", value: prRepoUrl, setter: setPrRepoUrl, placeholder: "github.com/owner/repo" },
                    { label: "File path to update", value: prFilePath, setter: setPrFilePath, placeholder: "src/styles/tokens.css" },
                  ].map(({ label, value, setter, placeholder }) => (
                    <div key={label}>
                      <label style={{ display: "block", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: 4 }}>{label}</label>
                      <input
                        type="text"
                        value={value}
                        onChange={(e) => setter(e.target.value)}
                        placeholder={placeholder}
                        disabled={prLoading}
                        style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid var(--ui-border)", background: "var(--ui-fill-1)", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-1)", outline: "none", boxSizing: "border-box" }}
                      />
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <div style={{ flex: 1 }}><Button variant="ghost" disabled={prLoading} onClick={() => setShowPRModal(false)}>Cancel</Button></div>
                  <div style={{ flex: 1 }}><Button variant="primary" loading={prLoading} disabled={prLoading || !prRepoUrl.trim() || !prFilePath.trim()} onClick={submitPR}>{prLoading ? "Opening PR..." : "Open PR"}</Button></div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
