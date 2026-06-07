"use client";

import Link from "next/link";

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

function deltaDisplay(current: number, previous: number): { text: string; color: string } {
  const diff = current - previous;
  if (diff > 0) return { text: `+${diff}`, color: "var(--relationship-positive)" };
  if (diff < 0) return { text: `${diff}`, color: "var(--relationship-negative)" };
  return { text: "±0", color: "var(--ui-text-2)" };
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
          href="/pulse/overview"
          style={{
            display: "inline-flex",
            alignItems: "center",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            color: "var(--ui-text-2)",
            textDecoration: "none",
          }}
        >
          ← Overview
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

        <p style={{
          fontFamily: "var(--font-lora)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-2)",
          margin: 0,
        }}>
          Tracking since {formatTimestamp(target.addedAt)}
        </p>

        <p style={{
          fontFamily: "var(--font-lora)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-2)",
          margin: 0,
        }}>
          {target.lastScannedAt
            ? `Last scanned ${formatTimestamp(target.lastScannedAt)}`
            : "Never scanned"}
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

      {/* SCANS */}
      <div>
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
            Scans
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
            {scanCount}
          </span>
        </div>

        {scans.length === 0 ? (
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
              No scans yet for this URL.
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-75)" }}>
            {scans.map((scan, i) => {
              const delta = i < scans.length - 1
                ? deltaDisplay(scan.complianceScore, scans[i + 1].complianceScore)
                : null;

              return (
                <Link
                  key={scan._id}
                  href={`/pulse/scans/${scan._id}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--card-padding)",
                    background: "var(--ui-fill-1)",
                    border: "1px solid var(--ui-border)",
                    borderRadius: "var(--card-radius)",
                    textDecoration: "none",
                  }}
                >
                  <span style={{
                    fontFamily: "var(--font-lora)",
                    fontSize: "var(--text-secondary)",
                    color: "var(--ui-text-2)",
                  }}>
                    {formatTimestamp(scan.createdAt)}
                  </span>

                  <div style={{ display: "flex", alignItems: "center", gap: "var(--0-75)" }}>
                    <span style={{
                      fontFamily: "var(--font-jakarta)",
                      fontSize: "var(--text-secondary)",
                      fontWeight: 700,
                      color: scoreColor(scan.complianceScore),
                    }}>
                      {scan.complianceScore}%
                    </span>

                    <span style={{
                      fontFamily: "var(--font-jakarta)",
                      fontSize: "var(--text-secondary)",
                      color: "var(--ui-text-2)",
                    }}>
                      {scan.totalViolations === 1 ? "1 violation" : `${scan.totalViolations} violations`}
                    </span>

                    {delta && (
                      <span style={{
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        fontWeight: 600,
                        color: delta.color,
                      }}>
                        {delta.text}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
