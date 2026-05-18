"use client";

import { useState, useEffect, useCallback } from "react";
import { useProject } from "@/lib/context/ProjectContext";
import { AuditHistory } from "@/components/AuditHistory";

interface Project {
  _id: string;
  name: string;
  monitoredUrl: string;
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

export function WatchDashboard({ userId }: { userId: string }) {
  const { projectId } = useProject();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [editingUrl, setEditingUrl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [removing, setRemoving] = useState(false);

  const fetchProject = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const res = await fetch("/api/projects");
      if (!res.ok) return;
      const projects: Project[] = await res.json();
      const found = projects.find((p) => p._id === projectId) ?? null;
      setProject(found);
      if (found) setUrlInput(found.monitoredUrl || "");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchProject(); }, [fetchProject]);

  async function patch(body: Partial<Pick<Project, "monitoredUrl" | "scheduleEnabled" | "scheduleFrequency">>) {
    if (!projectId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) { setScanError(data.error || "Update failed"); return; }
      setProject((prev) => prev ? { ...prev, ...data } : data);
    } finally {
      setSaving(false);
    }
  }

  async function saveUrl() {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      await patch({ monitoredUrl: "" });
      setEditingUrl(false);
      return;
    }
    if (!trimmed.startsWith("https://")) { setScanError("URL must start with https://"); return; }
    setScanError(null);
    await patch({ monitoredUrl: trimmed });
    setEditingUrl(false);
  }

  async function triggerManualScan() {
    if (!project?.monitoredUrl || !projectId) return;
    setScanning(true);
    setScanError(null);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, url: project.monitoredUrl }),
      });
      const data = await res.json();
      if (!res.ok) { setScanError(data.error || "Scan failed"); return; }
      setRefreshTrigger((n) => n + 1);
      await fetchProject();
    } finally {
      setScanning(false);
    }
  }

  async function removeUrl() {
    if (!projectId) return;
    setRemoving(true);
    try {
      await patch({ monitoredUrl: "", scheduleEnabled: false });
      await fetch(`/api/audit/history?projectId=${projectId}`, { method: "DELETE", credentials: "include" });
      setRefreshTrigger((n) => n + 1);
      setShowRemoveConfirm(false);
    } finally {
      setRemoving(false);
    }
  }

  if (!projectId) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-2" style={{ color: "var(--ui-text-muted)" }}>
        <p className="text-sm">Select a project to configure Watch.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* MonitoringConfig card */}
      <div className="rounded-2xl border p-6 space-y-5" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--ui-text-1)" }}>Monitoring</h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-serif)", fontStyle: "italic" }}>
              Vira checks your live URL on schedule and flags when compliance slips.
            </p>
          </div>

          {/* Schedule toggle */}
          {project && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
              <button
                disabled={saving || !project.monitoredUrl}
                onClick={() => patch({ scheduleEnabled: !project.scheduleEnabled })}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors disabled:opacity-40"
                style={
                  project.scheduleEnabled
                    ? { backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 12%, transparent)", borderColor: "var(--color-vira-primary-500)", color: "var(--color-vira-primary-500)" }
                    : { backgroundColor: "var(--ui-bg-2)", borderColor: "var(--color-border)", color: "var(--ui-text-muted)" }
                }
              >
                <span className={`w-1.5 h-1.5 rounded-full ${project.scheduleEnabled ? "" : "opacity-50"}`}
                  style={{ backgroundColor: project.scheduleEnabled ? "var(--color-vira-primary-500)" : "currentColor" }} />
                {project.scheduleEnabled ? "Watching" : "Paused"}
              </button>
              {!project.monitoredUrl && (
                <p style={{ fontFamily: "var(--font-serif)", fontSize: 11, color: "var(--ui-text-muted)", fontStyle: "italic", margin: 0 }}>
                  Add a URL above to enable scheduling.
                </p>
              )}
            </div>
          )}
        </div>

        {/* URL row */}
        <div className="space-y-2">
          <label className="text-xs font-medium" style={{ color: "var(--ui-text-muted)" }}>Monitored URL</label>
          {editingUrl ? (
            <div className="flex gap-2">
              <input
                autoFocus
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") saveUrl(); if (e.key === "Escape") { setEditingUrl(false); setUrlInput(project?.monitoredUrl || ""); } }}
                placeholder="https://yoursite.com"
                className="flex-1 px-3 py-2 rounded-lg border text-sm outline-none focus:ring-2"
                style={{
                  backgroundColor: "var(--ui-bg-2)",
                  borderColor: "var(--color-border)",
                  color: "var(--ui-text-1)",
                  fontFamily: "var(--font-mono)",
                  "--tw-ring-color": "var(--color-vira-primary-500)",
                } as React.CSSProperties}
              />
              <button
                onClick={saveUrl}
                disabled={saving}
                className="px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
                style={{ backgroundColor: "var(--color-vira-primary-500)", color: "#fff" }}
              >
                Save
              </button>
              <button
                onClick={() => { setEditingUrl(false); setUrlInput(project?.monitoredUrl || ""); setScanError(null); }}
                className="px-3 py-2 rounded-lg text-sm border transition-colors"
                style={{ borderColor: "var(--color-border)", color: "var(--ui-text-muted)" }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div
                className="flex-1 px-3 py-2 rounded-lg border text-sm cursor-pointer truncate"
                style={{
                  backgroundColor: "var(--ui-bg-2)",
                  borderColor: "var(--color-border)",
                  color: project?.monitoredUrl ? "var(--ui-text-1)" : "var(--ui-text-muted)",
                  fontFamily: project?.monitoredUrl ? "var(--font-mono)" : "var(--font-serif)",
                  fontStyle: project?.monitoredUrl ? "normal" : "italic",
                }}
                onClick={() => setEditingUrl(true)}
              >
                {project?.monitoredUrl || "No URL configured — click to add one"}
              </div>
              {project?.monitoredUrl && (
                <button
                  onClick={() => setShowRemoveConfirm(true)}
                  className="px-3 py-2 rounded-lg text-xs border transition-colors"
                  style={{ borderColor: "color-mix(in srgb, #ef4444 40%, transparent)", color: "#ef4444" }}
                >
                  Remove
                </button>
              )}
              <button
                onClick={() => setEditingUrl(true)}
                className="px-3 py-2 rounded-lg text-xs border transition-colors"
                style={{ borderColor: "var(--color-border)", color: "var(--ui-text-muted)" }}
              >
                Edit
              </button>
            </div>
          )}
          {scanError && <p className="text-xs" style={{ color: "#ef4444" }}>{scanError}</p>}
        </div>

        {/* Frequency + trigger row */}
        {project && (
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs" style={{ color: "var(--ui-text-muted)" }}>Schedule:</span>
              {(["daily", "weekly"] as const).map((f) => (
                <button
                  key={f}
                  disabled={saving}
                  onClick={() => patch({ scheduleFrequency: f })}
                  className="px-3 py-1 rounded-full text-xs font-semibold border transition-colors disabled:opacity-40"
                  style={
                    project.scheduleFrequency === f
                      ? { backgroundColor: "var(--ui-text-1)", borderColor: "var(--ui-text-1)", color: "var(--ui-bg-1)" }
                      : { backgroundColor: "transparent", borderColor: "var(--color-border)", color: "var(--ui-text-muted)" }
                  }
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>

            <button
              disabled={scanning || !project.monitoredUrl}
              onClick={triggerManualScan}
              className="px-4 py-2 rounded-lg text-sm font-semibold border transition-colors disabled:opacity-40"
              style={{ borderColor: "var(--color-vira-primary-500)", color: "var(--color-vira-primary-500)" }}
            >
              {scanning ? "Scanning…" : "Scan now →"}
            </button>
          </div>
        )}

        {/* Footer */}
        {project && (project.lastAuditedAt || project.scheduleEnabled) && (
          <div className="flex items-center gap-6 pt-1 border-t" style={{ borderColor: "var(--color-border)" }}>
            {project.lastAuditedAt && (
              <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>
                Last scan:{" "}
                <span style={{ color: "var(--ui-text-1)" }}>
                  {new Date(project.lastAuditedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </p>
            )}
            {project.scheduleEnabled && (
              <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>
                Next scan:{" "}
                <span style={{ color: "var(--ui-text-1)" }}>
                  {nextScanLabel(project.lastAuditedAt, project.scheduleFrequency)}
                </span>
              </p>
            )}
          </div>
        )}
      </div>

      {/* History */}
      <div className="rounded-2xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
        <AuditHistory userId={userId} refreshTrigger={refreshTrigger} />
      </div>

      {/* Remove URL confirmation modal */}
      {showRemoveConfirm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "16px" }} onClick={() => setShowRemoveConfirm(false)}>
          <div style={{ background: "var(--ui-bg-1)", border: "0.8px solid var(--color-border)", borderRadius: "16px", padding: "24px", maxWidth: "400px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: 600, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
              Remove monitored URL?
            </h3>
            <p style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-muted)", margin: "0 0 20px 0", lineHeight: 1.5 }}>
              This will stop scheduled monitoring and remove your scan history for this URL.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button
                onClick={() => setShowRemoveConfirm(false)}
                style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-muted)", background: "none", border: "0.8px solid var(--color-border)", borderRadius: "8px", padding: "8px 16px", cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                onClick={removeUrl}
                disabled={removing}
                style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "#fff", background: "#ef4444", border: "none", borderRadius: "8px", padding: "8px 16px", cursor: removing ? "not-allowed" : "pointer", opacity: removing ? 0.6 : 1 }}
              >
                {removing ? "Removing…" : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
