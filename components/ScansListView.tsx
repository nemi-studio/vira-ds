"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";
import { getDetailedAuditHistory } from "@/app/actions/audit";
import ProvenanceBadge from "@/components/ProvenanceBadge";

interface ScanRow {
  _id: string;
  targetIdentifier?: string;
  complianceScore: number;
  totalViolations: number;
  createdAt: string;
  source?: "watch" | "counsel" | "manual";
}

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

      <span
        style={{
          flex: 1,
          fontFamily: "var(--font-mono)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-1)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          minWidth: 0,
        }}
      >
        {scan.targetIdentifier ?? "—"}
      </span>

      <span
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {formatTimestamp(scan.createdAt)}
      </span>

      <span
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          fontWeight: 500,
          color: scoreColor(scan.complianceScore),
          whiteSpace: "nowrap",
          flexShrink: 0,
          minWidth: "3ch",
          textAlign: "right",
        }}
      >
        {scan.complianceScore}%
      </span>

      <span
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
          whiteSpace: "nowrap",
          flexShrink: 0,
          minWidth: "7ch",
          textAlign: "right",
        }}
      >
        {scan.totalViolations} {scan.totalViolations === 1 ? "violation" : "violations"}
      </span>
    </div>
  );
}

export default function ScansListView({ userId }: { userId: string }) {
  const { project } = useProject();
  const projectId = project?._id as string | undefined;
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    getDetailedAuditHistory(userId, projectId, 50)
      .then((data) => setScans(data as ScanRow[]))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [userId, projectId]);

  if (!projectId) {
    return (
      <div style={{ padding: "var(--1-5) var(--1)", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
        No project selected.
      </div>
    );
  }

  return (
    <div style={{ padding: "var(--1) var(--1-5)" }}>
      <div style={{ marginBottom: "var(--1)" }}>
        <h2 style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-section-title)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
        }}>
          Scans
        </h2>
        <p style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-2)",
          margin: "var(--0-25) 0 0",
        }}>
          All scans for this project, latest first.
        </p>
      </div>

      {loading ? (
        <div style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", padding: "var(--1) 0" }}>
          Loading…
        </div>
      ) : scans.length === 0 ? (
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "var(--2) var(--1)",
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-2)",
        }}>
          No scans yet — run a scan from Watch or Counsel
        </div>
      ) : (
        <div style={{ borderTop: "1px solid var(--ui-border)" }}>
          {scans.map((scan) => (
            <ScanRow key={scan._id} scan={scan} />
          ))}
        </div>
      )}
    </div>
  );
}
