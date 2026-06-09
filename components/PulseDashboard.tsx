"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Button, Chip, IconButton } from "@/components/ui";
import { LockedSection } from "@/components/LockedSection";
import { useProject } from "@/lib/context/ProjectContext";

// ── Interfaces (unchanged) ───────────────────────────────────────────────────

interface TrendPoint {
  timestamp: string;
  score: number;
  passed: number;
  failed: number;
}

interface Offender {
  rule: string;
  category: string;
  count: number;
  latestSeverity: string;
}

interface CategoryItem {
  category: string;
  count: number;
}

interface PulseData {
  trend: TrendPoint[];
  health: { status: string };
  topOffenders: Offender[];
  categoryBreakdown: CategoryItem[];
  lastAuditDelta: { current: number; previous: number | null; delta: number | null } | null;
  lastAuditAt: string | null;
  recentScans?: Array<{
    _id: string;
    targetIdentifier: string;
    complianceScore: number;
    totalViolations: number;
    createdAt: string;
  }>;
}

interface Project {
  _id: string;
  name: string;
  isDefault: boolean;
}

// ── Helpers (unchanged) ──────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatDelta(delta: number | null): string {
  if (delta === null) return "—";
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return "\xb10";
}

function InfoTooltip({ text }: { text: string }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  return (
    <span
      style={{ position: "relative", cursor: "default", marginLeft: "4px", display: "inline-flex", alignItems: "center", verticalAlign: "middle" }}
      onMouseEnter={(e) => {
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setPos({ top: rect.top + rect.height / 2, left: rect.right + 8 });
      }}
      onMouseLeave={() => setPos(null)}
    >
      <span style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)", fontFamily: "var(--font-jakarta)", lineHeight: 1, userSelect: "none" }}>ⓘ</span>
      {pos && (
        <div style={{
          position: "fixed",
          top: pos.top,
          left: pos.left,
          transform: "translateY(-50%)",
          background: "var(--ui-text-1)",
          color: "var(--ui-fill-1)",
          borderRadius: "6px",
          padding: "6px 10px",
          fontSize: "var(--text-small)",
          fontFamily: "var(--font-jakarta)",
          maxWidth: "220px",
          zIndex: 9999,
          pointerEvents: "none",
          lineHeight: "var(--line-height-ui)",
        }}>
          {text}
        </div>
      )}
    </span>
  );
}

// ── New helpers ──────────────────────────────────────────────────────────────

function healthColor(status: string): string {
  if (status === "Stable") return "var(--primary-500)";
  if (status === "Drifting") return "var(--color-vira-accent-500)";
  if (status === "Critical") return "var(--color-destructive)";
  return "var(--ui-text-2)";
}

function filterByPeriod(trend: TrendPoint[], period: string): TrendPoint[] {
  if (period === "all") return trend;
  const days = period === "7d" ? 7 : period === "30d" ? 30 : 90;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return trend.filter((p) => new Date(p.timestamp).getTime() >= cutoff);
}

function computeInsights(
  trend: TrendPoint[],
  categoryBreakdown: CategoryItem[],
  period: string,
  lastAuditAt: string | null,
): string[] {
  const filtered = filterByPeriod(trend, period);
  const label = period === "all" ? "this period" : `the last ${period}`;
  const insights: string[] = [];

  if (!lastAuditAt || filtered.length === 0) {
    insights.push(
      `No audits found in ${label}. Head to Watch to run a scan and refresh your Pulse data.`
    );
    return insights;
  }

  if (filtered.length >= 2) {
    const first = filtered[0].score;
    const last = filtered[filtered.length - 1].score;
    const delta = last - first;
    const topCat = categoryBreakdown[0];
    if (delta <= -10) {
      insights.push(
        `Compliance has dropped ${Math.abs(delta)}% over ${label}.${topCat ? ` ${topCat.category} is the primary driver — ${topCat.count} violations detected.` : ""}`
      );
    } else if (delta >= 5) {
      insights.push(`Brand health has improved ${delta}% since your last token sync. Keep it up.`);
    }
  }

  const totalViolations = categoryBreakdown.reduce((s, c) => s + c.count, 0);
  if (totalViolations > 0 && categoryBreakdown.length > 0) {
    const top = categoryBreakdown[0];
    const pct = Math.round((top.count / totalViolations) * 100);
    if (pct >= 35) {
      insights.push(
        `${top.category} accounts for ${pct}% of all violations. Consider reviewing your ${top.category.toLowerCase()} token rules in Memory.`
      );
    }
  }

  if (insights.length === 0) {
    const avg = Math.round(filtered.reduce((s, p) => s + p.score, 0) / filtered.length);
    insights.push(
      `Average compliance score is ${avg}% over ${label}. ${avg >= 80 ? "Your brand health looks solid." : "Consider running targeted audits to improve."}`
    );
  }

  return insights.slice(0, 3);
}

