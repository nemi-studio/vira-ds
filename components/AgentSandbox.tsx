"use client";

import { useState, useRef, useEffect } from "react";
import { useUser } from "@clerk/nextjs";
import { auditCode, auditUrl, patchAuditViolationClassifications } from "@/app/actions/audit";
import { useProject } from "@/lib/context/ProjectContext";
import ViraThinking from "@/components/ViraThinking";
import { Icon } from "@/components/Icon";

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

type AuditReportData = {
  score: number;
  passed: number;
  total: number;
  failed: number;
  categories: Record<string, Array<{ status: "pass" | "fail" | "within-latitude"; rule: string; detail: string; suggestion?: string; deviation?: number; }>>;
  classifiedMap: [string, any][];
  source?: string;
  sourceCode?: string;
  latitudeInfo?: LatitudeInfo;
};

type Message = {
  role: string;
  content: string;
  type?: "project-switch" | "audit-report" | "fix-preview";
  data?: AuditReportData;
  fixData?: FixPreviewData;
  imageUrl?: string;
};

const STORAGE_KEY = "vira-console-history";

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
        borderBottom: "0.8px solid var(--ui-border)",
      }}>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)" }}>{language || "code"}</span>
        <button onClick={copyToClipboard} style={{ fontFamily: "var(--font-sans)", fontSize: "11px", color: "var(--ui-text-2)", background: "none", border: "none", cursor: "pointer" }}>
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <pre style={{
        background: "var(--ui-fill-3)",
        border: "0.8px solid var(--ui-border)",
        borderTop: "none",
        borderRadius: "0 0 8px 8px",
        padding: "12px",
        overflowX: "auto",
        margin: 0,
      }}>
        <code style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--ui-text-1)" }}>{code}</code>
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
            <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", border: "0.8px solid var(--ui-border)", flexShrink: 0, backgroundColor: seg }} />
            <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", opacity: 0.9 }}>{seg}</span>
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
            <div key={i} style={{ borderRadius: 8, overflow: "hidden", border: "0.8px solid var(--ui-border)", marginTop: 4 }}>
              {loadingImages[part.value] && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: 12, fontFamily: "var(--font-mono)", fontSize: 12, opacity: 0.5 }}>
                  <span style={{ animation: "spin 1s linear infinite" }}>⚙</span> Rendering asset...
                </div>
              )}
              {images[part.value] === "error" && (
                <p style={{ padding: 12, fontFamily: "var(--font-mono)", fontSize: 12, color: "#ef4444" }}>⚠ Image generation failed</p>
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
      <div style={{ flex: 1, height: "0.8px", background: "var(--ui-border)" }} />
      <span style={{ fontFamily: "var(--font-sans)", fontSize: 12, color: "var(--ui-text-2)", flexShrink: 0 }}>
        {content}
      </span>
      <div style={{ flex: 1, height: "0.8px", background: "var(--ui-border)" }} />
    </div>
  );
}

// ─── Audit report card ─────────────────────────────────────────────────────────

