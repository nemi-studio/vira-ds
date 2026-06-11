"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useProject } from "@/lib/context/ProjectContext";
import { getDetailedAuditHistory } from "@/app/actions/audit";
import ProvenanceBadge from "@/components/ProvenanceBadge";
import PageHeader from "@/components/PageHeader";
import FilterControl from "@/components/FilterControl";

interface ScanRow {
  _id: string;
  targetIdentifier?: string;
  complianceScore: number;
  totalViolations: number;
  createdAt: string;
  source?: "watch" | "counsel" | "manual";
}

// ── Filter constants ──────────────────────────────────────────────────────────

const SOURCE_FILTER_ITEMS = [
  { id: "watch",   label: "Watch",   icon: "schedule" },
  { id: "counsel", label: "Counsel", icon: "chat" },
  { id: "manual",  label: "Manual",  icon: "play_arrow" },
  { id: "unknown", label: "Unknown", icon: "help" },
] as const;

const DATE_RANGE_ITEMS = [
  { id: "all" as const, label: "All time" },
  { id: "30d" as const, label: "Last 30 days" },
  { id: "7d"  as const, label: "Last 7 days" },
  { id: "24h" as const, label: "Last 24 hours" },
] as const;

const SECTION_HEADER: React.CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-small)",
  fontWeight: 500,
  color: "var(--ui-text-2)",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  padding: "var(--0-5) var(--0-75) var(--0-25) var(--0-75)",
  margin: 0,
};

const DIVIDER: React.CSSProperties = {
  height: "1px",
  background: "var(--ui-border)",
  margin: "var(--0-25) 0",
};

const CLEAR_ITEM: React.CSSProperties = {
  display: "block",
  width: "100%",
  padding: "var(--0-5) var(--0-75)",
  background: "transparent",
  border: "none",
  borderRadius: "var(--radius-sm)",
  cursor: "pointer",
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-small)",
  color: "var(--ui-text-2)",
  textAlign: "left",
  textDecoration: "none",
};

