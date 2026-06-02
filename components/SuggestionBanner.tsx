"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";
import { NotificationBanner } from "@/components/ui";

interface BannerState {
  count: number;
  syncId: string;
}

export function SuggestionBanner() {
  const { projectId } = useProject();
  const pathname = usePathname();
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Refetch when memory/page dispatches vira:tokens-changed after any
  // token upload or deletion — ensures the banner reflects the new state
  // without waiting for a route change or project switch.
  useEffect(() => {
    function onTokensChanged() {
      setRefreshTrigger((t) => t + 1);
    }
    window.addEventListener("vira:tokens-changed", onTokensChanged);
    return () => window.removeEventListener("vira:tokens-changed", onTokensChanged);
  }, []);

  // Refetch when the user returns to the tab — catches Figma plugin syncs
  // and any other server-side changes that happen while the tab is unfocused.
  useEffect(() => {
    const refresh = () => setRefreshTrigger((t) => t + 1);
    const handleFocus = () => refresh();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const fetchSuggestions = useCallback(async (pid: string) => {
    try {
      const r = await fetch(`/api/projects/${pid}/relationship-suggestions`, { credentials: "include" });
      const data: { total?: number; syncId?: string; bannerDismissed?: boolean } = await r.json();
      if (data.total && data.total > 0 && data.syncId && !data.bannerDismissed) {
        setBanner({ count: data.total, syncId: data.syncId });
      } else {
        setBanner(null);
      }
    } catch {}
  }, []);

  const fetchSyncStatus = useCallback(async (pid: string): Promise<string | null> => {
    try {
      const r = await fetch(`/api/projects/${pid}/sync-status`, { credentials: "include" });
      const data: { inferenceStatus: string | null } = await r.json();
      return data.inferenceStatus;
    } catch {
      return null;
    }
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  // Project change: full reset + initial fetch
  useEffect(() => {
    setBanner(null);
    setSyncStatus(null);
    stopPolling();
    if (!projectId) return;
    fetchSuggestions(projectId);
    fetchSyncStatus(projectId).then(setSyncStatus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Pathname change or token-change event: silent re-check.
  // Also re-checks sync status so the "analysing" banner appears when the user
  // returns to the tab after triggering a Figma sync.
  useEffect(() => {
    if (!projectId) return;
    fetchSuggestions(projectId);
    fetchSyncStatus(projectId).then(setSyncStatus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, refreshTrigger]);

  // Poll while relationship analysis is in progress
  useEffect(() => {
    if (!projectId || (syncStatus !== "pending" && syncStatus !== "processing")) {
      stopPolling();
      return;
    }
    stopPolling();
    pollRef.current = setInterval(async () => {
      const status = await fetchSyncStatus(projectId);
      setSyncStatus(status);
      if (status !== "pending" && status !== "processing") {
        stopPolling();
        if (status === "complete") fetchSuggestions(projectId);
      }
    }, 5000);
    return stopPolling;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, syncStatus]);

  async function dismiss() {
    if (!banner || !projectId) return;
    setBanner(null);
    fetch(`/api/projects/${projectId}/relationship-suggestions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action: "dismissBanner", syncId: banner.syncId }),
    }).catch(() => {});
  }

  const analysisInProgress = syncStatus === "pending" || syncStatus === "processing";

  if (!banner && !analysisInProgress) return null;

  return (
    <div style={{ flexShrink: 0, marginBottom: "var(--card-gap)" }}>
      {banner ? (
        <NotificationBanner
          icon="auto_awesome"
          message={`Vira found ${banner.count} suggested relationship${banner.count === 1 ? "" : "s"} to review`}
          ctaLabel="Review in Composition →"
          ctaHref="/memory?tab=composition&review=start"
          onDismiss={dismiss}
        />
      ) : (
        <NotificationBanner
          icon="auto_awesome"
          message="Vira is analysing your tokens…"
          loading
        />
      )}
    </div>
  );
}
