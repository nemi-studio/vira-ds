"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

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

function formatDelta(delta: number | null): string {
  if (delta === null) return "—";
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return "\xb10";
}

function Sparkline({ data }: { data: TrendPoint[] }) {
  if (data.length < 2) {
    return (
      <div className="flex flex-col items-center gap-3 py-8">
        <svg width="120" height="40" viewBox="0 0 120 40" fill="none">
          <polyline
            points="0,20 40,20 60,10 80,20 120,20"
            stroke="var(--color-border)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "15px",
            fontWeight: 500,
            color: "var(--ui-text-1)",
          }}
        >
          No pulse yet
        </p>
        <p
          className="text-center max-w-xs"
          style={{
            fontFamily: "var(--font-serif)",
            fontSize: "14px",
            color: "var(--ui-text-muted)",
          }}
        >
          Run a Watch audit to start tracking your brand&apos;s compliance over time.
        </p>
        <Link
          href="/history"
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: "14px",
            fontWeight: 500,
            color: "var(--color-vira-primary-500)",
          }}
        >
          Go to Watch →
        </Link>
      </div>
    );
  }

  const W = 400;
  const H = 80;
  const n = data.length;
  const points = data
    .map((d, i) => {
      const x = (i / (n - 1)) * W;
      const y = (1 - d.score / 100) * H;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      width="100%"
      height="80"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      style={{ display: "block" }}
    >
      <polyline
        points={points}
        fill="none"
        stroke="var(--color-vira-primary-500)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-28 rounded-2xl"
            style={{ backgroundColor: "var(--color-border)", opacity: 0.5 }}
          />
        ))}
      </div>
      <div
        className="h-36 rounded-2xl"
        style={{ backgroundColor: "var(--color-border)", opacity: 0.5 }}
      />
      <div
        className="h-40 rounded-2xl"
        style={{ backgroundColor: "var(--color-border)", opacity: 0.5 }}
      />
      <div
        className="h-32 rounded-2xl"
        style={{ backgroundColor: "var(--color-border)", opacity: 0.5 }}
      />
    </div>
  );
}

