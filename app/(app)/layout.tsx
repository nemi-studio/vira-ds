"use client";

import { Suspense } from "react";
import Sidebar from "@/components/Sidebar";
import SearchOverlay from "@/components/SearchOverlay";
import { SuggestionBanner } from "@/components/SuggestionBanner";
import { ProjectProvider } from "@/lib/context/ProjectContext";
import { SearchProvider } from "@/lib/context/SearchContext";
import { ViraPanelProvider, useViraPanel } from "@/lib/context/ViraPanelContext";
import { AgentSandbox } from "@/components/AgentSandbox";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SearchProvider>
      <ProjectProvider>
        <ViraPanelProvider>
          <AppShell>{children}</AppShell>
        </ViraPanelProvider>
      </ProjectProvider>
    </SearchProvider>
  );
}

function AppShell({ children }: { children: React.ReactNode }) {
  const { panelState } = useViraPanel();

  const panelWidth =
    panelState === "expanded" ? "var(--panel-width-expanded)" :
    panelState === "rail" ? "var(--panel-width-rail)" :
    "var(--0)";

  return (
    <>
      <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        <aside style={{ width: "var(--sidebar-width)", minWidth: "var(--sidebar-width)", display: "flex", flexDirection: "column" }}>
          <Sidebar />
        </aside>
        <main style={{ flex: "1 0 0", background: "var(--ui-fill-3)", padding: "var(--content-padding)", display: "flex", flexDirection: "column", minWidth: 0 }}>
          <SuggestionBanner />
          <div style={{ display: "flex", gap: "var(--content-padding)", flex: "1 0 0", minHeight: 0 }}>
            <div style={{ background: "var(--ui-fill-1)", borderRadius: "var(--card-radius-metric)", flex: "1 0 0", overflow: "auto", border: "0.5px solid var(--ui-border)" }}>
              {children}
            </div>
            <aside
              style={{
                width: panelWidth,
                minWidth: panelWidth,
                transition: "width 200ms ease, min-width 200ms ease",
                overflow: "hidden",
                border: panelState !== "hidden" ? "0.5px solid var(--ui-border)" : "none",
                borderRadius: "var(--card-radius-metric)",
                background: "var(--ui-fill-1)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {panelState === "expanded" && (
                <Suspense fallback={null}>
                  <AgentSandbox />
                </Suspense>
              )}
              {panelState === "rail" && <ViraRail />}
            </aside>
          </div>
        </main>
      </div>
      <SearchOverlay />
    </>
  );
}

function ViraRail() {
  const { togglePanel } = useViraPanel();
  return (
    <button
      onClick={togglePanel}
      aria-label="Expand Vira panel"
      style={{
        width: "100%",
        height: "100%",
        background: "transparent",
        border: "none",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "var(--1) 0",
        color: "var(--ui-text-2)",
      }}
    >
      {/* placeholder — we will add icon and active session indicator later */}
      <div style={{ width: "var(--0-5)", height: "var(--0-5)", borderRadius: "50%", background: "var(--ui-fill-4)" }} />
    </button>
  );
}