// ── ViraMark ─────────────────────────────────────────────────────────────────

function ViraMark() {
  return (
    <svg width="14" height="10" viewBox="0 0 16 12" fill="none" style={{ flexShrink: 0, marginTop: "3px" }}>
      <path d="M2 2L8 10L14 2" stroke="var(--primary-500)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── ComplianceChart ──────────────────────────────────────────────────────────

function ComplianceChart({ data }: { data: TrendPoint[] }) {
  const [dims, setDims] = useState({ width: 700, height: 320 });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);

  // Callback ref — fires whenever the SVG container mounts or unmounts,
  // so the observer is always attached to the actual DOM element even when
  // the component transitions from the empty-state placeholder to the chart.
  useEffect(() => {
    if (!containerEl) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setDims({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [containerEl]);

  if (data.length < 2) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", gap: "var(--0-75)", padding: "var(--3) 0" }}>
        <svg width="120" height="40" viewBox="0 0 120 40" fill="none">
          <polyline
            points="0,20 40,20 60,10 80,20 120,20"
            stroke="var(--ui-border)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
          No pulse yet
        </p>
        <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", textAlign: "center", maxWidth: "280px", margin: 0 }}>
          Run a Watch audit to start tracking your brand&apos;s compliance over time.
        </p>
        <Link href="/pulse/watch" style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--primary-500)" }}>
          Go to Watch →
        </Link>
      </div>
    );
  }

  const Y_LABELS = [100, 75, 50, 25, 0];
  const PAD_LEFT = 36;
  const PAD_RIGHT = 12;
  const PAD_TOP = 16;
  const PAD_BOTTOM = 28;
  const plotWidth = dims.width - PAD_LEFT - PAD_RIGHT;
  const plotHeight = dims.height - PAD_TOP - PAD_BOTTOM;
  const plotBottom = PAD_TOP + plotHeight;
  const n = data.length;

  const getX = (i: number) => PAD_LEFT + (i / Math.max(n - 1, 1)) * plotWidth;
  const getY = (score: number) => PAD_TOP + plotHeight - (score / 100) * plotHeight;

  const pts = data.map((d, i) => ({
    x: getX(i),
    y: getY(d.score),
    score: d.score,
    timestamp: d.timestamp,
  }));

  const linePoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const polygonPoints = [
    ...pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
    `${pts[pts.length - 1].x.toFixed(1)},${plotBottom}`,
    `${pts[0].x.toFixed(1)},${plotBottom}`,
  ].join(" ");

  const dateLabels: Array<{ x: number; label: string; key: number }> = [];
  let lastLabelX = -Infinity;
  let lastLabelStr = "";
  pts.forEach((p, i) => {
    if (p.x - lastLabelX >= 60) {
      const label = new Date(p.timestamp).toLocaleDateString("en-GB", { month: "short", day: "numeric" });
      if (label !== lastLabelStr) {
        dateLabels.push({ x: p.x, label, key: i });
        lastLabelX = p.x;
        lastLabelStr = label;
      }
    }
  });

  function handleMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    let closestIdx = 0;
    let closestDist = Infinity;
    pts.forEach((p, i) => {
      const d = Math.abs(p.x - mouseX);
      if (d < closestDist) { closestDist = d; closestIdx = i; }
    });
    setHoveredIdx(closestDist < 40 ? closestIdx : null);
  }

  const hPt = hoveredIdx !== null ? pts[hoveredIdx] : null;

  return (
    <div ref={setContainerEl} style={{ width: "100%", height: "320px", position: "relative" }}>
      <svg
        width={dims.width}
        height={dims.height}
        viewBox={`0 0 ${dims.width} ${dims.height}`}
        style={{ display: "block", overflow: "visible", cursor: "crosshair" }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id="pulseGrad" gradientUnits="userSpaceOnUse" x1="0" y1={PAD_TOP} x2="0" y2={plotBottom}>
            <stop offset="0%" stopColor="var(--primary-500)" stopOpacity={0.18} />
            <stop offset="100%" stopColor="var(--primary-500)" stopOpacity={0} />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {Y_LABELS.map((val) => (
          <line
            key={val}
            x1={PAD_LEFT}
            y1={getY(val).toFixed(1)}
            x2={dims.width - PAD_RIGHT}
            y2={getY(val).toFixed(1)}
            stroke="var(--ui-border)"
            strokeOpacity={0.4}
            strokeWidth={1}
            strokeDasharray={val === 0 ? undefined : "3 3"}
          />
        ))}

        {/* Y axis labels */}
        {Y_LABELS.map((val) => (
          <text
            key={val}
            x={(PAD_LEFT - 6).toFixed(1)}
            y={getY(val).toFixed(1)}
            fontFamily="var(--font-jakarta)"
            fontSize="var(--text-micro)"
            fill="var(--ui-text-2)"
            textAnchor="end"
            dominantBaseline="middle"
          >
            {val}
          </text>
        ))}

        {/* Fill */}
        <polygon points={polygonPoints} fill="url(#pulseGrad)" stroke="none" />

        {/* Line */}
        <polyline
          points={linePoints}
          fill="none"
          stroke="var(--primary-500)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Hover crosshair */}
        {hPt && (
          <line
            x1={hPt.x.toFixed(1)}
            y1={PAD_TOP}
            x2={hPt.x.toFixed(1)}
            y2={plotBottom}
            stroke="var(--ui-border)"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
        )}

        {/* Audit event markers */}
        {pts.map((p, i) => (
          <circle
            key={i}
            cx={p.x.toFixed(1)}
            cy={p.y.toFixed(1)}
            r={hoveredIdx === i ? 5 : 3}
            fill="var(--primary-500)"
            fillOpacity={hoveredIdx === i ? 1 : 0.45}
          />
        ))}

        {/* Date labels */}
        {dateLabels.map(({ x, label, key }) => (
          <text
            key={key}
            x={x.toFixed(1)}
            y={plotBottom + 16}
            fontFamily="var(--font-jakarta)"
            fontSize="var(--text-micro)"
            fill="var(--ui-text-2)"
            textAnchor="middle"
          >
            {label}
          </text>
        ))}
      </svg>

      {/* Hover tooltip */}
      {hPt && hoveredIdx !== null && (
        <div style={{
          position: "absolute",
          top: Math.max(4, hPt.y - 44),
          left: hPt.x,
          transform: "translateX(-50%)",
          background: "var(--ui-text-1)",
          color: "var(--ui-fill-1)",
          borderRadius: "6px",
          padding: "5px 10px",
          fontSize: "var(--text-small)",
          fontFamily: "var(--font-jakarta)",
          pointerEvents: "none",
          whiteSpace: "nowrap",
          zIndex: 10,
          lineHeight: "var(--line-height-ui)",
        }}>
          <span style={{ fontWeight: 500 }}>{pts[hoveredIdx].score}%</span>
          <span style={{ opacity: 0.6, marginLeft: "6px" }}>
            {new Date(pts[hoveredIdx].timestamp).toLocaleDateString("en-GB", { month: "short", day: "numeric", year: "numeric" })}
          </span>
        </div>
      )}
    </div>
  );
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function Skeleton() {
  return (
    <div className="animate-pulse" style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
      <div style={{ height: "44px", background: "var(--ui-fill-3)", borderRadius: 0 }} />
      <div style={{ height: "440px", background: "var(--ui-fill-3)", borderRadius: "var(--card-radius-metric)" }} />
      {[56, 56].map((h, i) => (
        <div key={i} style={{ height: `${h}px`, background: "var(--ui-fill-3)", borderRadius: "var(--card-radius-metric)" }} />
      ))}
    </div>
  );
}

// ── RecentScanRow ─────────────────────────────────────────────────────────────

function RecentScanRow({
  scan,
  isLast,
}: {
  scan: {
    _id: string;
    targetIdentifier: string;
    complianceScore: number;
    totalViolations: number;
    createdAt: string;
  };
  isLast: boolean;
}) {
  return (
    <Link
      href={`/pulse/scans/${scan._id}`}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "12px",
        padding: "12px 0",
        borderBottom: isLast ? "none" : "1px solid var(--ui-border)",
        textDecoration: "none",
        color: "inherit",
      }}
    >
      <p style={{
        flex: 1,
        minWidth: 0,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-secondary)",
        fontWeight: 500,
        color: "var(--ui-text-1)",
        margin: 0,
      }}>
        {scan.targetIdentifier}
      </p>
      <p style={{
        flexShrink: 0,
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-secondary)",
        color: "var(--ui-text-2)",
        margin: 0,
        whiteSpace: "nowrap",
      }}>
        {timeAgo(scan.createdAt)} · {scan.totalViolations} violation{scan.totalViolations !== 1 ? "s" : ""} · score {scan.complianceScore}
      </p>
    </Link>
  );
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PERIOD_OPTIONS: Array<{ label: string; value: string }> = [
  { label: "7 days", value: "7d" },
  { label: "30 days", value: "30d" },
  { label: "90 days", value: "90d" },
  { label: "All time", value: "all" },
];

