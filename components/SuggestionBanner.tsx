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
  const [inferenceStatus, setInferenceStatus] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
    setInferenceStatus(null);
    stopPolling();
    if (!projectId) return;
    fetchSuggestions(projectId);
    fetchSyncStatus(projectId).then(setInferenceStatus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Pathname change: silent re-check so count=0 auto-dismisses after reviews
  useEffect(() => {
    if (!projectId) return;
    fetchSuggestions(projectId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Poll while inference is in progress
  useEffect(() => {
    if (!projectId || (inferenceStatus !== "pending" && inferenceStatus !== "processing")) {
      stopPolling();
      return;
    }
    stopPolling();
    pollRef.current = setInterval(async () => {
      const status = await fetchSyncStatus(projectId);
      setInferenceStatus(status);
      if (status !== "pending" && status !== "processing") {
        stopPolling();
        if (status === "complete") fetchSuggestions(projectId);
      }
    }, 5000);
    return stopPolling;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, inferenceStatus]);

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

  const inferenceInProgress = inferenceStatus === "pending" || inferenceStatus === "processing";

  if (!banner && !inferenceInProgress) return null;

  return (
    <div style={{ flexShrink: 0, marginBottom: "var(--card-gap)" }}>
      {banner ? (
        <NotificationBanner
          icon="auto_awesome"
          message={`Vira found ${banner.count} suggested relationship${banner.count === 1 ? "" : "s"} to review`}
          ctaLabel="Review in Composition →"
          ctaHref="/memory?tab=composition"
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
