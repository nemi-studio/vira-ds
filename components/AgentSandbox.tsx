"use client";

import { useState, useRef, useEffect } from "react";
import { auditCode, auditUrl, patchAuditViolationClassifications } from "@/app/actions/audit";
import { useProject } from "@/lib/context/ProjectContext";
import ViraThinking from "@/components/ViraThinking";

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
};

const STORAGE_KEY = "vira-console-history";

function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);

  async function copyToClipboard() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="relative group my-3">
      <div className="flex items-center justify-between px-3 py-2 bg-vira-neutral-100 dark:bg-zinc-800 border-b border-vira-neutral-200 dark:border-white/10 rounded-t-lg">
        <span className="text-xs font-semibold text-vira-neutral-600 dark:text-zinc-400">
          {language || 'code'}
        </span>
        <button
          onClick={copyToClipboard}
          className="text-xs font-semibold text-vira-neutral-600 dark:text-zinc-400 hover:text-vira-primary-500 dark:hover:text-vira-primary-400 transition-colors"
        >
          {copied ? '✓ Copied' : 'Copy'}
        </button>
      </div>
      <pre className="bg-vira-neutral-50 dark:bg-zinc-900 border border-vira-neutral-200 dark:border-white/10 rounded-b-lg p-3 overflow-x-auto">
        <code className="text-xs font-jetbrains text-black dark:text-zinc-200">
          {code}
        </code>
      </pre>
    </div>
  );
}