const DISPLAY_OPTIONS = [
  "Overall score",
  "Typography",
  "Colors",
  "Size",
  "Spacing",
  "Radius",
  "Motion",
  "Other",
];

// ── PulseDashboard ────────────────────────────────────────────────────────────

export function PulseDashboard({ plan = "free" }: { plan?: "free" | "pro" | "enterprise" }) {
  // Data state (unchanged)
  const [data, setData] = useState<PulseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // New state
  const { projectId: contextProjectId } = useProject();
  const [projects, setProjects] = useState<Project[]>([]);
  const [retryCount, setRetryCount] = useState(0);
  // Local project selection for the Compliance history chart — independent of global nav
  const [tableProjectId, setTableProjectId] = useState<string | null>(contextProjectId);
  const [chartTrend, setChartTrend] = useState<TrendPoint[]>([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartPeriod, setChartPeriod] = useState("30d");
  const [displayCategories, setDisplayCategories] = useState<string[]>(["Overall score"]);
  const [offenderPeriod, setOffenderPeriod] = useState("30d");
  const [categoryPeriod, setCategoryPeriod] = useState("30d");
  const [offendersOpen, setOffendersOpen] = useState(false);
  const offendersInitialised = useRef(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [recentScansOpen, setRecentScansOpen] = useState(true);
  const [showProjectMenu, setShowProjectMenu] = useState(false);
  const [showPeriodMenu, setShowPeriodMenu] = useState(false);
  const [showDisplayMenu, setShowDisplayMenu] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const projectMenuRef = useRef<HTMLDivElement>(null);
  const periodMenuRef = useRef<HTMLDivElement>(null);
  const displayMenuRef = useRef<HTMLDivElement>(null);

  // Click-outside closes all dropdowns
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (projectMenuRef.current && !projectMenuRef.current.contains(e.target as Node)) setShowProjectMenu(false);
      if (periodMenuRef.current && !periodMenuRef.current.contains(e.target as Node)) setShowPeriodMenu(false);
      if (displayMenuRef.current && !displayMenuRef.current.contains(e.target as Node)) setShowDisplayMenu(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    setData(null);
    setLoading(true);
    setError(false);
    offendersInitialised.current = false;
    const url = contextProjectId ? `/api/pulse?projectId=${contextProjectId}` : "/api/pulse";
    fetch(url)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [contextProjectId, retryCount]);

  // Auto-expand Top offenders when the most recent score is below 100
  useEffect(() => {
    if (!data || offendersInitialised.current) return;
    offendersInitialised.current = true;
    const score = data.lastAuditDelta?.current ?? (data.trend.length > 0 ? data.trend[data.trend.length - 1].score : null);
    if (score !== null && score < 100) setOffendersOpen(true);
  }, [data]);

  // Fetch projects for project selector
  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((ps: Project[]) => setProjects(ps))
      .catch(() => {});
  }, []);

  // When the global nav project changes, reset the chart dropdown to match
  useEffect(() => {
    setTableProjectId(contextProjectId);
  }, [contextProjectId]);

  // Keep chartTrend in sync with main data when table project matches global
  useEffect(() => {
    if (!data) return;
    if (tableProjectId === contextProjectId) setChartTrend(data.trend);
  }, [data, tableProjectId, contextProjectId]);

  // Fetch chart data independently when the table project differs from global
  useEffect(() => {
    if (!tableProjectId || tableProjectId === contextProjectId) return;
    setChartLoading(true);
    fetch(`/api/pulse?projectId=${tableProjectId}`)
      .then((r) => r.json())
      .then((d) => setChartTrend(d.trend ?? []))
      .catch(() => {})
      .finally(() => setChartLoading(false));
  }, [tableProjectId, contextProjectId]);

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  }

  if (loading) return <Skeleton />;

  if (error || !data) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", padding: "64px 24px", textAlign: "center" }}>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
          Couldn&apos;t load Pulse
        </p>
        <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
          Something went wrong fetching your brand data.
        </p>
        <Button variant="text" onClick={() => setRetryCount((n) => n + 1)}>Try again →</Button>
      </div>
    );
  }

  const { trend, health, topOffenders, categoryBreakdown, lastAuditDelta, lastAuditAt, recentScans } = data;
  const topCategory = categoryBreakdown[0] ?? null;
  const totalViolations = categoryBreakdown.reduce((sum, c) => sum + c.count, 0);
  const filteredTrend = filterByPeriod(chartTrend, chartPeriod);
  const insights = computeInsights(trend, categoryBreakdown, chartPeriod, lastAuditAt);
  const tableProject = projects.find((p) => p._id === tableProjectId);
  const periodLabel = PERIOD_OPTIONS.find((p) => p.value === chartPeriod)?.label ?? "30 days";

  const deltaStr = formatDelta(lastAuditDelta?.delta ?? null);
  const deltaDisplay = deltaStr === "—" ? "—" : `${deltaStr}%`;
  const currentScore = lastAuditDelta?.current ?? (trend.length > 0 ? trend[trend.length - 1].score : null);

  const menuItemStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    width: "100%",
    textAlign: "left",
    padding: "var(--0-5) var(--0-75)",
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-secondary)",
    color: "var(--ui-text-1)",
    borderRadius: "var(--radius-xs)",
    border: "none",
    background: "transparent",
    cursor: "pointer",
  };

  const dropdownPanelStyle: React.CSSProperties = {
    position: "absolute",
    top: "calc(100% + 4px)",
    right: 0,
    background: "var(--ui-bg-1)",
    border: "1px solid var(--color-border)",
    borderRadius: "10px",
    padding: "4px",
    minWidth: "160px",
    zIndex: 30,
    boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
  };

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

  return (
    <>
      <style>{`
        @media print {
          .vira-print-hide { display: none !important; }
          .vira-print-expand { display: block !important; overflow: visible !important; max-height: none !important; }
          .vira-pulse-sidebar, nav, header { display: none !important; }
        }
      `}</style>

      <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>

        {/* ── Part 2: Compliance (hero chart) ──────────────────────────────── */}
        <div style={{
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius-metric)",
          padding: "var(--card-padding)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--card-gap)",
        }}>

          {/* Chart header row */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <p style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-section)",
              fontWeight: 500,
              color: "var(--ui-text-1)",
              margin: 0,
            }}>
              Compliance
            </p>

            <div className="vira-print-hide" style={{ display: "flex", alignItems: "center", gap: "var(--0-5)" }}>

              {/* Project selector — local to the chart, does not change global nav */}
              <div ref={projectMenuRef} style={{ position: "relative" }}>
                <Button
                  variant="ghost"
                  icon="expand_more"
                  iconPosition="right"
                  onClick={() => setShowProjectMenu((v) => !v)}
                  loading={chartLoading}
                >
                  {tableProject?.name ?? "All projects"}
                </Button>
                {showProjectMenu && (
                  <div style={{ ...dropdownPanelStyle, minWidth: "180px" }}>
                    {projects.map((p) => (
                      <button
                        key={p._id}
                        type="button"
                        style={{
                          ...menuItemStyle,
                          fontWeight: p._id === tableProjectId ? 600 : 400,
                          color: p._id === tableProjectId ? "var(--primary-500)" : "var(--ui-text-1)",
                        }}
                        onClick={() => {
                          setTableProjectId(p._id);
                          setShowProjectMenu(false);
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Timeline selector */}
              <div ref={periodMenuRef} style={{ position: "relative" }}>
                <Button
                  variant="ghost"
                  icon="expand_more"
                  iconPosition="right"
                  onClick={() => setShowPeriodMenu((v) => !v)}
                >
                  {periodLabel}
                </Button>
                {showPeriodMenu && (
                  <div style={dropdownPanelStyle}>
                    {PERIOD_OPTIONS.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        style={{
                          ...menuItemStyle,
                          fontWeight: chartPeriod === o.value ? 600 : 400,
                          color: chartPeriod === o.value ? "var(--primary-500)" : "var(--ui-text-1)",
                        }}
                        onClick={() => { setChartPeriod(o.value); setShowPeriodMenu(false); }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Display selector (multi-select) */}
              <div ref={displayMenuRef} style={{ position: "relative" }}>
                <Button
                  variant="ghost"
                  icon="expand_more"
                  iconPosition="right"
                  onClick={() => setShowDisplayMenu((v) => !v)}
                >
                  {displayCategories.length === 1 ? displayCategories[0] : `${displayCategories.length} series`}
                </Button>
                {showDisplayMenu && (
                  <div style={{ ...dropdownPanelStyle, minWidth: "180px" }}>
                    {DISPLAY_OPTIONS.map((opt) => {
                      const active = displayCategories.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          style={{
                            ...menuItemStyle,
                            gap: "8px",
                            fontWeight: active ? 600 : 400,
                            color: active ? "var(--primary-500)" : "var(--ui-text-1)",
                          }}
                          onClick={() => {
                            setDisplayCategories((prev) =>
                              prev.includes(opt)
                                ? prev.length > 1 ? prev.filter((c) => c !== opt) : prev
                                : [...prev, opt]
                            );
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                        >
                          <span style={{
                            width: "14px",
                            height: "14px",
                            borderRadius: "3px",
                            border: `1.5px solid ${active ? "var(--primary-500)" : "var(--ui-border)"}`,
                            background: active ? "var(--primary-500)" : "transparent",
                            flexShrink: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}>
                            {active && (
                              <span className="material-symbols-rounded" style={{ fontSize: "11px", color: "white", lineHeight: 1 }}>check</span>
                            )}
                          </span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Chart */}
          <ComplianceChart data={filteredTrend} />

          {/* AI insight cards */}
          {insights.length > 0 && (
            <div style={{ display: "flex", gap: "var(--card-gap)" }}>
              {insights.map((insight, i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    background: "var(--ui-fill-2)",
                    border: "1px solid var(--ui-border)",
                    borderRadius: "var(--card-radius-list)",
                    padding: "var(--1)",
                    display: "flex",
                    gap: "10px",
                    alignItems: "flex-start",
                  }}
                >
                  <ViraMark />
                  <p style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-secondary)",
                    color: "var(--ui-text-1)",
                    margin: 0,
                    lineHeight: "var(--line-height-ui)",
                  }}>
                    {insight}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Metric footer */}
          <div style={{
            display: "flex",
            gap: "var(--card-gap)",
            alignItems: "flex-start",
            borderTop: "1px solid var(--ui-border)",
            paddingTop: "var(--card-padding)",
          }}>
            {/* Brand health */}
            <div style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              gap: "var(--0-5)",
              alignItems: "flex-start",
            }}>
              <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", fontWeight: 400 }}>
                Brand health
              </span>
              <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", color: "var(--ui-text-1)", fontWeight: 500 }}>
                {currentScore != null ? `${currentScore}%` : "—"}
              </span>
            </div>

            {/* Since last audit */}
            <div style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              gap: "var(--0-5)",
              alignItems: "flex-start",
            }}>
              <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", fontWeight: 400 }}>
                Since last audit
                <InfoTooltip text="Change in compliance score compared to your previous audit." />
              </span>
              <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", color: "var(--ui-text-1)", fontWeight: 500 }}>
                {deltaDisplay}
              </span>
            </div>

            {/* Biggest drift */}
            <div style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              gap: "var(--0-5)",
              alignItems: "flex-start",
            }}>
              <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", fontWeight: 400 }}>
                Biggest drift
              </span>
              <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", color: "var(--ui-text-1)", fontWeight: 500 }}>
                {topCategory ? topCategory.category : "—"}
              </span>
            </div>
          </div>
        </div>

        {/* ── Part 3: Top offenders (collapsible) ─────────────────────────── */}
        {plan === "free" ? (
          <LockedSection
            title="Top offenders"
            description="See exactly which tokens are causing the most compliance failures."
            onUpgrade={handleUpgrade}
          />
        ) : (
        <div style={{
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius-metric)",
          overflow: "hidden",
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 16px",
          }}>
            <span style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              fontWeight: 500,
              color: "var(--ui-text-2)",
            }}>
              Top offenders
            </span>
            <div className="vira-print-hide" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {(["7d", "30d", "90d"] as const).map((p) => (
                <Chip
                  key={p}
                  variant="filter"
                  size="sm"
                  active={offenderPeriod === p}
                  onClick={() => setOffenderPeriod(p)}
                >
                  {p}
                </Chip>
              ))}
              <IconButton
                icon={offendersOpen ? "expand_less" : "expand_more"}
                onClick={() => setOffendersOpen((v) => !v)}
              />
            </div>
          </div>

          {offendersOpen && (
            <div className="vira-print-expand" style={{ padding: "0 16px 16px" }}>
              {topOffenders.length === 0 ? (
                <div style={{ padding: "16px 0", textAlign: "center" }}>
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
                    No offenders detected
                  </p>
                  <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
                    Your last audit found no repeated violations. Keep it up.
                  </p>
                </div>
              ) : (
                <div>
                  {topOffenders.slice(0, 10).map((o, i) => (
                    <div
                      key={o.rule}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        padding: "12px 0",
                        borderBottom: i < Math.min(topOffenders.length, 10) - 1 ? "1px solid var(--ui-border)" : "none",
                      }}
                    >
                      <div style={{
                        width: "6px",
                        height: "6px",
                        borderRadius: "50%",
                        flexShrink: 0,
                        backgroundColor:
                          o.latestSeverity === "high"
                            ? "var(--primary-500)"
                            : o.latestSeverity === "medium"
                            ? "var(--ui-text-2)"
                            : "var(--ui-border)",
                      }} />
                      <p style={{
                        flex: 1,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        fontWeight: 500,
                        color: "var(--ui-text-1)",
                        margin: 0,
                      }}>
                        {o.rule}
                      </p>
                      <span style={{
                        flexShrink: 0,
                        padding: "2px 8px",
                        borderRadius: "4px",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-small)",
                        backgroundColor: "color-mix(in srgb, var(--primary-500) 15%, transparent)",
                        color: "var(--primary-500)",
                      }}>
                        {o.category}
                      </span>
                      <p style={{
                        flexShrink: 0,
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        color: "var(--ui-text-2)",
                        margin: 0,
                      }}>
                        {o.count} violations
                      </p>
                    </div>
                  ))}
                  {topOffenders.length > 10 && (
                    <button
                      type="button"
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "center",
                        padding: "10px",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        color: "var(--primary-500)",
                        background: "transparent",
                        border: "none",
                        cursor: "pointer",
                        marginTop: "4px",
                      }}
                    >
                      Show {topOffenders.length - 10} more
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* ── Part 4: Drift by category (collapsible) ──────────────────────── */}
        {plan === "free" ? (
          <LockedSection
            title="Drift by category"
            description="Understand which design categories need the most attention."
            onUpgrade={handleUpgrade}
          />
        ) : (
        <div style={{
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius-metric)",
          overflow: "hidden",
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 16px",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                fontWeight: 500,
                color: "var(--ui-text-2)",
              }}>
                Drift by category
              </span>
              {totalViolations > 0 && (
                <span style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  color: "var(--ui-text-2)",
                  background: "var(--ui-fill-3)",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "4px",
                  padding: "1px 6px",
                }}>
                  {totalViolations}
                </span>
              )}
            </div>
            <div className="vira-print-hide" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {(["7d", "30d", "90d"] as const).map((p) => (
                <Chip
                  key={p}
                  variant="filter"
                  size="sm"
                  active={categoryPeriod === p}
                  onClick={() => setCategoryPeriod(p)}
                >
                  {p}
                </Chip>
              ))}
              <IconButton
                icon={categoryOpen ? "expand_less" : "expand_more"}
                onClick={() => setCategoryOpen((v) => !v)}
              />
            </div>
          </div>

          {categoryOpen && (
            <div className="vira-print-expand" style={{ padding: "0 16px 16px" }}>
              {categoryBreakdown.length === 0 ? (
                <div style={{ padding: "16px 0", textAlign: "center" }}>
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
                    No drift data yet
                  </p>
                  <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
                    Run an audit to see how your brand is holding up across categories.
                  </p>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {categoryBreakdown.map((c) => (
                    <div key={c.category} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <p style={{
                        width: "96px",
                        flexShrink: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        color: "var(--ui-text-1)",
                        margin: 0,
                      }}>
                        {c.category}
                      </p>
                      <div style={{
                        flex: 1,
                        height: "6px",
                        borderRadius: "3px",
                        overflow: "hidden",
                        backgroundColor: "color-mix(in srgb, var(--primary-500) 15%, transparent)",
                      }}>
                        <div style={{
                          height: "6px",
                          width: `${(c.count / Math.max(totalViolations, 1)) * 100}%`,
                          borderRadius: "3px",
                          backgroundColor: "color-mix(in srgb, var(--primary-500) 80%, transparent)",
                          transition: "width 0.4s ease",
                        }} />
                      </div>
                      <p style={{
                        flexShrink: 0,
                        width: "2rem",
                        textAlign: "right",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-small)",
                        color: "var(--ui-text-2)",
                        margin: 0,
                      }}>
                        {c.count}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* ── Part 5: Recent scans ────────────────────────────────────────── */}
        <div style={{
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius-metric)",
          overflow: "hidden",
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 16px",
          }}>
            <span style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              fontWeight: 500,
              color: "var(--ui-text-2)",
            }}>
              Recent scans
            </span>
            <IconButton
              icon={recentScansOpen ? "expand_less" : "expand_more"}
              onClick={() => setRecentScansOpen((v) => !v)}
            />
          </div>

          {recentScansOpen && (
            <div style={{ padding: "0 16px 16px" }}>
              {!recentScans || recentScans.length === 0 ? (
                <div style={{ padding: "16px 0", textAlign: "center" }}>
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
                    No scans yet
                  </p>
                  <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
                    Add a URL in Watch to start monitoring.
                  </p>
                </div>
              ) : (
                <div>
                  {recentScans.map((scan, i) => (
                    <RecentScanRow
                      key={scan._id}
                      scan={scan}
                      isLast={i === recentScans.length - 1}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Toast */}
        {toastMsg && (
          <div style={{
            position: "fixed",
            bottom: "24px",
            left: "50%",
            transform: "translateX(-50%)",
            background: "var(--ui-text-1)",
            color: "var(--ui-fill-1)",
            borderRadius: "40px",
            padding: "10px 20px",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            fontWeight: 500,
            zIndex: 100,
            pointerEvents: "none",
            whiteSpace: "nowrap",
          }}>
            {toastMsg}
          </div>
        )}
      </div>
    </>
  );
}
