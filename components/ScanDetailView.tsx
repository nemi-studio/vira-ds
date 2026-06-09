"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui";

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
  deviation?: number | null;
  foundValue?: string | null;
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
  tolerancesAtScan?: Record<string, number>;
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

function toggleSet<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

const SEVERITY_MAP: Record<string, { color: string; bg: string; label: string }> = {
  high:   { color: "var(--relationship-negative)", bg: "var(--relationship-negative-subtle)", label: "High"   },
  medium: { color: "var(--confidence-medium)",     bg: "var(--confidence-medium-subtle)",     label: "Medium" },
  low:    { color: "var(--relationship-neutral)",  bg: "var(--relationship-neutral-subtle)",  label: "Low"    },
};

const CATEGORY_ICONS: Record<string, string> = {
  Colors:     "colors",
  Typography: "title",
  Size:       "height",
  Spacing:    "align_justify_space_between",
  Radius:     "line_curve",
  Motion:     "animation",
  Other:      "adjust",
};

const HEX_PATTERN = /^#[0-9a-f]{3,8}$/i;

const SEVERITY_ITEMS = [
  { id: "high",   label: "High",   icon: "error"   },
  { id: "medium", label: "Medium", icon: "warning" },
  { id: "low",    label: "Low",    icon: "info"    },
] as const;

