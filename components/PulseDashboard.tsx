"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";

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
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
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

function formatDelta(delta: number | null): string {
  if (delta === null) return "—";
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return "\xb10";
}

function Sparkline({ data }: { data: TrendPoint[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ width: 600, height: 120 });

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setDims({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  if (data.length < 2) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", padding: "32px 0" }}>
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
        <Link href="/watch" style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--primary-500)" }}>
          Go to Watch →
        </Link>
      </div>
    );
  }

  const PAD_X = 24;
  const PAD_Y = 12;
  const plotWidth = dims.width - PAD_X * 2;
  const plotHeight = dims.height - PAD_Y - 24;
  const plotBottom = PAD_Y + plotHeight;

  const n = data.length;
  const getX = (i: number) => PAD_X + (i / (n - 1)) * plotWidth;
  const getY = (score: number) => PAD_Y + plotHeight - (score / 100) * plotHeight;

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

  const scores = pts.map((p) => p.score);
  const maxScore = Math.max(...scores);
  const minScore = Math.min(...scores);
  const allSame = maxScore === minScore;
  const maxIdx = scores.indexOf(maxScore);
  const minIdx = scores.indexOf(minScore);

  const dateLabels: Array<{ x: number; label: string; key: number }> = [];
  let lastLabelX = -Infinity;
  let lastLabelStr = "";
  pts.forEach((p, i) => {
    if (p.x - lastLabelX >= 48) {
      const label = new Date(p.timestamp).toLocaleDateString("en-GB", { month: "short", day: "numeric" });
      if (label !== lastLabelStr) {
        dateLabels.push({ x: p.x, label, key: i });
        lastLabelX = p.x;
        lastLabelStr = label;
      }
    }
  });

  return (
    <div ref={containerRef} style={{ width: "100%", height: "120px" }}>
      <svg
        width={dims.width}
        height={dims.height}
        viewBox={`0 0 ${dims.width} ${dims.height}`}
        style={{ display: "block", overflow: "visible" }}
      >
        <defs>
          <linearGradient id="pulseGradient" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={dims.height}>
            <stop offset="0%" stopColor="var(--primary-500)" stopOpacity={0.3} />
            <stop offset="100%" stopColor="var(--primary-500)" stopOpacity={0} />
          </linearGradient>
        </defs>

        <polygon points={polygonPoints} fill="url(#pulseGradient)" stroke="none" />

        <polyline
          points={linePoints}
          fill="none"
          stroke="var(--primary-500)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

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

        {!allSame && (
          <>
            <circle
              cx={pts[maxIdx].x.toFixed(1)}
              cy={pts[maxIdx].y.toFixed(1)}
              r={3}
              fill="var(--primary-500)"
            />
            <text
              x={pts[maxIdx].x.toFixed(1)}
              y={(pts[maxIdx].y - 8).toFixed(1)}
              fontFamily="var(--font-jakarta)"
              fontSize="var(--text-micro)"
              fontWeight={500}
              fill="var(--primary-500)"
              textAnchor="middle"
            >
              {maxScore}%
            </text>
            <circle
              cx={pts[minIdx].x.toFixed(1)}
              cy={pts[minIdx].y.toFixed(1)}
              r={3}
              fill="var(--ui-text-2)"
              fillOpacity={0.6}
            />
            <text
              x={pts[minIdx].x.toFixed(1)}
              y={(pts[minIdx].y + 14).toFixed(1)}
              fontFamily="var(--font-jakarta)"
              fontSize="var(--text-micro)"
              fill="var(--ui-text-2)"
              textAnchor="middle"
            >
              {minScore}%
            </text>
          </>
        )}
      </svg>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse" style={{ display: "flex", flexDirection: "column", gap: "var(--card-gap)" }}>
      <div className="pulse-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--card-gap)" }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ height: "120px", borderRadius: "var(--card-radius-metric)", background: "var(--ui-fill-3)" }} />
        ))}
      </div>
      {[144, 160, 128].map((h, i) => (
        <div key={i} style={{ height: `${h}px`, borderRadius: "var(--card-radius-metric)", background: "var(--ui-fill-3)" }} />
      ))}
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: "var(--ui-fill-2)",
  border: "1px solid var(--ui-border)",
  borderRadius: "var(--card-radius-metric)",
  padding: "16px",
  display: "flex",
  flexDirection: "column",
  gap: "var(--card-gap)",
  overflow: "visible",
};

const cardLabelStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  fontWeight: 400,
  color: "var(--ui-text-2)",
  margin: 0,
};

const cardValueStyle: React.CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-display)",
  fontWeight: 500,
  color: "var(--ui-text-1)",
  lineHeight: "var(--line-height-tight)",
  paddingBottom: "4px",
  overflow: "visible",
  margin: 0,
};

const cardSubLabelStyle: React.CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  fontWeight: 400,
  color: "var(--ui-text-2)",
  margin: 0,
};

const sectionStyle: React.CSSProperties = {
  background: "var(--ui-fill-2)",
  border: "1px solid var(--ui-border)",
  borderRadius: "var(--card-radius-metric)",
  padding: "16px",
};

const sectionLabelStyle: React.CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  fontWeight: 500,
  color: "var(--ui-text-2)",
  marginBottom: "12px",
  margin: "0 0 12px 0",
};

export function PulseDashboard() {
  const [data, setData] = useState<PulseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  function load() {
    setLoading(true);
    setError(false);
    fetch("/api/pulse")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  if (loading) return <Skeleton />;

  if (error || !data) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", padding: "64px 24px", textAlign: "center" }}>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
          Couldn't load Pulse
        </p>
        <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
          Something went wrong fetching your brand data.
        </p>
        <Button variant="text" onClick={load}>Try again →</Button>
      </div>
    );
  }

  const { trend, health, topOffenders, categoryBreakdown, lastAuditDelta, lastAuditAt } = data;

  const topCategory = categoryBreakdown[0] ?? null;
  const totalViolations = categoryBreakdown.reduce((sum, c) => sum + c.count, 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--card-gap)" }}>
      <style>{`
        .pulse-kpi-grid { grid-template-columns: repeat(3, 1fr); }
        @media (max-width: 1024px) { .pulse-kpi-grid { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 640px)  { .pulse-kpi-grid { grid-template-columns: 1fr; } }
      `}</style>

      {/* KPI Cards */}
      <div className="pulse-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--card-gap)" }}>

        {/* Card 1: Brand Health */}
        <div style={cardStyle}>
          <p style={cardLabelStyle}>
            Brand health
            <span style={{ color: "var(--primary-500)" }}>
              <Icon name="cognition_2" size={20} />
            </span>
          </p>
          <p style={cardValueStyle}>{health.status}</p>
          <p style={cardSubLabelStyle}>
            {lastAuditDelta ? `${lastAuditDelta.current}% compliance` : "No audits yet"}
          </p>
        </div>

        {/* Card 2: Since last audit */}
        <div style={cardStyle}>
          <p style={cardLabelStyle}>
            Since last audit
            <InfoTooltip text="Change in total violations compared to your previous audit. Negative is better." />
            <span style={{ color: "var(--primary-500)" }}>
              <Icon name="cognition_2" size={20} />
            </span>
          </p>
          <p style={cardValueStyle}>{formatDelta(lastAuditDelta?.delta ?? null)}</p>
          <p style={cardSubLabelStyle}>{lastAuditAt ? timeAgo(lastAuditAt) : "—"}</p>
        </div>

        {/* Card 3: Biggest drift area */}
        <div style={cardStyle}>
          <p style={cardLabelStyle}>
            Biggest drift area
            <span style={{ color: "var(--primary-500)" }}>
              <Icon name="stat_minus_1" size={20} />
            </span>
          </p>
          <p style={{ ...cardValueStyle, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {topCategory ? topCategory.category : "—"}
          </p>
          <p style={cardSubLabelStyle}>
            {topCategory ? `${topCategory.count} violations` : "No data yet"}
          </p>
        </div>

      </div>

      {/* Sparkline */}
      <div style={sectionStyle}>
        <p style={sectionLabelStyle}>Compliance over time</p>
        <Sparkline data={trend} />
      </div>

      {/* Top Offenders */}
      <div style={sectionStyle}>
        <p style={sectionLabelStyle}>Top offenders</p>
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
            {topOffenders.map((o, i) => (
              <div
                key={o.rule}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px 0",
                  borderBottom: i < topOffenders.length - 1 ? "1px solid var(--ui-border)" : "none",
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
          </div>
        )}
      </div>

      {/* Category Breakdown */}
      <div style={sectionStyle}>
        <p style={sectionLabelStyle}>
          Drift by category{totalViolations > 0 && ` · ${totalViolations} total`}
        </p>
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

    </div>
  );
}