function menuItemStyle(checked: boolean): React.CSSProperties {
  return {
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
    width: "100%",
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${date} · ${time}`;
}

function scoreColor(score: number): string {
  if (score >= 80) return "var(--primary-500)";
  if (score >= 60) return "var(--confidence-medium)";
  return "var(--relationship-negative)";
}

// ── ScanRow ───────────────────────────────────────────────────────────────────

function ScanRow({ scan }: { scan: ScanRow }) {
  const router = useRouter();
  const [hovered, setHovered] = useState(false);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => router.push(`/pulse/scans/${scan._id}`)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") router.push(`/pulse/scans/${scan._id}`); }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--0-75)",
        padding: "var(--0-75) var(--1)",
        background: hovered ? "var(--ui-fill-2)" : "transparent",
        transition: "background 150ms ease",
        cursor: "pointer",
        borderBottom: "1px solid var(--ui-border)",
      }}
    >
      <ProvenanceBadge source={scan.source} />

      <span style={{
        flex: 1,
        fontFamily: "var(--font-mono)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-1)",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        minWidth: 0,
      }}>
        {scan.targetIdentifier ?? "—"}
      </span>

      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-2)",
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}>
        {formatTimestamp(scan.createdAt)}
      </span>

      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        fontWeight: 500,
        color: scoreColor(scan.complianceScore),
        whiteSpace: "nowrap",
        flexShrink: 0,
        minWidth: "3ch",
        textAlign: "right",
      }}>
        {scan.complianceScore}%
      </span>

      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-2)",
        whiteSpace: "nowrap",
        flexShrink: 0,
        minWidth: "7ch",
        textAlign: "right",
      }}>
        {scan.totalViolations} {scan.totalViolations === 1 ? "violation" : "violations"}
      </span>
    </div>
  );
}

// ── ScansListView ─────────────────────────────────────────────────────────────

export default function ScansListView({ userId }: { userId: string }) {
  const { projectId } = useProject();
  const searchParams = useSearchParams();
  const urlFilter = searchParams.get("url") ?? undefined;

  const [scans, setScans] = useState<ScanRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<Set<string>>(new Set());
  const [dateRange, setDateRange] = useState<"all" | "24h" | "7d" | "30d">("all");

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    getDetailedAuditHistory(
      userId,
      projectId,
      50,
      urlFilter,
      sourceFilter.size > 0 ? Array.from(sourceFilter) : undefined,
      dateRange !== "all" ? dateRange : undefined
    )
      .then((data) => setScans(data as ScanRow[]))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [userId, projectId, urlFilter, sourceFilter, dateRange]);

  const filterActiveCount =
    (urlFilter ? 1 : 0) +
    sourceFilter.size +
    (dateRange !== "all" ? 1 : 0);

  const subtitle = urlFilter
    ? (scans[0]?.targetIdentifier ? `Scans for ${scans[0].targetIdentifier}` : "Scans for this URL")
    : "All scans for this project, latest first.";

  const filterControl = (
    <FilterControl activeCount={filterActiveCount} align="right">
      {/* URL filter — only when ?url= param is set */}
      {urlFilter && (
        <>
          <p style={SECTION_HEADER}>URL</p>
          <div style={{
            padding: "var(--0-25) var(--0-75)",
            fontFamily: "var(--font-mono)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-1)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}>
            {scans[0]?.targetIdentifier ?? urlFilter}
          </div>
          <Link href="/pulse/scans" style={CLEAR_ITEM}>Clear URL filter</Link>
          <div style={DIVIDER} />
        </>
      )}

      {/* Source */}
      <p style={SECTION_HEADER}>Source</p>
      {SOURCE_FILTER_ITEMS.map(({ id, label, icon }) => {
        const checked = sourceFilter.has(id);
        return (
          <button
            key={id}
            type="button"
            role="menuitemcheckbox"
            aria-checked={checked}
            onClick={() => setSourceFilter(prev => {
              const s = new Set(prev);
              s.has(id) ? s.delete(id) : s.add(id);
              return s;
            })}
            style={menuItemStyle(checked)}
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

      <div style={DIVIDER} />

      {/* Date range */}
      <p style={SECTION_HEADER}>Date range</p>
      {DATE_RANGE_ITEMS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="menuitemradio"
          aria-checked={dateRange === id}
          onClick={() => setDateRange(id)}
          style={menuItemStyle(dateRange === id)}
        >
          <span style={{ flex: 1 }}>{label}</span>
        </button>
      ))}

      {/* Clear all — only when filters are active beyond URL (URL has its own clear) */}
      {(sourceFilter.size > 0 || dateRange !== "all") && (
        <>
          <div style={DIVIDER} />
          <button
            type="button"
            onClick={() => { setSourceFilter(new Set()); setDateRange("all"); }}
            style={CLEAR_ITEM}
          >
            Clear filters
          </button>
        </>
      )}
    </FilterControl>
  );

  return (
    <>
      <PageHeader
        primary="Pulse"
        secondary="Scans"
        filterSlot={filterControl}
      />
      <div style={{ padding: "var(--1) var(--1-5)" }}>
        {loading ? (
          <div style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", padding: "var(--1) 0" }}>
            Loading…
          </div>
        ) : !projectId ? (
          <div style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", padding: "var(--1) 0" }}>
            No project selected.
          </div>
        ) : (
          <>
            {scans.length === 0 ? (
              <div style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "var(--0-75)",
                padding: "var(--3) var(--1-5)",
              }}>
                <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                  <rect x="7" y="4" width="26" height="32" rx="3" stroke="var(--ui-border)" strokeWidth="1.5" />
                  <line x1="12" y1="13" x2="28" y2="13" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
                  <line x1="12" y1="19" x2="28" y2="19" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
                  <line x1="12" y1="25" x2="22" y2="25" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <div style={{ textAlign: "center" }}>
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 var(--0-5)" }}>
                    {urlFilter ? "No scans for this URL" : "No scans yet"}
                  </p>
                  <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", maxWidth: "280px", textAlign: "center", margin: 0 }}>
                    {urlFilter
                      ? "This URL hasn't been scanned yet."
                      : "Run a scan from Watch or Counsel to start tracking compliance."}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 var(--1)" }}>
                  {subtitle}
                </p>
                <div style={{ borderTop: "1px solid var(--ui-border)" }}>
                  {scans.map((scan) => (
                    <ScanRow key={scan._id} scan={scan} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