function AuditReportCard({
  data,
  onApplyFixes,
}: {
  data: AuditReportData;
  onApplyFixes?: (violations: any[], sourceCode: string) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [appliedFixes, setAppliedFixes] = useState<Set<string>>(new Set());

  const classifiedMap = new Map<string, any>(data.classifiedMap ?? []);
  const autoFixable = Array.from(classifiedMap.values()).filter(
    (cls) => cls.fixType === "auto" && cls.confidence >= 0.85
  );
  const canAutoFix = autoFixable.length > 0 && !!data.sourceCode && !!onApplyFixes;

  async function applyFixes(violations?: any[]) {
    if (!data.sourceCode || !onApplyFixes || isApplying) return;
    const toFix = violations ?? autoFixable;
    if (toFix.length === 0) return;
    setIsApplying(true);
    try { await onApplyFixes(toFix, data.sourceCode); } finally { setIsApplying(false); }
  }

  const codeBadge: React.CSSProperties = {
    background: "var(--ui-fill-4)",
    borderRadius: 4,
    padding: "2px 6px",
    fontFamily: "var(--font-mono)",
    fontSize: 12,
    color: "var(--ui-text-1)",
    flexShrink: 0,
  };

  const clampStyle = {
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical" as const,
    overflow: "hidden",
  };

  return (
    <div style={{
      border: "0.8px solid var(--ui-border)",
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
          background: "color-mix(in srgb, var(--color-vira-primary-500) 6%, transparent)",
          borderLeft: "2px solid color-mix(in srgb, var(--color-vira-primary-500) 40%, transparent)",
        }}>
          <span style={{ fontFamily: "var(--font-sans)", fontSize: 12, color: "var(--color-vira-primary-500)", fontWeight: 500 }}>
            Campaign context active: {data.latitudeInfo.activeContext} — tolerances adjusted
          </span>
        </div>
      )}

      {/* Score header */}
      <div style={{ padding: 16, display: "flex", alignItems: "baseline", gap: 12 }}>
        <span style={{ fontFamily: "var(--font-sans)", fontSize: 40, fontWeight: 500, lineHeight: 1, color: "var(--ui-text-1)" }}>
          {data.score}%
        </span>
        <span style={{ fontFamily: "var(--font-sans)", fontSize: 14, color: "var(--ui-text-2)" }}>
          {data.passed} of {data.total} checks passed
        </span>
      </div>

      {/* Progress bar */}
      <div style={{ height: 4, background: "var(--ui-border)", width: "100%" }}>
        <div style={{
          height: 4,
          width: `${data.score}%`,
          background: "var(--color-vira-primary-500)",
          transition: "width 600ms ease",
        }} />
      </div>

      {/* Within-latitude inline note */}
      {data.latitudeInfo && !data.latitudeInfo.activeContext && data.latitudeInfo.withinLatitude > 0 && (
        <p style={{ margin: "8px 16px 0", fontFamily: "var(--font-serif)", fontSize: 12, color: "var(--ui-text-2)", fontStyle: "italic" }}>
          {data.latitudeInfo.withinLatitude} deviation{data.latitudeInfo.withinLatitude !== 1 ? "s" : ""} within your configured tolerance — not flagged as violations.
        </p>
      )}

      {/* Category rows */}
      {Object.entries(data.categories).map(([category, results]) => {
        const catFailed = results.filter((r) => r.status === "fail").length;
        const catTotal = results.length;
        const isOpen = expanded === category;
        const hasFailed = catFailed > 0;

        const catAutoFixable = results
          .filter((r) => r.status === "fail")
          .map((r) => classifiedMap.get(r.rule))
          .filter((cls): cls is any => !!cls && cls.fixType === "auto" && cls.confidence >= 0.85);

        return (
          <div key={category}>
            {hasFailed ? (
              <button
                onClick={() => setExpanded(isOpen ? null : category)}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px 16px",
                  cursor: "pointer",
                  border: "none",
                  borderTop: "0.8px solid var(--ui-border)",
                  background: "transparent",
                  transition: "background 120ms ease",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--ui-fill-3)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span style={{ fontFamily: "var(--font-sans)", fontSize: 14, fontWeight: 500, color: "var(--ui-text-1)" }}>
                  {category}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{
                    background: "var(--ui-fill-4)",
                    borderRadius: 6,
                    padding: "2px 8px",
                    fontFamily: "var(--font-sans)",
                    fontSize: 12,
                    color: "var(--ui-text-1)",
                  }}>
                    {catFailed}/{catTotal}
                  </span>
                  <span style={{ color: "var(--ui-text-2)", display: "flex" }}>
                    <Icon name={isOpen ? "keyboard_arrow_up" : "keyboard_arrow_down"} size={20} />
                  </span>
                </div>
              </button>
            ) : (
              <div style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 16px",
                borderTop: "0.8px solid var(--ui-border)",
              }}>
                <span style={{ fontFamily: "var(--font-sans)", fontSize: 14, fontWeight: 500, color: "var(--ui-text-1)" }}>
                  {category}
                </span>
                <span style={{
                  background: "color-mix(in srgb, var(--color-vira-primary-500) 15%, transparent)",
                  color: "var(--color-vira-primary-500)",
                  borderRadius: 6,
                  padding: "2px 8px",
                  fontFamily: "var(--font-sans)",
                  fontSize: 12,
                }}>
                  {catTotal}/{catTotal}
                </span>
              </div>
            )}

            {isOpen && hasFailed && (
              <div style={{ padding: "0 16px 16px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
                {catAutoFixable.length > 0 && data.sourceCode && onApplyFixes && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                    <span style={{ fontFamily: "var(--font-sans)", fontSize: 13, color: "var(--ui-text-2)" }}>
                      {catAutoFixable.length} auto-fixable in this category
                    </span>
                    <button
                      onClick={() => applyFixes(catAutoFixable)}
                      disabled={isApplying}
                      style={{
                        background: "transparent",
                        color: "var(--color-vira-primary-500)",
                        fontFamily: "var(--font-sans)",
                        fontSize: 13,
                        fontWeight: 500,
                        border: "none",
                        cursor: isApplying ? "default" : "pointer",
                        padding: 0,
                        opacity: isApplying ? 0.4 : 1,
                      }}
                    >
                      Fix all →
                    </button>
                  </div>
                )}

                {results.filter((r) => r.status === "fail").map((r, i) => {
                  const cls = classifiedMap.get(r.rule);
                  const isAutoFixable = cls?.fixType === "auto" && cls.confidence >= 0.85;
                  const isApplied = appliedFixes.has(r.rule);

                  return (
                    <div key={i} style={{
                      background: "var(--ui-fill-3)",
                      borderRadius: 8,
                      padding: "10px 12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontFamily: "var(--font-sans)", fontSize: 11, color: "var(--ui-text-2)", flexShrink: 0 }}>Found</span>
                        <span style={codeBadge}>{r.rule}</span>
                      </div>

                      {r.suggestion && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontFamily: "var(--font-sans)", fontSize: 11, color: "var(--ui-text-2)", flexShrink: 0 }}>Replace with</span>
                          <span style={codeBadge}>{r.suggestion}</span>
                        </div>
                      )}

                      {(cls?.reasoning || r.detail) && (
                        <p style={{
                          fontFamily: "var(--font-serif)",
                          fontSize: 12,
                          color: "var(--ui-text-2)",
                          lineHeight: 1.5,
                          margin: 0,
                          ...clampStyle,
                        } as React.CSSProperties}>
                          {cls?.reasoning ? softenReasoning(cls.reasoning) : r.detail}
                        </p>
                      )}

                      {isAutoFixable && data.sourceCode && onApplyFixes && (
                        <button
                          onClick={async () => {
                            if (isApplied || isApplying) return;
                            setIsApplying(true);
                            try {
                              await onApplyFixes([cls], data.sourceCode!);
                              setAppliedFixes((prev) => new Set(prev).add(r.rule));
                            } finally {
                              setIsApplying(false);
                            }
                          }}
                          style={{
                            background: "#DCF1E7",
                            border: "none",
                            borderRadius: 6,
                            padding: "6px 12px",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            width: "100%",
                            cursor: isApplied ? "default" : "pointer",
                            pointerEvents: isApplied ? "none" : "auto",
                          }}
                        >
                          <span style={{ fontFamily: "var(--font-sans)", fontSize: 12, fontWeight: 500, color: "var(--ui-text-1)" }}>
                            {isApplied ? "Applied ✓" : "Apply fix"}
                          </span>
                          {!isApplied && (
                            <span style={{ color: "var(--color-vira-primary-500)", display: "flex" }}>
                              <Icon name="check" size={14} />
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Global apply all button */}
      {canAutoFix && (
        <div style={{ padding: "0 16px 16px 16px" }}>
          <button
            onClick={() => applyFixes()}
            disabled={isApplying}
            style={{
              width: "100%",
              background: "#29292E",
              color: "#FFFFFF",
              borderRadius: 40,
              padding: "10px 20px",
              fontFamily: "var(--font-sans)",
              fontSize: 14,
              fontWeight: 500,
              border: "none",
              marginTop: 8,
              cursor: isApplying ? "not-allowed" : "pointer",
              opacity: isApplying ? 0.6 : 1,
            }}
          >
            {isApplying ? "Applying..." : `Apply all auto-fixes (${autoFixable.length})`}
          </button>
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
      <p style={{ fontFamily: "var(--font-serif)", fontSize: 15, color: "var(--ui-text-1)", margin: 0 }}>
        Applied <strong>{fixData.summary.applied}</strong> auto-fix{fixData.summary.applied !== 1 ? "es" : ""}
        {fixData.summary.skipped > 0 ? ` · ${fixData.summary.skipped} skipped` : ""}
      </p>
      {fixData.fixes.map((f, i) => (
        <div key={i}>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ui-text-2)", marginBottom: 4 }}>
            {f.violation} — {f.linesChanged} line{f.linesChanged !== 1 ? "s" : ""} changed
          </p>
          <CodeBlock code={f.diff} language="diff" />
        </div>
      ))}
      <div>
        {githubConnected ? (
          <button
            onClick={() => onOpenPR(fixData)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 20px",
              borderRadius: 40,
              background: "#29292E",
              color: "white",
              fontFamily: "var(--font-sans)",
              fontSize: 14,
              fontWeight: 500,
              border: "none",
              cursor: "pointer",
            }}
          >
            <svg style={{ width: 16, height: 16, flexShrink: 0 }} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
            </svg>
            Open PR on GitHub
          </button>
        ) : (
          <p style={{ fontFamily: "var(--font-serif)", fontSize: 13, color: "var(--ui-text-2)" }}>
            Connect GitHub in Account Settings to open a pull request with these fixes.
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export function AgentSandbox() {
  const { user } = useUser();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uptime, setUptime] = useState("");
  const [mounted, setMounted] = useState(false);
  const { projectId } = useProject();
  const [isClassifying, setIsClassifying] = useState(false);
  const [githubConnected, setGithubConnected] = useState(false);
  const [showPRModal, setShowPRModal] = useState(false);
  const [pendingPRData, setPendingPRData] = useState<FixPreviewData | null>(null);
  const [prRepoUrl, setPrRepoUrl] = useState("");
  const [prFilePath, setPrFilePath] = useState("");
  const [prLoading, setPrLoading] = useState(false);
  const [prResultUrl, setPrResultUrl] = useState<string | null>(null);

  // Input mode state
  const [inputMode, setInputMode] = useState<'chat' | 'url' | 'code'>('chat');

  // Image attachment
  const [imageAttachment, setImageAttachment] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const imageFileRef = useRef<HTMLInputElement>(null);

  // Bottom bar dropdown/menu state
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isFirstRender = useRef(true);

  // Load messages on mount
  useEffect(() => {
    setUptime(new Date().toLocaleTimeString());
    setMounted(true);

    fetch("/api/github/status", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setGithubConnected(!!d.connected))
      .catch(() => {});

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { setMessages(JSON.parse(saved)); } catch (err) { console.error("Failed to load chat history:", err); }
    }
  }, []);

  // Persist messages — strip blob imageUrls before saving (they're session-only)
  useEffect(() => {
    if (mounted && messages.length > 0) {
      const toSave = messages.map(({ imageUrl: _, ...m }) => m);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    }
  }, [messages, mounted]);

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
    fetchProjectMeta(projectId).then(({ name, tokenCount }) => {
      setMessages((prev) => [
        ...prev,
        { role: "system", type: "project-switch", content: `Switched to ${name} — auditing against ${tokenCount} token${tokenCount !== 1 ? "s" : ""}` },
      ]);
    });
  }, [projectId]);

  function clearHistory() {
    if (confirm("Clear all conversation history? This cannot be undone.")) {
      setMessages([]);
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  async function sendMessage(content: string) {
    const userMsg: Message = { role: "user", content };
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "" }]);
    setInput("");
    setIsLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...messages, userMsg] }),
      });
      if (!res.ok) throw new Error(await res.text());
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
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { ...updated[updated.length - 1], content: `⚠ System error: ${err.message}` };
        return updated;
      });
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
      const prevApiMessages = messages
        .filter((m) => (m.role === "user" || m.role === "assistant") && !m.type)
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...prevApiMessages, apiUserMsg], projectId }),
      });
      if (!res.ok) throw new Error(await res.text());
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
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { ...updated[updated.length - 1], content: `⚠ System error: ${err.message}` };
        return updated;
      });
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
    if (isLoading) return;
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
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "⚙ Running Watch against Memory rules..." }]);
    setIsLoading(true);
    try {
      const result = await auditCode(code, projectId, "Counsel");
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { role: "assistant", content: generateAuditSummary(result) };
        return [...updated, {
          role: "assistant",
          type: "audit-report" as const,
          content: "",
          data: { score: result.score, passed: result.passed, total: result.total, failed: result.failed, categories: result.categories, classifiedMap: [], source: "Code Sandbox", sourceCode: code, latitudeInfo: result.latitudeInfo },
        }];
      });
      if (result.failed > 0) {
        setIsClassifying(true);
        classifyViolations(result.results, projectId)
          .then((classifiedMap) => {
            setMessages((prev) => {
              const updated = [...prev];
              const last = updated[updated.length - 1];
              if (last?.type === "audit-report" && last.data) {
                updated[updated.length - 1] = { ...last, data: { ...last.data, classifiedMap: Array.from(classifiedMap.entries()) } };
              }
              return updated;
            });
            if (result.auditHistoryId && classifiedMap.size > 0) {
              patchAuditViolationClassifications(result.auditHistoryId, Array.from(classifiedMap.values())).catch(console.error);
            }
          })
          .finally(() => setIsClassifying(false));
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

  async function handleInspect(url: string) {
    const userMsg: Message = { role: "user", content: `/inspect ${url}` };
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "🔍 Inspecting live URL..." }]);
    setInput("");
    setIsLoading(true);
    try {
      if (!projectId) throw new Error("No project selected — please select a project first.");
      const result = await auditUrl(url, projectId);
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { role: "assistant", content: generateAuditSummary(result) };
        return [...updated, {
          role: "assistant",
          type: "audit-report" as const,
          content: "",
          data: { score: result.score, passed: result.passed, total: result.total, failed: result.failed, categories: result.categories, classifiedMap: [], source: url, latitudeInfo: result.latitudeInfo },
        }];
      });
      if (result.failed > 0) {
        setIsClassifying(true);
        classifyViolations(result.results, projectId)
          .then((classifiedMap) => {
            setMessages((prev) => {
              const updated = [...prev];
              const last = updated[updated.length - 1];
              if (last?.type === "audit-report" && last.data) {
                updated[updated.length - 1] = { ...last, data: { ...last.data, classifiedMap: Array.from(classifiedMap.entries()) } };
              }
              return updated;
            });
            if (result.auditHistoryId && classifiedMap.size > 0) {
              patchAuditViolationClassifications(result.auditHistoryId, Array.from(classifiedMap.values())).catch(console.error);
            }
          })
          .finally(() => setIsClassifying(false));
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

  async function handleApplyFixes(violations: any[], sourceCode: string) {
    if (!projectId) return;
    setMessages((prev) => [...prev, { role: "assistant", content: "⚙ Applying auto-fixes..." }]);
    setIsLoading(true);
    try {
      const res = await fetch("/api/audit/fix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ violations, sourceCode, projectId }),
      });
      if (!res.ok) throw new Error(await res.text());
      const { fixes, fixedCode, summary, suggestedFixId } = await res.json();
      if (fixes.length === 0) {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { ...updated[updated.length - 1], content: "No changes were needed — all auto-fixable values may already be correct." };
          return updated;
        });
        return;
      }
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { ...updated[updated.length - 1], type: "fix-preview", content: "", fixData: { fixes: fixes.map((f: any) => ({ violation: f.violation, diff: f.diff, linesChanged: f.linesChanged })), fixedCode, summary, suggestedFixId } };
        return updated;
      });
    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { ...updated[updated.length - 1], content: `⚠ Fix engine error: ${err.message}` };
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

  // Dropdown menu style shared
  const dropdownStyle: React.CSSProperties = {
    position: "absolute",
    background: "var(--ui-fill-1)",
    border: "0.8px solid var(--ui-border)",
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
    fontFamily: "var(--font-sans)",
    fontSize: 14,
    color: "var(--ui-text-1)",
    borderRadius: 6,
    background: "transparent",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
  };

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", height: "100%", overflow: "hidden" }}>

        {/* Header */}
        <div style={{
          width: "100%",
          padding: "16px 24px",
          borderBottom: "0.8px solid var(--ui-border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
        }}>
          <h1 style={{ fontFamily: "var(--font-sans)", fontSize: 24, fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
            Counsel
          </h1>
          {mounted && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: "var(--font-sans)", fontSize: 13, color: "var(--ui-text-2)" }}>
              <span>Session {uptime}</span>
              <span>·</span>
              <span>{userMessageCount} messages</span>
            </div>
          )}
        </div>

        {/* 650px column */}
        <div style={{ width: "650px", flex: "1 0 0", display: "flex", flexDirection: "column", minHeight: 0 }}>

          {/* Messages area */}
          <div style={{
            flex: 1,
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            justifyContent: messages.length === 0 ? "center" : "flex-start",
            alignItems: "center",
            padding: "24px 0",
            minHeight: 0,
          }}>
            {messages.length === 0 ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
                <img src="/vira-mark.svg" width={24} height={30} alt="Vira" />
                <p style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: 22,
                  fontWeight: 400,
                  color: "var(--ui-text-1)",
                  textAlign: "center",
                  margin: 0,
                }}>
                  Welcome {firstName}. Let&rsquo;s get started.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
                  {[
                    "Audit a URL for brand drift",
                    "Check this code against my tokens",
                    "What does my brand health look like?",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => sendMessage(prompt)}
                      style={{
                        background: "var(--ui-fill-2)",
                        border: "0.8px solid var(--ui-border)",
                        borderRadius: 10,
                        padding: "10px 16px",
                        fontFamily: "var(--font-sans)",
                        fontSize: 14,
                        color: "var(--ui-text-1)",
                        textAlign: "left",
                        cursor: "pointer",
                        transition: "background 120ms ease",
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "var(--ui-fill-2)"; }}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
                <p style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: 13,
                  color: "var(--ui-text-2)",
                  textAlign: "center",
                  margin: 0,
                  lineHeight: 1.6,
                }}>
                  Counsel knows your brand rules and audit history. Ask it anything.
                </p>
              </div>
            ) : (
              <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 32 }}>
                {messages.map((m, i) => {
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
                            fontFamily: "var(--font-mono)",
                            fontSize: 13,
                            flexShrink: 0,
                          }}>
                            {inspectMatch ? "/inspect" : "/code"}
                          </span>
                          <span style={{ fontFamily: "var(--font-sans)", fontSize: 15, color: "var(--ui-text-1)" }}>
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
                              style={{ maxWidth: 200, maxHeight: 200, borderRadius: 10, objectFit: "contain", border: "0.8px solid var(--ui-border)" }}
                            />
                          )}
                          {m.content && (
                            <div style={{
                              background: "var(--ui-fill-4)",
                              borderRadius: "16px 16px 4px 16px",
                              padding: "12px 16px",
                              fontFamily: "var(--font-sans)",
                              fontSize: 15,
                              color: "var(--ui-text-1)",
                              whiteSpace: "pre-wrap",
                              lineHeight: 1.6,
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
                        {m.type === "audit-report" && m.data ? (
                          <div>
                            <AuditReportCard data={m.data} onApplyFixes={handleApplyFixes} />
                            {isClassifying && i === messages.length - 1 && (
                              <div style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 8, fontFamily: "var(--font-sans)", fontSize: 12, color: "var(--ui-text-2)" }}>
                                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--color-vira-primary-500)", animation: "viraThinkPulse 1.4s ease-in-out infinite", flexShrink: 0 }} />
                                Vira is reviewing violations...
                              </div>
                            )}
                          </div>
                        ) : m.type === "fix-preview" && m.fixData ? (
                          <div style={{ padding: 16, borderRadius: 16, border: "0.8px solid var(--ui-border)", background: "var(--ui-fill-2)" }}>
                            <FixPreviewMessage fixData={m.fixData} onOpenPR={handleOpenPR} githubConnected={githubConnected} />
                          </div>
                        ) : (
                          <div style={{
                            fontFamily: "var(--font-serif)",
                            fontSize: 15,
                            lineHeight: 1.7,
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

          {/* Bottom input */}
          <div style={{ flexShrink: 0, padding: "0 0 24px 0" }}>
            <div style={{
              border: "0.8px solid var(--ui-border)",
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
                    style={{ width: 36, height: 36, borderRadius: 6, objectFit: "cover", border: "0.8px solid var(--ui-border)", flexShrink: 0 }}
                  />
                  <span style={{ fontFamily: "var(--font-sans)", fontSize: 12, color: "var(--ui-text-2)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {imageAttachment.name}
                  </span>
                  <button
                    onClick={() => setImageAttachment(null)}
                    style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "flex", color: "var(--ui-text-2)", flexShrink: 0 }}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              )}

              {/* Mode pill */}
              {inputMode !== "chat" && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{
                    background: "#9ED7BA",
                    borderRadius: 4,
                    padding: "2px 8px",
                    fontFamily: "var(--font-mono)",
                    fontSize: 12,
                    color: "var(--ui-text-1)",
                  }}>
                    {inputMode === "url" ? "/inspect" : "/code"}
                  </span>
                  <button
                    onClick={() => setInputMode("chat")}
                    style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "flex", alignItems: "center" }}
                  >
                    <span style={{ color: "var(--ui-text-2)", display: "flex" }}>
                      <Icon name="close" size={16} />
                    </span>
                  </button>
                </div>
              )}

              {/* Textarea */}
              <textarea
                ref={inputRef}
                value={input}
                rows={1}
                onChange={(e) => setInput(e.target.value)}
                onInput={handleInput}
                onKeyDown={(e) => {
                  if (e.key === "Escape") { e.preventDefault(); setInputMode("chat"); return; }
                  if (inputMode === "code") {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); handleModeSubmit(); }
                  } else {
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleModeSubmit(); }
                  }
                }}
                placeholder={inputMode === "url" ? "https://" : inputMode === "code" ? "// Paste CSS, Tailwind classes, or component code..." : "Write a message..."}
                autoComplete="off"
                style={{
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  fontFamily: inputMode === "code" ? "var(--font-mono)" : "var(--font-sans)",
                  fontSize: inputMode === "code" ? 13 : 15,
                  color: "var(--ui-text-1)",
                  resize: "none",
                  width: "100%",
                  height: "auto",
                  minHeight: inputMode === "code" ? 120 : 52,
                  maxHeight: 200,
                  overflowY: "auto",
                  lineHeight: 1.6,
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
                    <span style={{ fontFamily: "var(--font-sans)", fontSize: 14, fontWeight: 500, color: "var(--ui-text-1)" }}>
                      Scan
                    </span>
                    <span style={{ color: "var(--ui-text-2)", display: "flex" }}>
                      <Icon name="more_horiz" size={20} />
                    </span>
                  </button>

                  {showMoreMenu && (
                    <div style={{ ...dropdownStyle, bottom: "calc(100% + 4px)", left: 0 }}>
                      <button
                        style={{ ...dropdownItemStyle }}
                        onClick={() => { imageFileRef.current?.click(); setShowMoreMenu(false); }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                      >
                        Image
                      </button>
                      <button style={{ ...dropdownItemStyle, opacity: 0.4, pointerEvents: "none", cursor: "default", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        Copy
                        <span style={{ fontSize: 10, fontFamily: "var(--font-sans)", color: "var(--ui-text-2)", background: "var(--ui-fill-3)", borderRadius: 4, padding: "1px 5px" }}>Soon</span>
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
                    disabled={isLoading}
                    style={{
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      padding: "8px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--color-vira-primary-500)",
                      opacity: isLoading ? 0.4 : 1,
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
                          label: "Brand latitude",
                          onClick: () => { window.location.href = "/account#latitude"; setShowPlusMenu(false); },
                        },
                        {
                          label: "Add files or photos",
                          onClick: () => setShowPlusMenu(false),
                          stub: true,
                        },
                        {
                          label: "Delete chat",
                          onClick: () => { clearHistory(); setShowPlusMenu(false); },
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

      {/* GitHub PR modal */}
      {showPRModal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 50 }}
          onClick={() => { if (!prLoading) setShowPRModal(false); }}
        >
          <div
            style={{ background: "var(--ui-fill-1)", borderRadius: 20, maxWidth: 520, width: "100%", padding: 24, border: "0.8px solid var(--ui-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {prResultUrl ? (
              <>
                <h3 style={{ fontFamily: "var(--font-sans)", fontSize: 16, fontWeight: 500, color: "var(--ui-text-1)", marginBottom: 16 }}>Pull request opened</h3>
                <a
                  href={prResultUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: "block", padding: "12px 16px", borderRadius: 12, background: "var(--ui-fill-3)", border: "0.8px solid var(--ui-border)", fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--color-vira-primary-500)", marginBottom: 16, textDecoration: "none", wordBreak: "break-all" }}
                >
                  {prResultUrl}
                </a>
                <button
                  onClick={() => setShowPRModal(false)}
                  style={{ width: "100%", padding: "10px 20px", borderRadius: 40, background: "var(--color-vira-primary-500)", color: "white", fontFamily: "var(--font-sans)", fontSize: 14, fontWeight: 500, border: "none", cursor: "pointer" }}
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <h3 style={{ fontFamily: "var(--font-sans)", fontSize: 16, fontWeight: 500, color: "var(--ui-text-1)", marginBottom: 4 }}>Open PR on GitHub</h3>
                <p style={{ fontFamily: "var(--font-sans)", fontSize: 13, color: "var(--ui-text-2)", marginBottom: 20 }}>
                  Vira will create a branch, commit the fixed file, and open a pull request.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
                  {[
                    { label: "Repository", value: prRepoUrl, setter: setPrRepoUrl, placeholder: "github.com/owner/repo" },
                    { label: "File path to update", value: prFilePath, setter: setPrFilePath, placeholder: "src/styles/tokens.css" },
                  ].map(({ label, value, setter, placeholder }) => (
                    <div key={label}>
                      <label style={{ display: "block", fontFamily: "var(--font-sans)", fontSize: 12, fontWeight: 600, color: "var(--ui-text-1)", marginBottom: 4 }}>{label}</label>
                      <input
                        type="text"
                        value={value}
                        onChange={(e) => setter(e.target.value)}
                        placeholder={placeholder}
                        disabled={prLoading}
                        style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "0.8px solid var(--ui-border)", background: "var(--ui-fill-1)", fontFamily: "var(--font-sans)", fontSize: 14, color: "var(--ui-text-1)", outline: "none", boxSizing: "border-box" }}
                      />
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => setShowPRModal(false)}
                    disabled={prLoading}
                    style={{ flex: 1, padding: "10px 20px", borderRadius: 40, background: "var(--ui-fill-3)", border: "0.8px solid var(--ui-border)", fontFamily: "var(--font-sans)", fontSize: 14, fontWeight: 500, color: "var(--ui-text-1)", cursor: "pointer" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={submitPR}
                    disabled={prLoading || !prRepoUrl.trim() || !prFilePath.trim()}
                    style={{ flex: 1, padding: "10px 20px", borderRadius: 40, background: "#29292E", color: "white", fontFamily: "var(--font-sans)", fontSize: 14, fontWeight: 500, border: "none", cursor: prLoading || !prRepoUrl.trim() || !prFilePath.trim() ? "not-allowed" : "pointer", opacity: prLoading || !prRepoUrl.trim() || !prFilePath.trim() ? 0.4 : 1 }}
                  >
                    {prLoading ? "Opening PR..." : "Open PR"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
