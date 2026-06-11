"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useTheme } from "next-themes";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid,
} from "recharts";
import { getRecentAuditLogs } from "@/app/actions/audit";
import { BRAND } from "@/constants/brand";

export function SystemPulse() {
  const { user, isLoaded } = useUser();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme } = useTheme();

  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  // ── Theme-aware colour tokens ──────────────────────────────
  const colors = {
    grid: dark ? "#ffffff0f" : "#f0f0f0",
    tick: dark ? "#52525b" : "#a3a3a3",
    cursor: dark ? "#ffffff14" : "#f0f0f0",
    tooltipBg: dark ? "#18181b" : "#ffffff",
    tooltipBorder: dark ? "#ffffff0f" : "#f5f5f5",
    currentScore: dark ? "#e4e4e7" : "#404040",
    headingMuted: dark ? "#52525b" : "#d4d4d4",
    subheading: dark ? "#a1a1aa" : "#737373",
    border: dark ? "#ffffff08" : "#f5f5f5",
  };

  useEffect(() => {
    if (!isLoaded || !user?.id) return;

    async function fetchData() {
      if (!user?.id) return; // ← Add this guard

      try {
        const history = await getRecentAuditLogs(user.id);
        setData(history);
      } catch (err) {
        console.error("Failed to load audit history:", err);
        setData([]);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [isLoaded, user?.id]);

  if (!isLoaded || loading) {
    return (
      <div className="w-full h-64 rounded-2xl border flex items-center justify-center animate-pulse"
        style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
        <span className="text-vira-body-sm font-bold uppercase tracking-widest text-vira-neutral-300 dark:text-zinc-600">
          Loading Pulse...
        </span>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="w-full h-64 flex flex-col items-center justify-center gap-5">
        <svg width="120" height="40" viewBox="0 0 120 40" fill="none" aria-hidden="true">
          <path
            d="M0 20 H48 C52 20 54 8 60 8 C66 8 68 20 72 20 H120"
            stroke="var(--color-border)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="text-center max-w-xs">
          <p
            className="font-medium mb-1.5"
            style={{ fontFamily: "var(--font-sans)", fontSize: "15px", color: "var(--ui-text-1)" }}
          >
            No pulse yet
          </p>
          <p
            className="mb-3 leading-relaxed"
            style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-muted)" }}
          >
            Run a Watch audit to start tracking your brand&apos;s compliance over time.
          </p>
          <Link
            href="/pulse/watch"
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "14px",
              fontWeight: 500,
              color: "var(--color-vira-primary-500)",
              textDecoration: "none",
            }}
          >
            Go to Watch →
          </Link>
        </div>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
      <div
        style={{ backgroundColor: colors.tooltipBg, borderColor: colors.tooltipBorder }}
        className="p-3 rounded-xl border"
      >
        <p className="text-vira-label font-black uppercase tracking-widest mb-1"
          style={{ color: colors.tick }}>
          {d.date}
        </p>
        <p className="text-vira-body-sm font-bold mb-2"
          style={{ color: colors.subheading }}>
          Target: <span style={{ color: colors.currentScore }}>{d.target}</span>
        </p>
        <div className="flex items-center gap-3">
          <span className="text-vira-display-sm font-black tracking-tighter text-vira-primary-500">
            {d.score}%
          </span>
          <div className="flex flex-col">
            <span className="text-vira-label font-bold text-vira-primary-500">{d.passed} Pass</span>
            <span className="text-vira-label font-bold text-vira-accent-500">{d.failed} Fail</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full">
      {/* Header */}
      <div className="mb-4 pb-4 flex justify-between items-end border-b"
        style={{ borderColor: colors.border }}>
        <div>
          <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] mb-0.5"
            style={{ color: colors.headingMuted }}>
            System Pulse
          </h2>
          <p className="text-vira-body-md font-bold" style={{ color: colors.subheading }}>
            Historical Pulse Trend
          </p>
        </div>
        <div className="text-right">
          <p className="text-vira-display-sm font-black tracking-tighter leading-none"
            style={{ color: colors.currentScore }}>
            {data[data.length - 1]?.score}%
          </p>
          <p className="text-vira-label font-black uppercase tracking-widest text-vira-primary-500 mt-1">
            Current Pulse
          </p>
        </div>
      </div>

      {/* Chart */}
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={BRAND.green} stopOpacity={dark ? 0.2 : 0.3} />
                <stop offset="95%" stopColor={BRAND.green} stopOpacity={0} />
              </linearGradient>
            </defs>

            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke={colors.grid}
            />
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: colors.tick, fontWeight: 800 }}
              dy={10}
            />
            <YAxis
              domain={[0, 100]}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: colors.tick, fontWeight: 800 }}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{ stroke: colors.cursor, strokeWidth: 2 }}
            />
            <Area
              type="monotone"
              dataKey="score"
              stroke={BRAND.green}
              strokeWidth={4}
              fillOpacity={1}
              fill="url(#colorScore)"
              activeDot={{ r: 6, fill: dark ? "#18181b" : "#fff", stroke: BRAND.green, strokeWidth: 3 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}