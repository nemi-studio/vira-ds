"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";
import { Button, Chip, MetaChip, Table } from "@/components/ui";
import type { Column, Tone } from "@/components/ui";
import { descriptionTextStyle } from "@/lib/styles";
import { formatScore } from "@/lib/format";

interface LatestScan {
  _id: string;
  complianceScore: number;
  totalViolations: number;
  createdAt: string;
}

interface UrlTarget {
  _id: string;
  url: string;
  addedAt: string;
  lastScannedAt?: string | null;
  latestScan?: LatestScan | null;
  trend?: "up" | "down" | "flat" | null;
}

interface Project {
  _id: string;
  name: string;
  scheduleEnabled: boolean;
  scheduleFrequency: "daily" | "weekly";
  lastAuditedAt?: string;
}

function nextScanLabel(lastAuditedAt: string | undefined, frequency: "daily" | "weekly"): string {
  if (!lastAuditedAt) return "Not yet scheduled";
  const last = new Date(lastAuditedAt);
  const next = new Date(last);
  next.setDate(next.getDate() + (frequency === "daily" ? 1 : 7));
  const diff = next.getTime() - Date.now();
  if (diff <= 0) return "Soon";
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 24) return `in ${hours}h`;
  return `in ${Math.floor(hours / 24)}d`;
}

function getStatusBadge(target: UrlTarget): { tone: Tone; label: string } | null {
  if (target.trend === "down") {
    return { tone: "negative", label: "Drifting" };
  }
  if (target.latestScan) {
    const age = Date.now() - new Date(target.latestScan.createdAt).getTime();
    if (age > 7 * 24 * 60 * 60 * 1000) {
      return { tone: "neutral", label: "Stale" };
    }
    if (age < 60 * 60 * 1000) {
      return { tone: "positive", label: "Just scanned" };
    }
  }
  return null;
}

