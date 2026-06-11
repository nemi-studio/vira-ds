"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid,
} from "recharts";
import { BRAND } from "@/constants/brand";

interface ScanSummary {
  _id: string;
  complianceScore: number;
  totalViolations: number;
  createdAt: string;
}

interface Target {
  _id: string;
  url: string;
  addedAt: string;
  createdAt: string;
  lastScannedAt?: string | null;
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${date} · ${time}`;
}

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function scoreColor(score: number): string {
  if (score >= 80) return "var(--primary-500)";
  if (score >= 60) return "var(--confidence-medium)";
  return "var(--relationship-negative)";
}

const METRIC_LABEL_STYLE = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-small)",
  fontWeight: 600,
  color: "var(--ui-text-2)",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
};

const METRIC_VALUE_STYLE = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-page-title)",
  fontWeight: 700,
  color: "var(--ui-text-1)",
};

const DIVIDER_STYLE = {
  alignSelf: "stretch",
  borderLeft: "1px solid var(--ui-border)",
};

function ComplianceChart({ scans }: { scans: ScanSummary[] }) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  const colors = {
    grid:          dark ? "#ffffff0f" : "#f0f0f0",
    tick:          dark ? "#52525b"   : "#a3a3a3",
    tooltipBg:     dark ? "#18181b"   : "#ffffff",
    tooltipBorder: dark ? "#ffffff0f" : "#f5f5f5",
    stroke:        BRAND.green,
  };

  const data = [...scans].reverse().map((s) => ({
    date:  formatShortDate(s.createdAt),
    score: s.complianceScore,
  }));

  if (scans.length < 2) {
    return (
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "var(--section-gap)",
        background: "var(--ui-fill-2)",
        border: "1px solid var(--ui-border)",
        borderRadius: "var(--card-radius)",
      }}>
        <p style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-2)",
          margin: 0,
        }}>
          Run at least 2 scans to see the compliance trajectory.
        </p>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
      <div style={{
        background: colors.tooltipBg,
        border: `1px solid ${colors.tooltipBorder}`,
        borderRadius: "var(--radius-s)",
        padding: "var(--0-5) var(--0-75)",
      }}>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: colors.tick, margin: "0 0 var(--0-25)" }}>
          {d.date}
        </p>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 600, color: colors.stroke, margin: 0 }}>
          {d.score}%
        </p>
      </div>
    );
  };

  return (
    <div style={{ height: "200px", width: "100%" }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="complianceGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%"  stopColor={colors.stroke} stopOpacity={dark ? 0.2 : 0.15} />
              <stop offset="95%" stopColor={colors.stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={colors.grid} />
          <XAxis
            dataKey="date"
            tick={{ fontFamily: "var(--font-jakarta)", fontSize: 11, fill: colors.tick }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tickFormatter={(v) => `${v}%`}
            tick={{ fontFamily: "var(--font-jakarta)", fontSize: 11, fill: colors.tick }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ stroke: colors.grid, strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey="score"
            stroke={colors.stroke}
            strokeWidth={2}
            fill="url(#complianceGradient)"
            dot={false}
            activeDot={{ r: 4, fill: colors.stroke, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function TargetDetailView({
  target,
  scans,
}: {
  target: Target;
  scans: ScanSummary[];
}) {
  const latest = scans[0] ?? null;
  const scanCount = scans.length;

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
          href="/pulse/watch"
          style={{
            display: "inline-flex",
            alignItems: "center",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            color: "var(--ui-text-2)",
            textDecoration: "none",
          }}
        >
          ← Watch
        </Link>

        <h1 style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-page-title)",
          fontWeight: 600,
          color: "var(--ui-text-1)",
          margin: 0,
          wordBreak: "break-all",
        }}>
          {target.url}
        </h1>

        <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
          Tracking since {formatTimestamp(target.addedAt)}
        </p>
        <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
          {target.lastScannedAt ? `Last scanned ${formatTimestamp(target.lastScannedAt)}` : "Never scanned"}
        </p>
      </div>

      {/* SUMMARY — omit when no scans */}
      {latest && (
        <div style={{
          display: "flex",
          gap: "var(--section-gap)",
          padding: "var(--card-padding)",
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius)",
          alignItems: "flex-start",
        }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
            <span style={METRIC_LABEL_STYLE}>Latest score</span>
            <span style={{ ...METRIC_VALUE_STYLE, color: scoreColor(latest.complianceScore) }}>
              {latest.complianceScore}%
            </span>
          </div>
          <div style={DIVIDER_STYLE} />
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
            <span style={METRIC_LABEL_STYLE}>Violations</span>
            <span style={METRIC_VALUE_STYLE}>{latest.totalViolations}</span>
          </div>
          <div style={DIVIDER_STYLE} />
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
            <span style={METRIC_LABEL_STYLE}>Total scans</span>
            <span style={METRIC_VALUE_STYLE}>{scanCount}</span>
          </div>
        </div>
      )}

      {/* TRAJECTORY */}
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-75)" }}>
        <h2 style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-section)",
          fontWeight: 600,
          color: "var(--ui-text-1)",
          margin: 0,
        }}>
          Compliance trajectory
        </h2>
        <ComplianceChart scans={scans} />
        <Link
          href={`/pulse/scans?url=${target._id}`}
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            color: "var(--primary-500)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          View all scans for this URL →
        </Link>
      </div>

    </div>
  );
}
