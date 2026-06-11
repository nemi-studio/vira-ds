"use client";

import { Suspense, useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import SearchOverlay from "@/components/SearchOverlay";
import { SuggestionBanner } from "@/components/SuggestionBanner";
import { ProjectProvider } from "@/lib/context/ProjectContext";
import { SearchProvider } from "@/lib/context/SearchContext";
import { ViraPanelProvider, useViraPanel, type PanelState } from "@/lib/context/ViraPanelContext";
import { AgentSandbox } from "@/components/AgentSandbox";
import { Icon } from "@/components/Icon";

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
  const { panelState, setPanelState, setPanelStateEphemeral, panelWidth, setPanelWidth } = useViraPanel();
  const [isDragging, setIsDragging] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    const isSettings = pathname.startsWith("/account");
    if (isSettings && panelState !== "hidden") {
      localStorage.setItem("vira-panel-previous-state", panelState);
      setPanelStateEphemeral("hidden");
    } else if (!isSettings) {
      const previous = localStorage.getItem("vira-panel-previous-state");
      if (previous) {
        setPanelStateEphemeral(previous as "expanded" | "hidden");
        localStorage.removeItem("vira-panel-previous-state");
      }
    }
  }, [pathname]);

  const asideWidth = panelState === "expanded" ? `${panelWidth}px` : "0px";

  function onDragMouseDown(e: React.MouseEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = panelWidth;
    setIsDragging(true);

    function onMouseMove(ev: MouseEvent) {
      const newWidth = Math.min(720, Math.max(320, startWidth - (ev.clientX - startX)));
      setPanelWidth(newWidth);
    }

    function onMouseUp() {
      setIsDragging(false);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    }

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }

  return (
    <>
      <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        <aside style={{ width: "var(--sidebar-width)", minWidth: "var(--sidebar-width)", display: "flex", flexDirection: "column" }}>
          <Sidebar />
        </aside>
        <main style={{ flex: "1 0 0", background: "var(--ui-fill-3)", padding: "var(--content-padding)", display: "flex", flexDirection: "column", minWidth: 0 }}>
          <SuggestionBanner />
          <div style={{ position: "relative", display: "flex", gap: "var(--content-padding)", flex: "1 0 0", minHeight: 0, "--counsel-toggle-reserve": panelState === "hidden" ? "var(--2)" : "0px" } as React.CSSProperties}>
            <div style={{ background: "var(--ui-fill-1)", borderRadius: "var(--card-radius-metric)", flex: "1 0 0", overflow: "auto", border: "0.5px solid var(--ui-border)" }}>
              {children}
            </div>
            {panelState === "hidden" && !pathname.startsWith("/account") && (
              <button
                onClick={() => setPanelState("expanded")}
                title="Expand Counsel panel (⌘\)"
                style={{
                  position: "absolute",
                  top: "var(--1)",
                  right: "calc(var(--content-padding) + var(--1))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "var(--0-5)",
                  background: "var(--ui-fill-1)",
                  border: "0.5px solid var(--ui-border)",
                  borderRadius: "var(--radius-sm)",
                  cursor: "pointer",
                  color: "var(--ui-text-2)",
                  zIndex: 10,
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-3)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-1)"; }}
              >
                <Icon name="chevron_left" size={16} />
              </button>
            )}
            <aside
              style={{
                width: asideWidth,
                minWidth: asideWidth,
                transition: isDragging ? "none" : "width 200ms ease, min-width 200ms ease",
                overflow: "hidden",
                border: panelState !== "hidden" ? "0.5px solid var(--ui-border)" : "none",
                borderRadius: "var(--card-radius-metric)",
                background: "var(--ui-fill-1)",
                display: "flex",
                flexDirection: "column",
                position: "relative",
              }}
            >
              <div
                onMouseDown={panelState === "expanded" ? onDragMouseDown : undefined}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "5px",
                  height: "100%",
                  cursor: "col-resize",
                  zIndex: 10,
                  background: "transparent",
                  borderTopLeftRadius: "var(--card-radius-metric)",
                  borderBottomLeftRadius: "var(--card-radius-metric)",
                  pointerEvents: panelState === "expanded" ? "auto" : "none",
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "color-mix(in srgb, var(--ui-fill-3) 80%, transparent)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
              />
              <Suspense fallback={null}>
                <AgentSandbox />
              </Suspense>
            </aside>
          </div>
        </main>
      </div>
      <SearchOverlay />
    </>
  );
}