export function WatchDashboard() {
  const { projectId } = useProject();
  const router = useRouter();

  const [targets, setTargets] = useState<UrlTarget[]>([]);
  const [urlCap, setUrlCap] = useState<number | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [urlInput, setUrlInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ top: number; right: number } | null>(null);
  const confirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuButtonElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const portalMenuRef = useRef<HTMLDivElement | null>(null);

  const fetchTargets = useCallback(async () => {
    if (!projectId) return;
    const res = await fetch(`/api/projects/${projectId}/targets`);
    if (!res.ok) return;
    const data = await res.json();
    setTargets(data.targets ?? []);
    if (data.monitoredUrlsLimit !== undefined) setUrlCap(data.monitoredUrlsLimit);
  }, [projectId]);

  const fetchProject = useCallback(async () => {
    if (!projectId) return;
    const res = await fetch("/api/projects");
    if (!res.ok) return;
    const projects: Project[] = await res.json();
    const found = projects.find((p) => p._id === projectId) ?? null;
    setProject(found);
  }, [projectId]);

  useEffect(() => {
    fetchTargets();
    fetchProject();
  }, [fetchTargets, fetchProject]);

  useEffect(() => {
    return () => {
      if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
    };
  }, []);

  // Close menu on outside-click, Escape, scroll, or resize
  useEffect(() => {
    if (!openMenuId) return;
    const activeMenuId = openMenuId;
    function handleMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      const triggerEl = menuButtonElsRef.current.get(activeMenuId) ?? null;
      if (
        (!triggerEl || !triggerEl.contains(target)) &&
        (!portalMenuRef.current || !portalMenuRef.current.contains(target))
      ) {
        setOpenMenuId(null);
        setMenuPosition(null);
        setConfirmRemoveId(null);
        if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
        setMenuPosition(null);
        setConfirmRemoveId(null);
        if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
      }
    }
    function handleScrollOrResize() {
      setOpenMenuId(null);
      setMenuPosition(null);
      setConfirmRemoveId(null);
      if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [openMenuId]);

  async function patch(body: Partial<Pick<Project, "scheduleEnabled" | "scheduleFrequency">>) {
    if (!projectId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return;
      const data = await res.json();
      setProject((prev) => prev ? { ...prev, ...data } : data);
    } finally {
      setSaving(false);
    }
  }

  async function addUrl() {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith("https://")) {
      setAddError("URL must start with https://");
      return;
    }
    setAddError(null);
    setAdding(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/targets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(
          data.code === "URL_CAP_REACHED"
            ? "URL cap reached for your plan."
            : (data.error || "Failed to add URL.")
        );
        return;
      }
      setUrlInput("");
      await fetchTargets();
      // No auto-scan — user initiates scan explicitly via row menu
    } finally {
      setAdding(false);
    }
  }

  function initiateRemove(targetId: string) {
    if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
    setConfirmRemoveId(targetId);
    confirmTimeoutRef.current = setTimeout(() => setConfirmRemoveId(null), 3000);
  }

  async function executeRemove(targetId: string) {
    if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
    setOpenMenuId(null);
    setMenuPosition(null);
    setConfirmRemoveId(null);
    setRemoving((prev) => ({ ...prev, [targetId]: true }));
    try {
      const res = await fetch(`/api/targets/${targetId}`, { method: "DELETE" });
      if (!res.ok) return;
      setTargets((prev) => prev.filter((t) => t._id !== targetId));
    } finally {
      setRemoving((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
    }
  }

  async function handleUpgrade() {
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro" }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch {}
  }

  if (!projectId) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--section-gap)" }}>
        <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
          Select a project to configure Watch.
        </p>
      </div>
    );
  }

  const atCap = urlCap !== null && targets.length >= urlCap;
  const isFree = urlCap !== null && urlCap <= 1;
  const hasUrls = targets.length > 0;

  // Sort: lowest score first (worst drift), tie-break addedAt asc. No-scan URLs last.
  const sortedTargets = [...targets].sort((a, b) => {
    if (!a.latestScan && !b.latestScan) {
      return new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime();
    }
    if (!a.latestScan) return 1;
    if (!b.latestScan) return -1;
    const scoreDiff = a.latestScan.complianceScore - b.latestScan.complianceScore;
    if (scoreDiff !== 0) return scoreDiff;
    return new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime();
  });

  const emptyState = {
    icon: (
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
        <circle cx="24" cy="24" r="18" stroke="var(--ui-border)" strokeWidth="1.5" />
        <circle cx="24" cy="24" r="6" stroke="var(--ui-border)" strokeWidth="1.5" />
        <line x1="24" y1="6" x2="24" y2="10" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="24" y1="38" x2="24" y2="42" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="6" y1="24" x2="10" y2="24" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="38" y1="24" x2="42" y2="24" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
    headline: "No URLs yet",
    subtext: "Add a URL to start monitoring.",
  };

  const menuTarget = sortedTargets.find((t) => t._id === openMenuId) ?? null;

  const watchColumns: Column<UrlTarget>[] = [
    {
      type: "url",
      key: "url",
      width: "1fr",
      header: "URL",
      mono: true,
      value: (t) => t.url,
    },
    {
      type: "custom",
      key: "status",
      width: "auto",
      render: (t) => {
        const badge = getStatusBadge(t);
        if (!badge) return null;
        return <MetaChip variant="tone" tone={badge.tone} label={badge.label} />;
      },
    },
    {
      type: "custom",
      key: "score",
      width: "70px",
      align: "right",
      header: "Score",
      render: (t) => {
        if (!t.latestScan) return null;
        const { display, color } = formatScore(t.latestScan.complianceScore);
        return (
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            fontWeight: 600,
            color,
            whiteSpace: "nowrap",
          }}>
            {display}
          </span>
        );
      },
    },
    {
      type: "custom",
      key: "trend",
      width: "40px",
      align: "right",
      render: (t) => {
        if (!t.trend) return null;
        const color = t.trend === "up"   ? "var(--relationship-positive)"
                    : t.trend === "down" ? "var(--relationship-negative)"
                    : "var(--ui-text-2)";
        const glyph = t.trend === "up" ? "↗" : t.trend === "down" ? "↘" : "─";
        return (
          <span style={{ color, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)" }}>
            {glyph}
          </span>
        );
      },
    },
    {
      type: "custom",
      key: "menu",
      width: "40px",
      align: "right",
      render: (t) => (
        <div
          ref={(el) => {
            if (el) menuButtonElsRef.current.set(t._id, el as HTMLDivElement);
            else menuButtonElsRef.current.delete(t._id);
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{ display: "flex", justifyContent: "flex-end" }}
        >
          <button
            type="button"
            aria-label="More actions"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (openMenuId === t._id) {
                setOpenMenuId(null);
                setMenuPosition(null);
                setConfirmRemoveId(null);
              } else {
                const el = menuButtonElsRef.current.get(t._id);
                if (el) {
                  const rect = el.getBoundingClientRect();
                  setMenuPosition({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
                }
                setOpenMenuId(t._id);
                setConfirmRemoveId(null);
                if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
              }
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 30,
              height: 30,
              background: openMenuId === t._id ? "var(--ui-fill-3)" : "transparent",
              border: "1px solid var(--ui-border)",
              borderRadius: "var(--radius-md)",
              cursor: "pointer",
              color: "var(--ui-text-1)",
              transition: "background 150ms ease",
              flexShrink: 0,
            }}
          >
            <span className="material-symbols-rounded" style={{ fontSize: "var(--text-body)" }}>
              more_horiz
            </span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)", padding: "var(--section-gap)" }}>

      {/* HEADER — title + description + schedule controls (controls hidden when no URLs) */}
      <div style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: "var(--section-gap)",
        padding: "var(--card-padding)",
        background: "var(--ui-fill-1)",
        border: "1px solid var(--ui-border)",
        borderRadius: "var(--card-radius)",
      }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
          <p style={descriptionTextStyle}>
            Vira checks your live URLs on schedule and flags when compliance slips.
          </p>
          {project && hasUrls && (project.lastAuditedAt || project.scheduleEnabled) && (
            <div style={{ display: "flex", gap: "var(--0-75)", marginTop: "var(--0-25)" }}>
              {project.lastAuditedAt && (
                <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>
                  Last scan:{" "}
                  <span style={{ color: "var(--ui-text-1)" }}>
                    {new Date(project.lastAuditedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </p>
              )}
              {project.scheduleEnabled && (
                <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>
                  Next scan:{" "}
                  <span style={{ color: "var(--ui-text-1)" }}>
                    {nextScanLabel(project.lastAuditedAt, project.scheduleFrequency)}
                  </span>
                </p>
              )}
            </div>
          )}
        </div>

        {project && hasUrls && (
          <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)", flexShrink: 0 }}>
            <button
              disabled={saving}
              onClick={() => patch({ scheduleEnabled: !project.scheduleEnabled })}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--0-375)",
                padding: "var(--0-375) var(--0-75)",
                borderRadius: "var(--radius-pill)",
                border: "1px solid",
                fontSize: "var(--text-small)",
                fontFamily: "var(--font-jakarta)",
                fontWeight: 600,
                cursor: saving ? "not-allowed" : "pointer",
                opacity: saving ? 0.4 : 1,
                background: project.scheduleEnabled
                  ? "color-mix(in srgb, var(--primary-500) 12%, transparent)"
                  : "var(--ui-fill-2)",
                borderColor: project.scheduleEnabled ? "var(--primary-500)" : "var(--ui-border)",
                color: project.scheduleEnabled ? "var(--primary-500)" : "var(--ui-text-2)",
              }}
            >
              <span style={{
                width: "var(--0-375)",
                height: "var(--0-375)",
                borderRadius: "var(--radius-pill)",
                flexShrink: 0,
                backgroundColor: project.scheduleEnabled ? "var(--primary-500)" : "var(--ui-text-2)",
                opacity: project.scheduleEnabled ? 1 : 0.5,
              }} />
              {project.scheduleEnabled ? "Watching" : "Paused"}
            </button>

            {(["daily", "weekly"] as const).map((f) => (
              <Chip
                key={f}
                variant="category"
                active={project.scheduleFrequency === f}
                onClick={saving ? undefined : () => patch({ scheduleFrequency: f })}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {/* URL LIST */}
      <Table
        columns={watchColumns}
        rows={sortedTargets}
        rowKey={(t) => t._id}
        rowHref={(t) => `/pulse/targets/${t._id}`}
        density="comfortable"
        showHeader
        emptyState={emptyState}
      />

      {menuTarget && menuPosition && createPortal(
        <div
          ref={portalMenuRef}
          style={{
            position: "fixed",
            top: menuPosition.top,
            right: menuPosition.right,
            background: "var(--ui-fill-1)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--card-radius)",
            padding: "var(--0-25) 0",
            zIndex: 50,
            minWidth: "140px",
          }}
        >
          <button
            onClick={() => {
              setOpenMenuId(null);
              setMenuPosition(null);
              router.push(`/pulse/targets/${menuTarget._id}?scan=${encodeURIComponent(menuTarget.url)}`);
            }}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              padding: "var(--0-5) var(--0-75)",
              background: "transparent",
              border: "none",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              color: "var(--ui-text-1)",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Scan now
          </button>
          <button
            onClick={() => {
              if (confirmRemoveId === menuTarget._id) {
                executeRemove(menuTarget._id);
              } else {
                initiateRemove(menuTarget._id);
              }
            }}
            disabled={!!removing[menuTarget._id]}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              padding: "var(--0-5) var(--0-75)",
              background: "transparent",
              border: "none",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              color: confirmRemoveId === menuTarget._id ? "var(--relationship-negative)" : "var(--color-destructive)",
              cursor: removing[menuTarget._id] ? "not-allowed" : "pointer",
              opacity: removing[menuTarget._id] ? 0.4 : 1,
              whiteSpace: "nowrap",
            }}
          >
            {confirmRemoveId === menuTarget._id ? "Confirm remove" : "Remove"}
          </button>
        </div>,
        document.body
      )}

      {/* ADD */}
      <div style={{
        padding: "var(--card-padding)",
        background: "var(--ui-fill-1)",
        border: "1px solid var(--ui-border)",
        borderRadius: "var(--card-radius)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--0-75)",
      }}>
        {atCap ? (
          isFree ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--section-gap)" }}>
              <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
                Upgrade to Pro for up to 10 monitored URLs.
              </p>
              <Button variant="primary" size="sm" onClick={handleUpgrade}>
                Upgrade to Pro
              </Button>
            </div>
          ) : (
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
              Remove a URL to add another.
            </p>
          )
        ) : (
          <>
            <div style={{ display: "flex", gap: "var(--0-75)" }}>
              <input
                value={urlInput}
                onChange={(e) => { setUrlInput(e.target.value); setAddError(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") addUrl(); }}
                placeholder="https://yoursite.com"
                style={{
                  flex: 1,
                  padding: "var(--0-5) var(--0-75)",
                  borderRadius: "var(--card-radius)",
                  border: "1px solid var(--ui-border)",
                  fontSize: "var(--text-secondary)",
                  fontFamily: "var(--font-jakarta)",
                  backgroundColor: "var(--ui-fill-2)",
                  color: "var(--ui-text-1)",
                  outlineColor: "var(--primary-500)",
                } as React.CSSProperties}
              />
              <Button variant="primary" loading={adding} onClick={addUrl}>
                Add
              </Button>
            </div>
            {addError && (
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--relationship-negative)", margin: 0 }}>
                {addError}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