function ViolationCard({
  v,
  onFixWithCounsel,
  tolerances,
}: {
  v: Violation;
  onFixWithCounsel: (v: Violation) => void;
  tolerances?: Record<string, number>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const sev = SEVERITY_MAP[v.severity ?? "low"] ?? SEVERITY_MAP.low;

  const tolerance = v.category && tolerances ? tolerances[v.category] : undefined;
  const showDeviationPill = v.deviation != null && tolerance != null;
  const overage = showDeviationPill ? v.deviation! - tolerance! : 0;
  const isHex = v.foundValue ? HEX_PATTERN.test(v.foundValue) : false;
  const categoryIcon = CATEGORY_ICONS[v.category ?? "Other"] ?? "adjust";

  const codeStyle = {
    fontFamily: "var(--font-mono)",
    fontSize: "var(--text-small)",
    color: "var(--ui-text-1)",
    backgroundColor: "var(--ui-fill-3)",
    borderRadius: "var(--radius-s)",
    padding: "var(--0-25) var(--0-5)",
    lineHeight: 1.4,
  };

  const metaParts: string[] = [];
  if (v.confidence != null) metaParts.push(`${Math.round(v.confidence * 100)}% confidence`);
  if (v.lineNumber != null) metaParts.push(`Line ${v.lineNumber}`);
  if (v.deviation != null) metaParts.push(`Raw deviation ${v.deviation.toFixed(2)}%`);

  return (
    <div style={{
      background: "var(--ui-fill-1)",
      border: "1px solid var(--ui-border)",
      borderRadius: "var(--card-radius)",
      overflow: "hidden",
    }}>
      {/* Collapsed header row — full row clickable */}
      <div
        onClick={() => setExpanded(prev => !prev)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        style={{
          padding: "var(--card-padding)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--0-5)",
          cursor: "pointer",
          backgroundColor: isHovered ? "var(--ui-fill-2)" : "transparent",
          transition: "background-color 150ms ease",
        }}
      >
        {/* Left: category icon + two-section frame or suggestion-only */}
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--0-5)",
          flexWrap: "wrap",
          flex: 1,
          minWidth: 0,
        }}>
          <span
            className="material-symbols-rounded"
            style={{ fontSize: 14, color: "var(--ui-text-2)", flexShrink: 0, lineHeight: 1 }}
          >
            {categoryIcon}
          </span>
          {v.foundValue ? (
            <>
              {isHex && (
                <span style={{
                  display: "inline-block",
                  width: 14,
                  height: 14,
                  borderRadius: "var(--radius-xs)",
                  background: v.foundValue,
                  border: "1px solid var(--ui-border)",
                  flexShrink: 0,
                }} />
              )}
              <code style={codeStyle}>{v.foundValue}</code>
              <span
                className="material-symbols-rounded"
                style={{ fontSize: 14, color: "var(--ui-text-2)", flexShrink: 0, lineHeight: 1 }}
              >
                arrow_forward
              </span>
              {v.suggestion && <code style={codeStyle}>{v.suggestion}</code>}
            </>
          ) : v.suggestion ? (
            <code style={codeStyle}>{v.suggestion}</code>
          ) : null}
        </div>

        {/* Right: signal badge + chevron */}
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)", flexShrink: 0 }}>
          {showDeviationPill ? (
            <span style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              fontWeight: 500,
              color: "var(--ui-text-1)",
              backgroundColor: "var(--ui-fill-3)",
              padding: "var(--chip-padding-y-sm) var(--chip-padding-x-sm)",
              borderRadius: "var(--radius-s)",
              lineHeight: 1,
              whiteSpace: "nowrap",
            }}>
              +{overage.toFixed(1)}% over tolerance
            </span>
          ) : (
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
          )}
          <span
            className="material-symbols-rounded"
            style={{
              fontSize: 18,
              color: "var(--ui-text-2)",
              transform: expanded ? "rotate(0deg)" : "rotate(-90deg)",
              transition: "transform 150ms ease",
              userSelect: "none",
              lineHeight: 1,
            }}
          >
            expand_more
          </span>
        </div>
      </div>

      {/* Expanded section */}
      {expanded && (
        <div style={{
          borderTop: "1px solid var(--ui-border)",
          padding: "var(--0-75) var(--card-padding) var(--card-padding)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--0-5)",
        }}>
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

          {metaParts.length > 0 && (
            <span style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              color: "var(--ui-text-2)",
            }}>
              {metaParts.join(" · ")}
            </span>
          )}

          <button
            onClick={(e) => { e.stopPropagation(); onFixWithCounsel(v); }}
            title="Fix with Counsel"
            aria-label="Fix with Counsel"
            style={{
              display: "inline-flex",
              alignItems: "center",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "var(--0-25)",
              alignSelf: "flex-start",
            }}
          >
            <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--primary-500)", lineHeight: 1 }}>
              psychology
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function ScanDetailView({ scan }: { scan: Scan }) {
  const router = useRouter();
  const pathname = usePathname();
  const violations = scan.violations ?? [];
  const categoryMap = scan.violationsByCategory ?? {};

  const [severityFilter, setSeverityFilter] = useState<Set<string>>(new Set());
  const [categoryFilter, setCategoryFilter] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    function handleClick(e: MouseEvent) {
      if (!filtersRef.current?.contains(e.target as Node)) setFiltersOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFiltersOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [filtersOpen]);

  function onFixWithCounsel(v: Violation) {
    const promptText = `Help me fix this violation: ${v.rule ?? "Unknown rule"} — ${v.message ?? ""}. Suggested: ${v.suggestion ?? "no suggestion"}. From scan: /pulse/scans/${scan._id}`;
    router.replace(`${pathname}?prompt=${encodeURIComponent(promptText)}`);
  }

  const allCategories =
    Object.keys(categoryMap).length > 0
      ? Object.keys(categoryMap)
      : [...new Set(violations.map(v => v.category ?? "Other"))];

  const filteredViolations = violations.filter(v => {
    if (severityFilter.size > 0 && !severityFilter.has(v.severity ?? "")) return false;
    if (categoryFilter.size > 0 && !categoryFilter.has(v.category ?? "")) return false;
    if (searchQuery.trim() && !v.rule?.toLowerCase().includes(searchQuery.toLowerCase().trim())) return false;
    return true;
  });

  return (
    <div style={{
      padding: "var(--section-gap)",
      display: "flex",
      flexDirection: "column",
      gap: "var(--section-gap)",
    }}>

      {/* HEADER */}
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-5)" }}>
        {/* Title row: back arrow + baseline-aligned title group */}
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)" }}>
          <Link
            href={
              scan.urlId
                ? `/pulse/targets/${scan.urlId}`
                : "/pulse/overview"
            }
            title="Back to all scans"
            aria-label="Back to all scans"
            style={{
              display: "inline-flex",
              alignItems: "center",
              color: "var(--ui-text-2)",
              textDecoration: "none",
              padding: "var(--0-25)",
            }}
          >
            <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--ui-text-2)", lineHeight: 1 }}>
              arrow_back
            </span>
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
        </div>

        <code
          title={scan.targetIdentifier}
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-2)",
            backgroundColor: "var(--ui-fill-3)",
            borderRadius: "var(--radius-s)",
            padding: "var(--0-5)",
            display: "inline-block",
            maxWidth: "100%",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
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
        <>
          {/* FILTER BAR */}
          <div style={{ padding: "var(--0-5) 0", display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
            {/* Row 1 — search */}
            <div style={{ maxWidth: "var(--filter-input-max-width)" }}>
              <Input
                placeholder="Search rules..."
                value={searchQuery}
                onChange={setSearchQuery}
              />
            </div>
            {/* Row 2 — filter trigger */}
            <div ref={filtersRef} style={{ position: "relative", flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setFiltersOpen(prev => !prev)}
                aria-haspopup="true"
                aria-expanded={filtersOpen}
                aria-label="Filter violations"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "var(--ui-fill-2)",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-md)",
                  width: 30,
                  height: 30,
                  cursor: "pointer",
                  color: "var(--ui-text-1)",
                  position: "relative",
                }}
              >
                <span
                  className="material-symbols-rounded"
                  style={{ fontVariationSettings: "'FILL' 0", fontSize: "var(--text-body)" }}
                >
                  tune
                </span>
                {(severityFilter.size + categoryFilter.size) > 0 && (
                  <span style={{
                    position: "absolute",
                    top: "calc(-1 * var(--0-25))",
                    right: "calc(-1 * var(--0-25))",
                    background: "var(--primary-500)",
                    color: "var(--ui-fill-1)",
                    borderRadius: "var(--radius-pill)",
                    padding: "0 var(--0-25)",
                    fontSize: "var(--text-small)",
                    fontWeight: 500,
                    minWidth: "var(--1)",
                    textAlign: "center",
                    lineHeight: 1,
                  }}>
                    {severityFilter.size + categoryFilter.size}
                  </span>
                )}
              </button>

              {filtersOpen && (() => {
                const sectionHeaderStyle = {
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  fontWeight: 500,
                  color: "var(--ui-text-2)",
                  textTransform: "uppercase" as const,
                  letterSpacing: "0.04em",
                  padding: "var(--0-5) var(--0-75) var(--0-25) var(--0-75)",
                  margin: 0,
                };
                return (
                  <div
                    role="menu"
                    style={{
                      position: "absolute",
                      top: "100%",
                      left: 0,
                      marginTop: "var(--0-5)",
                      background: "var(--ui-fill-1)",
                      border: "1px solid var(--ui-border)",
                      borderRadius: "var(--radius-md)",
                      padding: "var(--0-5)",
                      minWidth: "240px",
                      zIndex: 20,
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--0-25)",
                      boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                    }}
                  >
                    <p style={sectionHeaderStyle}>Severity</p>
                    {SEVERITY_ITEMS.map(({ id, label, icon }) => {
                      const checked = severityFilter.has(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={checked}
                          onClick={() => setSeverityFilter(toggleSet(severityFilter, id))}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "var(--0-75)",
                            padding: "var(--0-5) var(--0-75)",
                            background: checked ? "var(--ui-fill-3)" : "transparent",
                            border: "none",
                            borderRadius: "var(--radius-sm)",
                            cursor: "pointer",
                            fontFamily: "var(--font-jakarta)",
                            fontSize: "var(--text-secondary)",
                            color: "var(--ui-text-1)",
                            textAlign: "left",
                          }}
                        >
                          <span
                            className="material-symbols-rounded"
                            style={{
                              fontVariationSettings: checked ? "'FILL' 1" : "'FILL' 0",
                              fontSize: "var(--text-body)",
                              transition: "font-variation-settings 150ms ease",
                            }}
                          >
                            {icon}
                          </span>
                          <span style={{ flex: 1 }}>{label}</span>
                        </button>
                      );
                    })}

                    <div style={{ height: "1px", background: "var(--ui-border)", margin: "var(--0-25) 0" }} />

                    <p style={sectionHeaderStyle}>Category</p>
                    {allCategories.map(cat => {
                      const checked = categoryFilter.has(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={checked}
                          onClick={() => setCategoryFilter(toggleSet(categoryFilter, cat))}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "var(--0-75)",
                            padding: "var(--0-5) var(--0-75)",
                            background: checked ? "var(--ui-fill-3)" : "transparent",
                            border: "none",
                            borderRadius: "var(--radius-sm)",
                            cursor: "pointer",
                            fontFamily: "var(--font-jakarta)",
                            fontSize: "var(--text-secondary)",
                            color: "var(--ui-text-1)",
                            textAlign: "left",
                          }}
                        >
                          <span
                            className="material-symbols-rounded"
                            style={{
                              fontVariationSettings: checked ? "'FILL' 1" : "'FILL' 0",
                              fontSize: "var(--text-body)",
                              transition: "font-variation-settings 150ms ease",
                            }}
                          >
                            {CATEGORY_ICONS[cat] ?? "adjust"}
                          </span>
                          <span style={{ flex: 1 }}>{cat}</span>
                        </button>
                      );
                    })}

                    {(severityFilter.size + categoryFilter.size) > 0 && (
                      <button
                        type="button"
                        onClick={() => { setSeverityFilter(new Set()); setCategoryFilter(new Set()); }}
                        style={{
                          padding: "var(--0-5) var(--0-75)",
                          background: "transparent",
                          border: "none",
                          borderRadius: "var(--radius-sm)",
                          cursor: "pointer",
                          fontFamily: "var(--font-jakarta)",
                          fontSize: "var(--text-small)",
                          color: "var(--ui-text-2)",
                          textAlign: "left",
                        }}
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* VIOLATION GROUPS or zero-match state */}
          {filteredViolations.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--0-25)" }}>
              <p style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                fontWeight: 400,
                color: "var(--ui-text-2)",
                margin: 0,
              }}>
                No violations match your filters.
              </p>
              <button
                onClick={() => {
                  setSeverityFilter(new Set());
                  setCategoryFilter(new Set());
                  setSearchQuery("");
                }}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--primary-500)",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
              {allCategories.map(category => {
                const categoryViolations = filteredViolations.filter(v => v.category === category);
                if (categoryViolations.length === 0) return null;
                const isCollapsed = collapsedCategories.has(category);
                return (
                  <div key={category}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setCollapsedCategories(toggleSet(collapsedCategories, category))}
                      onKeyDown={(e) => e.key === "Enter" && setCollapsedCategories(toggleSet(collapsedCategories, category))}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--0-5)",
                        marginBottom: "var(--0-75)",
                        cursor: "pointer",
                      }}
                    >
                      <span
                        className="material-symbols-rounded"
                        style={{
                          fontSize: 18,
                          color: "var(--ui-text-2)",
                          transform: isCollapsed ? "rotate(-90deg)" : "rotate(0deg)",
                          transition: "transform 150ms ease",
                          userSelect: "none",
                          lineHeight: 1,
                        }}
                      >
                        expand_more
                      </span>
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

                    {!isCollapsed && (
                      <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-75)" }}>
                        {categoryViolations.map((v, i) => (
                          <ViolationCard
                            key={v._id ?? i}
                            v={v}
                            onFixWithCounsel={onFixWithCounsel}
                            tolerances={scan.tolerancesAtScan}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
