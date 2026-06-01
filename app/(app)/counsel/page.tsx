"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useViraPanel } from "@/lib/context/ViraPanelContext";

export default function CounselPage() {
  const { panelState, setPanelState } = useViraPanel();
  const router = useRouter();

  useEffect(() => {
    // Landing on /counsel directly: ensure panel is expanded, then redirect to /pulse
    if (panelState !== "expanded") setPanelState("expanded");
    const search = typeof window !== "undefined" ? window.location.search : "";
    router.replace(`/pulse${search}`);
  }, []);

  return null;
}
