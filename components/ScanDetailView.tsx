"use client";

import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";

interface Violation {
  _id?: string;
  rule?: string;
  category?: string;
  severity?: "high" | "medium" | "low";
  message?: string;
  suggestion?: string;
  lineNumber?: number | null;
  confidence?: number | null;
  fixType?: string;
}

interface Scan {
  _id: string;
  targetIdentifier?: string;
  createdAt: string;
  urlId?: string | null;
  complianceScore: number;
  totalViolations: number;
  violationsByCategory?: Record<string, number>;
  violations?: Violation[];
  aiSummary?: string;
  aiRecommendations?: string[];
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const time = d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${date} · ${time}`;
}

function scoreColor(score: number): string {
  if (score >= 80) return "var(--primary-500)";
  if (score >= 60) return "var(--confidence-medium)";
  return "var(--relationship-negative)";
}

function deriveTitle(identifier: string): string {
  if (!identifier) return "Untitled scan";
  try {
    const url = new URL(identifier);
    const segments = url.pathname
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    if (segments.length === 0) return url.hostname;
    const last = segments[segments.length - 1];
    const noExt = last.replace(/\.[^./]+$/, "");
    return noExt
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  } catch {
    return identifier;
  }
}

const SEVERITY_MAP: Record<string, { color: string; bg: string; label: string }> = {
  high:   { color: "var(--relationship-negative)", bg: "var(--relationship-negative-subtle)", label: "High"   },
  medium: { color: "var(--confidence-medium)",     bg: "var(--confidence-medium-subtle)",     label: "Medium" },
  low:    { color: "var(--relationship-neutral)",  bg: "var(--relationship-neutral-subtle)",  label: "Low"    },
};

function ViolationCard({ v, onFixWithCounsel }: { v: Violation; onFixWithCounsel: (v: Violation) => void }) {
  const sev = SEVERITY_MAP[v.severity ?? "low"] ?? SEVERITY_MAP.low;

  return (
    <div style={{
      padding: "var(--card-padding)",
      background: "var(--ui-fill-1)",
      border: "1px solid var(--ui-border)",
      borderRadius: "var(--card-radius)",
      display: "flex",
      flexDirection: "column",
      gap: "var(--0-75)",
    }}>
      {/* Rule name + badges row */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)", flexWrap: "wrap" }}>
        <span style={{
          fontFamily: "var(--font-mono)",
          fontSize: "var(--text-small)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
        }}>
          {v.rule}
        </span>

        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          fontWeight: 600,
          color: sev.color,
          backgroundColor: sev.bg,
          padding: "var(--chip-padding-y-sm) var(--chip-padding-x-sm)",
          borderRadius: "var(--radius-s)",
          lineHeight: 1,
        }}>
          {sev.label}
        </span>

        {v.lineNumber != null && (
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-micro)",
            color: "var(--ui-text-2)",
          }}>
            L{v.lineNumber}
          </span>
        )}
      </div>

      {v.message && (
        <p style={{
          fontFamily: "var(--font-lora)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-1)",
          margin: 0,
          lineHeight: 1.5,
        }}>
          {v.message}
        </p>
      )}

      {v.suggestion && (
        <code style={{
          display: "block",
          fontFamily: "var(--font-mono)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-1)",
          backgroundColor: "var(--ui-fill-3)",
          padding: "var(--0-5) var(--0-75)",
          borderRadius: "var(--card-radius)",
          wordBreak: "break-all",
        }}>
          {v.suggestion}
        </code>
      )}

      {v.confidence != null && (
        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
        }}>
          {Math.round(v.confidence * 100)}% confidence
        </span>
      )}

      <button
        onClick={() => onFixWithCounsel(v)}
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          color: "var(--primary-500)",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          padding: 0,
          alignSelf: "flex-start",
        }}
      >
        Fix with Counsel
      </button>
    </div>
  );
}

export default function ScanDetailView({ scan }: { scan: Scan }) {
  const router = useRouter();
  const pathname = usePathname();
  const violations = scan.violations ?? [];
  const categoryMap = scan.violationsByCategory ?? {};

  function onFixWithCounsel(v: Violation) {
    const promptText = `Help me fix this violation: ${v.rule ?? "Unknown rule"} — ${v.message ?? ""}. Suggested: ${v.suggestion ?? "no suggestion"}. From scan: /pulse/scans/${scan._id}`;
    router.replace(`${pathname}?prompt=${encodeURIComponent(promptText)}`);
  }

  const categories =
    Object.keys(categoryMap).length > 0
      ? Object.keys(categoryMap)
      : [...new Set(violations.map(v => v.category ?? "Other"))];

  return (
    <div style={{
      padding: "var(--section-gap)",
      display: "flex",
      flexDirection: "column",
      gap: "var(--section-gap)",
    }}>

      {/* HEADER */}
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-5)" }}>
        <Link
          href={
            scan.urlId
              ? `/pulse/targets/${scan.urlId}`
              : "/pulse/overview"
          }
          style={{
            display: "inline-flex",
            alignItems: "center",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            color: "var(--ui-text-2)",
            textDecoration: "none",
          }}
        >
          ← All scans
        </Link>

        <div style={{ display: "flex", alignItems: "baseline", gap: "var(--0-25)" }}>
          <h1 style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-section)",
            fontWeight: 600,
            color: "var(--ui-text-1)",
            margin: 0,
          }}>
            {deriveTitle(scan.targetIdentifier ?? "")}
          </h1>
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            fontWeight: 400,
            color: "var(--ui-text-2)",
            flexShrink: 0,
          }}>
            · {formatTimestamp(scan.createdAt)}
          </span>
        </div>

        <code style={{
          fontFamily: "var(--font-mono)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
          backgroundColor: "var(--ui-fill-3)",
          borderRadius: "var(--radius-s)",
          padding: "var(--0-5)",
          display: "block",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          {scan.targetIdentifier ?? ""}
        </code>
      </div>

      {/* METRICS */}
      <div style={{
        display: "flex",
        gap: "var(--card-gap)",
        padding: "var(--0-5) 0",
      }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            fontWeight: 600,
            color: "var(--ui-text-2)",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}>
            Compliance
          </span>
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-section)",
            fontWeight: 500,
            color: "var(--ui-text-1)",
          }}>
            {scan.complianceScore}%
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            fontWeight: 600,
            color: "var(--ui-text-2)",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}>
            Violations
          </span>
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-section)",
            fontWeight: 500,
            color: "var(--ui-text-1)",
          }}>
            {scan.totalViolations}
          </span>
        </div>
      </div>

      {/* AI SUMMARY — omit when empty */}
      {scan.aiSummary && (
        <div style={{
          padding: "var(--card-padding)",
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius)",
        }}>
          <h2 style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-label)",
            fontWeight: 600,
            color: "var(--ui-text-2)",
            margin: "0 0 var(--0-75) 0",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}>
            Summary
          </h2>
          <p style={{
            fontFamily: "var(--font-lora)",
            fontSize: "var(--text-body)",
            color: "var(--ui-text-1)",
            margin: 0,
            lineHeight: 1.6,
          }}>
            {scan.aiSummary}
          </p>
        </div>
      )}

      {/* AI RECOMMENDATIONS — omit when empty */}
      {scan.aiRecommendations && scan.aiRecommendations.length > 0 && (
        <div style={{
          padding: "var(--card-padding)",
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius)",
        }}>
          <h2 style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-label)",
            fontWeight: 600,
            color: "var(--ui-text-2)",
            margin: "0 0 var(--0-75) 0",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}>
            Recommendations
          </h2>
          <ul style={{
            margin: 0,
            paddingLeft: "var(--card-padding)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--0-5)",
          }}>
            {scan.aiRecommendations.map((rec, i) => (
              <li key={i} style={{
                fontFamily: "var(--font-lora)",
                fontSize: "var(--text-body)",
                color: "var(--ui-text-1)",
                lineHeight: 1.6,
              }}>
                {rec}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* VIOLATIONS */}
      {violations.length === 0 ? (
        <div style={{
          padding: "var(--section-gap)",
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius)",
          display: "flex",
          justifyContent: "center",
        }}>
          <p style={{
            fontFamily: "var(--font-lora)",
            fontSize: "var(--text-body)",
            color: "var(--ui-text-2)",
            margin: 0,
          }}>
            No violations found.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
          {categories.map(category => {
            const categoryViolations = violations.filter(v => v.category === category);
            if (categoryViolations.length === 0) return null;
            return (
              <div key={category}>
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--0-75)",
                  marginBottom: "var(--0-75)",
                }}>
                  <h2 style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-section)",
                    fontWeight: 600,
                    color: "var(--ui-text-1)",
                    margin: 0,
                  }}>
                    {category}
                  </h2>
                  <span style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-small)",
                    fontWeight: 600,
                    color: "var(--ui-text-2)",
                    backgroundColor: "var(--ui-fill-3)",
                    padding: "var(--chip-padding-y-sm) var(--chip-padding-x-sm)",
                    borderRadius: "var(--radius-s)",
                  }}>
                    {categoryViolations.length}
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-75)" }}>
                  {categoryViolations.map((v, i) => (
                    <ViolationCard key={v._id ?? i} v={v} onFixWithCounsel={onFixWithCounsel} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