function TextWithSwatches({ text }: { text: string }) {
  if (!text.trim()) return null;
  const hexRegex = /(#[0-9A-Fa-f]{6}|#[0-9A-Fa-f]{3})/g;
  const segments = text.split(hexRegex);
  return (
    <p className="whitespace-pre-wrap">
      {segments.map((seg, i) =>
        hexRegex.test(seg) ? (
          <span key={i} className="inline-flex items-center gap-1 mx-0.5">
            <span
              className="inline-block w-3 h-3 rounded-full border border-vira-neutral-300 dark:border-white/20 flex-shrink-0"
              style={{ backgroundColor: seg }}
            />
            <span className="font-jetbrains text-xs opacity-90">{seg}</span>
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

  // Parse code blocks and image tags
  const codeBlockRegex = /```(\w+)?\n([\s\S]*?)```/g;
  const imageTagRegex = /<vira-image>([\s\S]*?)<\/vira-image>/g;
  
  const parts: { type: "text" | "code" | "image"; value: string; language?: string }[] = [];
  let lastIndex = 0;

  // Extract code blocks
  let match;
  const processedContent = content.replace(codeBlockRegex, (full, lang, code, offset) => {
    if (offset > lastIndex) {
      parts.push({ type: "text", value: content.slice(lastIndex, offset) });
    }
    parts.push({ type: "code", value: code.trim(), language: lang });
    lastIndex = offset + full.length;
    return '';
  });

  // Extract image tags from remaining content
  while ((match = imageTagRegex.exec(processedContent)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", value: processedContent.slice(lastIndex, match.index) });
    }
    parts.push({ type: "image", value: match[1].trim() });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    const remaining = content.slice(lastIndex);
    if (remaining.trim()) {
      parts.push({ type: "text", value: remaining });
    }
  }

  // Load images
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
    <div className="space-y-3">
      {parts.map((part, i) => {
        if (part.type === "code") {
          return <CodeBlock key={i} code={part.value} language={part.language} />;
        }
        if (part.type === "text") {
          return <TextWithSwatches key={i} text={part.value} />;
        }
        if (part.type === "image") {
          return (
            <div key={i} className="rounded-lg overflow-hidden border border-vira-neutral-200 dark:border-white/10 mt-2">
              {loadingImages[part.value] && (
                <div className="flex items-center gap-2 p-3 text-xs font-jetbrains opacity-50">
                  <span className="animate-spin inline-block">⚙</span> Rendering asset...
                </div>
              )}
              {images[part.value] === "error" && (
                <p className="p-3 text-xs font-jetbrains text-red-400">⚠ Image generation failed</p>
              )}
              {images[part.value] && images[part.value] !== "error" && (
                <img src={images[part.value]} alt="Vira generated" className="w-full" />
              )}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}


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

function ProjectSwitchDivider({ content }: { content: string }) {
  return (
    <div className="flex items-center gap-3 py-2 select-none">
      <div className="flex-1 h-px bg-vira-neutral-200 dark:bg-white/5" />
      <span className="text-[11px] font-medium text-vira-neutral-400 dark:text-zinc-600 shrink-0 tracking-wide">
        {content}
      </span>
      <div className="flex-1 h-px bg-vira-neutral-200 dark:bg-white/5" />
    </div>
  );
}

function AuditReportCard({
  data,
  onApplyFixes,
}: {
  data: AuditReportData;
  onApplyFixes?: (violations: any[], sourceCode: string) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [latitudeOpen, setLatitudeOpen] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const scoreColor =
    data.score >= 80 ? "text-green-500" :
    data.score >= 50 ? "text-amber-500" :
    "text-red-500";
  const barColor =
    data.score >= 80 ? "bg-green-500" :
    data.score >= 50 ? "bg-amber-500" :
    "bg-red-500";

  const classifiedMap = new Map<string, any>(data.classifiedMap ?? []);

  const autoFixable = Array.from(classifiedMap.values()).filter(
    (cls) => cls.fixType === "auto" && cls.confidence >= 0.85
  );
  const canAutoFix = autoFixable.length > 0 && !!data.sourceCode && !!onApplyFixes;

  const lat = data.latitudeInfo;
  const withinLatitudeItems = Object.values(data.categories).flat().filter((r) => r.status === "within-latitude");

  async function applyFixes() {
    if (!canAutoFix || isApplying) return;
    setIsApplying(true);
    try {
      await onApplyFixes!(autoFixable, data.sourceCode!);
    } finally {
      setIsApplying(false);
    }
  }

  return (
    <div className="rounded-xl border border-vira-neutral-200 dark:border-white/10 overflow-hidden text-sm">

      {/* Active campaign context banner */}
      {lat?.activeContext && (
        <div
          className="px-5 py-2.5 flex items-center gap-2 text-xs"
          style={{
            background: "color-mix(in srgb, var(--color-vira-primary-500) 6%, transparent)",
            borderLeft: "2px solid color-mix(in srgb, var(--color-vira-primary-500) 40%, transparent)",
            fontFamily: "var(--font-sans)",
          }}
        >
          <span className="material-icons text-[13px]" style={{ color: "var(--color-vira-primary-500)" }}>campaign</span>
          <span style={{ color: "var(--color-vira-primary-500)", fontWeight: 500 }}>
            Campaign context active: {lat.activeContext} — tolerances adjusted
          </span>
        </div>
      )}

      {/* Score header */}
      <div className="px-5 pt-5 pb-4">
        {data.source && (
          <p className="text-[11px] font-jetbrains text-vira-neutral-400 dark:text-zinc-600 mb-3 truncate">
            {data.source}
          </p>
        )}
        <div className="flex items-end gap-3 mb-3">
          <span className={`text-4xl font-bold leading-none ${scoreColor}`}>{data.score}%</span>
          <span className="text-xs text-vira-neutral-500 dark:text-zinc-500 mb-1">
            {data.passed}/{data.total} checks passed
          </span>
        </div>
        <div className="h-1.5 w-full bg-vira-neutral-200 dark:bg-zinc-700 rounded-full overflow-hidden">
          <div className={`h-full ${barColor} rounded-full`} style={{ width: `${data.score}%` }} />
        </div>

        {/* Within latitude inline note (no active context) */}
        {!lat?.activeContext && lat && lat.withinLatitude > 0 && (
          <p
            className="mt-2 text-xs"
            style={{ fontFamily: "var(--font-serif)", color: "var(--color-vira-neutral-500)", fontStyle: "italic" }}
          >
            {lat.withinLatitude} deviation{lat.withinLatitude !== 1 ? "s" : ""} within your configured tolerance — not flagged as violations.
          </p>
        )}
      </div>

      {/* Category rows */}
      {Object.entries(data.categories).map(([category, results]) => {
        const catFailed = results.filter((r) => r.status === "fail").length;
        const catPassed = results.filter((r) => r.status === "pass").length;
        const catLatitude = results.filter((r) => r.status === "within-latitude").length;
        const isOpen = expanded === category;

        return (
          <div key={category} className="border-t border-vira-neutral-100 dark:border-white/5">
            <button
              onClick={() => setExpanded(isOpen ? null : category)}
              className="w-full flex items-center justify-between px-5 py-2.5 hover:bg-vira-neutral-50 dark:hover:bg-zinc-800/50 transition-colors"
            >
              <span className="font-medium text-black dark:text-white">{category}</span>
              <div className="flex items-center gap-2">
                {catFailed > 0 && (
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-100 dark:bg-red-500/10 text-red-600 dark:text-red-400">
                    ✗ {catFailed}
                  </span>
                )}
                {catLatitude > 0 && (
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400">
                    ~ {catLatitude}
                  </span>
                )}
                {catPassed > 0 && (
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-green-100 dark:bg-green-500/10 text-green-600 dark:text-green-400">
                    ✓ {catPassed}
                  </span>
                )}
                <svg
                  className={`w-3.5 h-3.5 text-vira-neutral-400 dark:text-zinc-600 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </button>

            {isOpen && (
              <div className="px-5 pb-3 space-y-2.5 bg-vira-neutral-50/60 dark:bg-zinc-900/60 border-t border-vira-neutral-100 dark:border-white/5">
                {results.filter((r) => r.status === "fail").map((r, i) => {
                  const cls = classifiedMap.get(r.rule);
                  return (
                    <div key={i} className="pt-2 space-y-0.5">
                      <p className="text-xs font-semibold text-black dark:text-zinc-200">✗ {r.rule}</p>
                      <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 pl-3">{r.detail}</p>
                      {r.suggestion && (
                        <p className="text-xs font-jetbrains text-vira-primary-500 dark:text-vira-primary-400 pl-3">
                          → {r.suggestion}
                        </p>
                      )}
                      {cls && (
                        <div className="pl-3 mt-1.5 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              cls.fixType === "intentional"
                                ? "bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400"
                                : cls.confidence >= 0.85
                                ? "bg-green-100 dark:bg-green-500/10 text-green-700 dark:text-green-400"
                                : cls.confidence >= 0.5
                                ? "bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400"
                                : "bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-400"
                            }`}>
                              {Math.round(cls.confidence * 100)}% confident
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-vira-neutral-100 dark:bg-zinc-700 text-vira-neutral-600 dark:text-zinc-400 capitalize">
                              {cls.fixType === "intentional" ? "Within latitude" : cls.fixType}
                            </span>
                          </div>
                          <p className="text-[11px] text-vira-neutral-400 dark:text-zinc-600 leading-relaxed">
                            {softenReasoning(cls.reasoning)}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
                {results.filter((r) => r.status === "within-latitude").map((r, i) => (
                  <div key={`lat-${i}`} className="pt-2 space-y-0.5">
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">~ {r.rule}</p>
                    <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 pl-3">{r.detail}</p>
                  </div>
                ))}
                {results.filter((r) => r.status === "pass").map((r, i) => (
                  <p key={i} className="pt-1 text-xs text-green-600 dark:text-green-500 pl-0">✓ {r.rule}</p>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {/* Within latitude collapsed section */}
      {withinLatitudeItems.length > 0 && (
        <div className="border-t border-vira-neutral-100 dark:border-white/5">
          <button
            onClick={() => setLatitudeOpen((v) => !v)}
            className="w-full flex items-center justify-between px-5 py-2.5 hover:bg-vira-neutral-50 dark:hover:bg-zinc-800/50 transition-colors"
          >
            <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
              Within latitude ({withinLatitudeItems.length})
            </span>
            <svg
              className={`w-3.5 h-3.5 text-vira-neutral-400 dark:text-zinc-600 transition-transform ${latitudeOpen ? "rotate-180" : ""}`}
              fill="none" viewBox="0 0 24 24" stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          {latitudeOpen && (
            <div className="px-5 pb-3 space-y-2 bg-amber-50/30 dark:bg-amber-900/5 border-t border-amber-100 dark:border-amber-500/10">
              {withinLatitudeItems.map((r, i) => (
                <div key={i} className="pt-2 space-y-0.5">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">~ {r.rule}</p>
                  <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 pl-3">{r.detail}</p>
                  {r.deviation !== undefined && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-500 pl-3">
                      {r.deviation.toFixed(1)}% deviation
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="px-5 py-2.5 border-t border-vira-neutral-100 dark:border-white/5 bg-vira-neutral-50 dark:bg-black/20 flex items-center justify-between gap-4">
        <p className="text-xs text-vira-neutral-400 dark:text-zinc-600">
          {data.failed === 0
            ? "All checks passed"
            : `${data.failed} violation${data.failed !== 1 ? "s" : ""} detected — click a category to expand`}
        </p>
        {canAutoFix && (
          <button
            onClick={applyFixes}
            disabled={isApplying}
            className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold
              bg-vira-primary-500 hover:bg-vira-primary-600 text-white
              disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isApplying ? "Applying..." : `Apply ${autoFixable.length} auto-fix${autoFixable.length !== 1 ? "es" : ""}`}
          </button>
        )}
      </div>
    </div>
  );
}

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
    <div className="space-y-4">
      <p className="text-sm text-black dark:text-zinc-100">
        Applied <strong>{fixData.summary.applied}</strong> auto-fix{fixData.summary.applied !== 1 ? "es" : ""}
        {fixData.summary.skipped > 0 ? ` · ${fixData.summary.skipped} skipped (no occurrences found)` : ""}
      </p>

      {fixData.fixes.map((f, i) => (
        <div key={i}>
          <p className="text-[11px] font-jetbrains text-vira-neutral-400 dark:text-zinc-600 mb-1">
            {f.violation} — {f.linesChanged} line{f.linesChanged !== 1 ? "s" : ""} changed
          </p>
          <CodeBlock code={f.diff} language="diff" />
        </div>
      ))}

      <div className="pt-1">
        {githubConnected ? (
          <button
            onClick={() => onOpenPR(fixData)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold
              bg-zinc-900 dark:bg-white text-white dark:text-black
              hover:bg-zinc-700 dark:hover:bg-zinc-100 transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
            </svg>
            Open PR on GitHub
          </button>
        ) : (
          <p className="text-xs text-vira-neutral-400 dark:text-zinc-600">
            Connect GitHub in Account Settings to open a pull request with these fixes.
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Inspect panel ───────────────────────────────────────────────────────────

type InspectTab = "url" | "code" | "copy" | "image";

const STUB_COPY = "Coming soon — Vira will inspect copy against your ToV rules.";
const STUB_IMAGE = "Coming soon — Vira will inspect images against your visual brand guidelines.";

function InspectPanel({
  onUrlInspect,
  onCodeInspect,
}: {
  onUrlInspect: (url: string) => Promise<void>;
  onCodeInspect: (code: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<InspectTab>("url");
  const [urlInput, setUrlInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [urlError, setUrlError] = useState("");
  const codeRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = codeRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [codeInput]);

  function switchTab(next: InspectTab) {
    setTab(next);
    setUrlError("");
  }

  async function submitUrl() {
    const url = urlInput.trim();
    if (!url || isRunning) return;
    try { new URL(url); } catch {
      setUrlError("Please enter a valid URL including https://");
      return;
    }
    setUrlError("");
    setIsRunning(true);
    try {
      await onUrlInspect(url);
      setUrlInput("");
    } finally {
      setIsRunning(false);
    }
  }

  async function submitCode() {
    const code = codeInput.trim();
    if (!code || isRunning) return;
    setIsRunning(true);
    try {
      await onCodeInspect(code);
      setCodeInput("");
    } finally {
      setIsRunning(false);
    }
  }

  const tabs: Array<{ id: InspectTab; label: string; stub?: boolean }> = [
    { id: "url",   label: "URL" },
    { id: "code",  label: "Code" },
    { id: "copy",  label: "Copy",  stub: true },
    { id: "image", label: "Image", stub: true },
  ];

  const stubMessage = tab === "copy" ? STUB_COPY : tab === "image" ? STUB_IMAGE : null;

  const btnStyle = (disabled: boolean): React.CSSProperties => ({
    fontFamily: "var(--font-sans)",
    fontSize: "14px",
    fontWeight: 500,
    borderRadius: "var(--radius-sm)",
    backgroundColor: disabled ? "rgba(16,185,129,0.25)" : "var(--color-vira-primary-500)",
    color: "#fff",
    cursor: disabled ? "default" : "pointer",
    width: "100%",
    padding: "10px 0",
    border: "none",
  });

  const fieldStyle: React.CSSProperties = {
    fontFamily: "var(--font-sans)",
    fontSize: "14px",
    color: "var(--ui-text-1)",
    padding: "8px 12px",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-sm)",
    backgroundColor: "var(--color-surface-1)",
    width: "100%",
    outline: "none",
    display: "block",
  };

  return (
    <div
      className="shrink-0"
      style={{
        borderTop: "1px solid var(--color-border)",
        borderBottom: "1px solid var(--color-border)",
        backgroundColor: "var(--ui-bg-1)",
        padding: "16px",
      }}
    >
      {/* Label + tab row */}
      <div className="flex items-center gap-3 mb-3">
        <span style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-muted)", flexShrink: 0 }}>
          Inspect
        </span>
        <div className="flex items-center gap-0.5">
          {tabs.map(({ id, label, stub }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => switchTab(id)}
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  fontWeight: 500,
                  padding: "3px 10px",
                  borderRadius: "var(--radius-xs)",
                  transition: "all 0.15s",
                  color: active ? "var(--color-vira-primary-500)" : "var(--ui-text-muted)",
                  backgroundColor: active && !stub ? "rgba(16,185,129,0.08)" : "transparent",
                  opacity: stub ? 0.4 : 1,
                  cursor: "pointer",
                  border: "none",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stub message */}
      {stubMessage && (
        <p style={{ fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--ui-text-muted)", fontStyle: "italic" }}>
          {stubMessage}
        </p>
      )}

      {/* URL tab */}
      {tab === "url" && (
        <div className="space-y-2">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => { setUrlInput(e.target.value); setUrlError(""); }}
            onKeyDown={(e) => { if (e.key === "Enter") submitUrl(); }}
            placeholder="https://"
            disabled={isRunning}
            style={{ ...fieldStyle, borderColor: urlError ? "rgba(239,68,68,0.5)" : "var(--color-border)", opacity: isRunning ? 0.5 : 1 }}
          />
          {urlError && (
            <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "#ef4444" }}>{urlError}</p>
          )}
          <button onClick={submitUrl} disabled={isRunning || !urlInput.trim()} style={btnStyle(isRunning || !urlInput.trim())}>
            {isRunning ? "Inspecting…" : "Inspect URL →"}
          </button>
        </div>
      )}

      {/* Code tab */}
      {tab === "code" && (
        <div className="space-y-2">
          <textarea
            ref={codeRef}
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submitCode(); } }}
            placeholder="// Paste CSS, Tailwind classes, or component code..."
            disabled={isRunning}
            style={{
              ...fieldStyle,
              fontFamily: "var(--font-mono)",
              fontSize: "12px",
              resize: "none",
              minHeight: "120px",
              maxHeight: "200px",
              overflowY: "auto",
              opacity: isRunning ? 0.5 : 1,
            }}
          />
          <button onClick={submitCode} disabled={isRunning || !codeInput.trim()} style={btnStyle(isRunning || !codeInput.trim())}>
            {isRunning ? "Running…" : "Run inspection →"}
          </button>
        </div>
      )}
    </div>
  );
}

export function AgentSandbox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uptime, setUptime] = useState("");
  const [mounted, setMounted] = useState(false);
  const { projectId } = useProject();
  const [projectName, setProjectName] = useState<string | null>(null);
  const [isClassifying, setIsClassifying] = useState(false);
  const [githubConnected, setGithubConnected] = useState(false);
  const [showPRModal, setShowPRModal] = useState(false);
  const [pendingPRData, setPendingPRData] = useState<FixPreviewData | null>(null);
  const [prRepoUrl, setPrRepoUrl] = useState("");
  const [prFilePath, setPrFilePath] = useState("");
  const [prLoading, setPrLoading] = useState(false);
  const [prResultUrl, setPrResultUrl] = useState<string | null>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isFirstRender = useRef(true);

  // Load messages and projectId from localStorage on mount
  useEffect(() => {
    setUptime(new Date().toLocaleTimeString());
    setMounted(true);

    fetch("/api/github/status", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setGithubConnected(!!d.connected))
      .catch(() => {});

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setMessages(parsed);
      } catch (err) {
        console.error("Failed to load chat history:", err);
      }
    }
  }, []);

  // Save messages to localStorage whenever they change
  useEffect(() => {
    if (mounted && messages.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    }
  }, [messages, mounted]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  async function fetchProjectMeta(pid: string): Promise<{ name: string; tokenCount: number }> {
    const [projRes, rulesRes] = await Promise.all([
      fetch("/api/projects", { credentials: "include" }),
      fetch(`/api/rules?projectId=${pid}`, { credentials: "include" }),
    ]);
    const projects = projRes.ok ? await projRes.json() : [];
    const rules = rulesRes.ok ? await rulesRes.json() : [];
    const project = projects.find((p: any) => p._id === pid);
    const name = project?.name ?? "Unknown Project";
    const tokenCount = Array.isArray(rules) ? rules.length : 0;
    return { name, tokenCount };
  }

  useEffect(() => {
    if (!projectId) return;

    if (isFirstRender.current) {
      // On initial mount: populate the badge only, no conversation message
      isFirstRender.current = false;
      fetchProjectMeta(projectId).then(({ name }) => setProjectName(name));
      return;
    }

    // On subsequent project switches: update badge + append divider
    fetchProjectMeta(projectId).then(({ name, tokenCount }) => {
      setProjectName(name);
      setMessages((prev) => [
        ...prev,
        {
          role: "system",
          type: "project-switch",
          content: `Switched to ${name} — auditing against ${tokenCount} token${tokenCount !== 1 ? "s" : ""}`,
        },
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
    // Regular chat message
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
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: `⚠ System error: ${err.message}`,
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    await sendMessage(input.trim());
  }

  async function classifyViolations(results: any[], pid: string): Promise<Map<string, any>> {
    const violations = results
      .filter((r) => r.status === "fail" && r.foundValue && r.tokenVar)
      .map((r) => ({
        name: r.rule,
        foundValue: r.foundValue,
        expectedValue: `var(${r.tokenVar})`,
        file: "Counsel",
        line: 0,
      }));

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
    } catch {
      return new Map();
    }
  }

  async function handleAuditSubmit(code: string) {
    if (!projectId) {
      setMessages((prev) => [...prev, { role: "assistant", content: "⚠ No project selected. Please select a project first." }]);
      return;
    }

    const userMsg: Message = {
      role: "user",
      content: `/watch\n\`\`\`\n${code.slice(0, 150)}${code.length > 150 ? "..." : ""}\n\`\`\``
    };

    setMessages((prev) => [
      ...prev,
      userMsg,
      { role: "assistant", content: "⚙ Running Watch against Memory rules..." }
    ]);
    setIsLoading(true);

    try {
      const result = await auditCode(code, projectId, "Counsel");

      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: generateAuditSummary(result),
        };
        return [
          ...updated,
          {
            role: "assistant",
            type: "audit-report" as const,
            content: "",
            data: {
              score: result.score,
              passed: result.passed,
              total: result.total,
              failed: result.failed,
              categories: result.categories,
              classifiedMap: [],
              source: "Code Sandbox",
              sourceCode: code,
              latitudeInfo: result.latitudeInfo,
            },
          },
        ];
      });

      if (result.failed > 0) {
        setIsClassifying(true);
        classifyViolations(result.results, projectId)
          .then((classifiedMap) => {
            setMessages((prev) => {
              const updated = [...prev];
              const last = updated[updated.length - 1];
              if (last?.type === "audit-report" && last.data) {
                updated[updated.length - 1] = {
                  ...last,
                  data: { ...last.data, classifiedMap: Array.from(classifiedMap.entries()) },
                };
              }
              return updated;
            });
            if (result.auditHistoryId && classifiedMap.size > 0) {
              patchAuditViolationClassifications(
                result.auditHistoryId,
                Array.from(classifiedMap.values())
              ).catch((e) => console.error("Failed to persist classifications:", e));
            }
          })
          .finally(() => setIsClassifying(false));
      }

    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: `⚠ Watch failed: ${err.message}\n\nEnsure your Memory has active rules and try again.`,
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  async function handleInspect(url: string) {
    const userMsg: Message = { 
      role: "user", 
      content: `/inspect ${url}` 
    };
    
    setMessages((prev) => [
      ...prev,
      userMsg,
      { role: "assistant", content: "🔍 Inspecting live URL..." }
    ]);
    setInput("");
    setIsLoading(true);

    try {
      if (!projectId) throw new Error("No project selected — please select a project first.");

      const result = await auditUrl(url, projectId);

      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: generateAuditSummary(result),
        };
        return [
          ...updated,
          {
            role: "assistant",
            type: "audit-report" as const,
            content: "",
            data: {
              score: result.score,
              passed: result.passed,
              total: result.total,
              failed: result.failed,
              categories: result.categories,
              classifiedMap: [],
              source: url,
              latitudeInfo: result.latitudeInfo,
            },
          },
        ];
      });

      if (result.failed > 0) {
        setIsClassifying(true);
        classifyViolations(result.results, projectId)
          .then((classifiedMap) => {
            setMessages((prev) => {
              const updated = [...prev];
              const last = updated[updated.length - 1];
              if (last?.type === "audit-report" && last.data) {
                updated[updated.length - 1] = {
                  ...last,
                  data: { ...last.data, classifiedMap: Array.from(classifiedMap.entries()) },
                };
              }
              return updated;
            });
            if (result.auditHistoryId && classifiedMap.size > 0) {
              patchAuditViolationClassifications(
                result.auditHistoryId,
                Array.from(classifiedMap.values())
              ).catch((e) => console.error("Failed to persist classifications:", e));
            }
          })
          .finally(() => setIsClassifying(false));
      }

    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: `⚠ Inspection failed: ${err.message}\n\nEnsure the URL is publicly accessible and try again.`
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  async function handleApplyFixes(violations: any[], sourceCode: string) {
    if (!projectId) return;

    setMessages((prev) => [
      ...prev,
      { role: "assistant", content: "⚙ Applying auto-fixes..." },
    ]);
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
          updated[updated.length - 1] = {
            ...updated[updated.length - 1],
            content: "No changes were needed — all auto-fixable values may already be correct.",
          };
          return updated;
        });
        return;
      }

      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          type: "fix-preview",
          content: "",
          fixData: {
            fixes: fixes.map((f: any) => ({
              violation: f.violation,
              diff: f.diff,
              linesChanged: f.linesChanged,
            })),
            fixedCode,
            summary,
            suggestedFixId,
          },
        };
        return updated;
      });
    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: `⚠ Fix engine error: ${err.message}`,
        };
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
        body: JSON.stringify({
          fixes: pendingPRData.fixes.map((f) => ({ violation: f.violation, linesChanged: f.linesChanged })),
          fixedCode: pendingPRData.fixedCode,
          filePath: prFilePath.trim(),
          repoUrl: prRepoUrl.trim(),
          projectId,
          suggestedFixId: pendingPRData.suggestedFixId,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "PR creation failed");
      }
      const { prUrl } = await res.json();
      setPrResultUrl(prUrl);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `PR opened: ${prUrl}` },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `⚠ PR creation failed: ${err.message}` },
      ]);
      setShowPRModal(false);
    } finally {
      setPrLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-full w-full bg-white dark:bg-zinc-950 text-black dark:text-zinc-100">

      {/* Status bar */}
      <div className="flex items-center justify-between px-8 py-3 border-b border-vira-neutral-200 dark:border-white/5 bg-vira-neutral-50 dark:bg-black/30 shrink-0">
        <div className="flex items-center gap-3">
          <span className="w-2 h-2 rounded-full bg-vira-primary-500 animate-pulse" />
          <span className="text-xs font-semibold text-vira-primary-500 dark:text-vira-primary-400">
            Vira online
          </span>
          {projectName && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-vira-neutral-100 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/5">
              <span className="w-1.5 h-1.5 rounded-full bg-vira-primary-500 shrink-0" />
              <span className="text-[11px] font-medium text-vira-neutral-600 dark:text-zinc-400">
                {projectName}
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-4">
          {mounted && (
            <div className="flex items-center gap-4 text-xs text-vira-neutral-400 dark:text-zinc-600">
              <span>Session {uptime}</span>
              <span>{messages.filter((m) => m.role === "user").length} messages</span>
            </div>
          )}
          {messages.length > 0 && (
            <button
              onClick={clearHistory}
              className="text-xs text-vira-neutral-500 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 transition-colors"
            >
              Clear history
            </button>
          )}
        </div>
      </div>

      {/* Message area */}
      <div className="flex-1 overflow-y-auto px-8 py-8 space-y-6 min-h-0">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center gap-8 select-none max-w-2xl mx-auto">
            <div className="text-center space-y-3">
              <p className="text-6xl opacity-10">◈</p>
              <h2 className="text-2xl font-semibold text-black dark:text-white">Welcome to Counsel</h2>
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                Ask anything, or use the Inspect panel below to audit a URL or code.
              </p>
            </div>
          </div>
        )}

        {messages.map((m, i) => {
          if (m.type === "project-switch") {
            return <ProjectSwitchDivider key={i} content={m.content} />;
          }

          if (m.role === "user") {
            return (
              <div key={i} className="flex justify-end">
                <p
                  className="whitespace-pre-wrap"
                  style={{
                    backgroundColor: "var(--color-surface-1)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-lg)",
                    padding: "10px 14px",
                    maxWidth: "80%",
                    fontFamily: "var(--font-sans)",
                    fontSize: "15px",
                    lineHeight: "1.6",
                    color: "var(--ui-text-1)",
                  }}
                >
                  {m.content}
                </p>
              </div>
            );
          }

          return (
            <div key={i} className="max-w-3xl">
              <div style={{ borderLeft: "2px solid rgba(16, 185, 129, 0.4)", paddingLeft: "12px" }}>
                {m.type === "audit-report" && m.data ? (
                  <div className="space-y-2">
                    <AuditReportCard data={m.data} onApplyFixes={handleApplyFixes} />
                    {isClassifying && i === messages.length - 1 && (
                      <div className="flex items-center gap-2 pt-1 text-xs" style={{ color: "var(--ui-text-muted)" }}>
                        <span className="w-1.5 h-1.5 rounded-full bg-vira-primary-500 animate-pulse shrink-0" />
                        Vira is reviewing violations...
                      </div>
                    )}
                  </div>
                ) : m.type === "fix-preview" && m.fixData ? (
                  <FixPreviewMessage fixData={m.fixData} onOpenPR={handleOpenPR} githubConnected={githubConnected} />
                ) : m.content === "" && isLoading ? (
                  <ViraThinking />
                ) : (
                  <div style={{ fontFamily: "var(--font-serif)", fontSize: "15px", lineHeight: "1.7", color: "var(--ui-text-1)" }}>
                    <ViraMessage content={m.content} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Inspect panel */}
      <InspectPanel
        onUrlInspect={handleInspect}
        onCodeInspect={handleAuditSubmit}
      />

      {/* Chat input */}
      <div className="shrink-0 border-t" style={{ borderColor: "var(--color-border)", backgroundColor: "var(--ui-bg-1)" }}>
          <div className="max-w-3xl mx-auto px-8 py-4">
            <div
              className="relative rounded-2xl border transition-colors duration-150"
              style={{
                backgroundColor: "var(--color-surface-1)",
                borderColor: inputFocused ? "rgba(16, 185, 129, 0.6)" : "var(--color-border)",
              }}
            >
              <textarea
                ref={inputRef}
                value={input}
                rows={1}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                placeholder="Ask Vira anything about your brand..."
                autoComplete="off"
                className="w-full resize-none outline-none bg-transparent py-3 pl-4 pr-12 placeholder-vira-neutral-400 dark:placeholder-zinc-500"
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "15px",
                  lineHeight: "1.6",
                  color: "var(--ui-text-1)",
                  maxHeight: "200px",
                  overflowY: "auto",
                  display: "block",
                }}
              />
              <button
                onClick={(e) => { handleSubmit(e); }}
                disabled={isLoading || !input.trim()}
                aria-label="Send message"
                className="absolute right-3 bottom-2.5 w-8 h-8 flex items-center justify-center rounded-lg transition-all duration-150"
                style={{
                  opacity: input.trim() ? 1 : 0,
                  pointerEvents: input.trim() ? "auto" : "none",
                  color: "var(--color-vira-primary-500)",
                }}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </button>
            </div>
            <p className="text-[11px] mt-1.5 text-center" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>
              Enter to send · Shift+Enter for new line
            </p>
          </div>
        </div>

      {/* GitHub PR modal */}
      {showPRModal && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50"
          onClick={() => { if (!prLoading) setShowPRModal(false); }}
        >
          <div
            className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            {prResultUrl ? (
              <>
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-8 h-8 rounded-full bg-green-100 dark:bg-green-500/10 flex items-center justify-center shrink-0">
                    <svg className="w-4 h-4 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-base font-semibold text-black dark:text-white">Pull request opened</h3>
                </div>
                <a
                  href={prResultUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full px-4 py-3 rounded-xl bg-vira-neutral-50 dark:bg-zinc-800
                    border border-vira-neutral-200 dark:border-white/10 text-sm text-vira-primary-600
                    dark:text-vira-primary-400 font-jetbrains truncate hover:underline mb-4"
                >
                  {prResultUrl}
                </a>
                <button
                  onClick={() => setShowPRModal(false)}
                  className="w-full px-4 py-2.5 rounded-xl text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <h3 className="text-base font-semibold text-black dark:text-white mb-1">Open PR on GitHub</h3>
                <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mb-5">
                  Vira will create a branch, commit the fixed file, and open a pull request.
                </p>
                <div className="space-y-3 mb-5">
                  <div>
                    <label className="block text-xs font-semibold text-black dark:text-white mb-1">
                      Repository
                    </label>
                    <input
                      type="text"
                      value={prRepoUrl}
                      onChange={(e) => setPrRepoUrl(e.target.value)}
                      placeholder="github.com/owner/repo"
                      disabled={prLoading}
                      className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                        bg-white dark:bg-zinc-800 text-sm text-black dark:text-white
                        focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none
                        disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-black dark:text-white mb-1">
                      File path to update
                    </label>
                    <input
                      type="text"
                      value={prFilePath}
                      onChange={(e) => setPrFilePath(e.target.value)}
                      placeholder="src/styles/tokens.css"
                      disabled={prLoading}
                      className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                        bg-white dark:bg-zinc-800 text-sm text-black dark:text-white font-jetbrains
                        focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none
                        disabled:opacity-50"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowPRModal(false)}
                    disabled={prLoading}
                    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold
                      text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800
                      transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={submitPR}
                    disabled={prLoading || !prRepoUrl.trim() || !prFilePath.trim()}
                    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold
                      bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                      disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {prLoading ? "Opening PR..." : "Open PR"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}