export function PulseDashboard() {
  const [data, setData] = useState<PulseData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/pulse")
      .then((r) => r.json())
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Skeleton />;
  if (!data) return null;

  const { trend, health, topOffenders, categoryBreakdown, lastAuditDelta, lastAuditAt } = data;

  const topCategory = categoryBreakdown[0] ?? null;
  const maxCount = categoryBreakdown.length > 0 ? Math.max(...categoryBreakdown.map((c) => c.count)) : 1;

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Brand Health */}
        <div
          className="p-6 rounded-2xl border"
          style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
        >
          <p
            className="mb-2 font-normal"
            style={{
              fontSize: "var(--text-body-4)",
              color: "var(--ui-text-muted)",
              fontFamily: "var(--font-sans)",
            }}
          >
            Brand health
          </p>
          <p
            className="text-4xl font-bold tracking-tight mb-1"
            style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
          >
            {health.status}
          </p>
          <p
            className="text-xs"
            style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
          >
            {lastAuditDelta ? `${lastAuditDelta.current}% compliance` : "No audits yet"}
          </p>
        </div>

        {/* Card 2: Since last audit */}
        <div
          className="p-6 rounded-2xl border"
          style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
        >
          <p
            className="mb-2 font-normal"
            style={{
              fontSize: "var(--text-body-4)",
              color: "var(--ui-text-muted)",
              fontFamily: "var(--font-sans)",
            }}
          >
            Since last audit
          </p>
          <p
            className="text-4xl font-bold tracking-tight mb-1"
            style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
          >
            {formatDelta(lastAuditDelta?.delta ?? null)}
          </p>
          <p
            className="text-xs"
            style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
          >
            {lastAuditAt ? timeAgo(lastAuditAt) : "—"}
          </p>
        </div>

        {/* Card 3: Biggest drift area */}
        <div
          className="p-6 rounded-2xl border"
          style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
        >
          <p
            className="mb-2 font-normal"
            style={{
              fontSize: "var(--text-body-4)",
              color: "var(--ui-text-muted)",
              fontFamily: "var(--font-sans)",
            }}
          >
            Biggest drift area
          </p>
          <p
            className="text-4xl font-bold tracking-tight mb-1 truncate"
            style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
          >
            {topCategory ? topCategory.category : "—"}
          </p>
          <p
            className="text-xs"
            style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
          >
            {topCategory ? `${topCategory.count} violations` : "No data yet"}
          </p>
        </div>
      </div>

      {/* Sparkline */}
      <div
        className="rounded-2xl border p-6"
        style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
      >
        <p
          className="text-xs font-medium mb-4"
          style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
        >
          Compliance over time
        </p>
        <Sparkline data={trend} />
      </div>

      {/* Top Offenders */}
      {topOffenders.length > 0 && (
        <div
          className="rounded-2xl border p-6"
          style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
        >
          <p
            className="text-xs font-medium mb-4"
            style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
          >
            Top offenders
          </p>
          <div>
            {topOffenders.map((o, i) => (
              <div
                key={o.rule}
                className="flex items-center gap-3 py-3"
                style={
                  i < topOffenders.length - 1
                    ? { borderBottom: "1px solid var(--color-border)" }
                    : {}
                }
              >
                {/* Severity dot */}
                <div
                  className="shrink-0 rounded-full"
                  style={{
                    width: "6px",
                    height: "6px",
                    backgroundColor:
                      o.latestSeverity === "high"
                        ? "var(--color-vira-primary-500)"
                        : o.latestSeverity === "medium"
                        ? "var(--ui-text-muted)"
                        : "var(--color-border)",
                  }}
                />
                {/* Rule name */}
                <p
                  className="flex-1 min-w-0 truncate"
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "14px",
                    fontWeight: 500,
                    color: "var(--ui-text-1)",
                  }}
                >
                  {o.rule}
                </p>
                {/* Category badge */}
                <span
                  className="shrink-0 px-2 py-0.5 rounded"
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "11px",
                    backgroundColor:
                      "color-mix(in srgb, var(--color-vira-primary-500) 15%, transparent)",
                    color: "var(--color-vira-primary-500)",
                  }}
                >
                  {o.category}
                </span>
                {/* Count */}
                <p
                  className="shrink-0"
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "13px",
                    color: "var(--ui-text-muted)",
                  }}
                >
                  {o.count} violations
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Category Breakdown */}
      {categoryBreakdown.length > 0 && (
        <div
          className="rounded-2xl border p-6"
          style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
        >
          <p
            className="text-xs font-medium mb-4"
            style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
          >
            Drift by category
          </p>
          <div className="space-y-3">
            {categoryBreakdown.map((c) => (
              <div key={c.category} className="flex items-center gap-3">
                <p
                  className="shrink-0 truncate"
                  style={{
                    width: "96px",
                    fontFamily: "var(--font-sans)",
                    fontSize: "13px",
                    color: "var(--ui-text-1)",
                  }}
                >
                  {c.category}
                </p>
                <div
                  className="flex-1 overflow-hidden"
                  style={{
                    height: "6px",
                    borderRadius: "3px",
                    backgroundColor:
                      "color-mix(in srgb, var(--color-vira-primary-500) 15%, transparent)",
                  }}
                >
                  <div
                    style={{
                      height: "6px",
                      width: `${(c.count / maxCount) * 100}%`,
                      borderRadius: "3px",
                      backgroundColor:
                        "color-mix(in srgb, var(--color-vira-primary-500) 80%, transparent)",
                      transition: "width 0.4s ease",
                    }}
                  />
                </div>
                <p
                  className="shrink-0 text-right"
                  style={{
                    width: "2rem",
                    fontFamily: "var(--font-sans)",
                    fontSize: "12px",
                    color: "var(--ui-text-muted)",
                  }}
                >
                  {c.count}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
