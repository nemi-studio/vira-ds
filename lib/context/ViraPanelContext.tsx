"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";

export type PanelState = "expanded" | "hidden";

const STORAGE_KEY = "vira-panel-state";
const WIDTH_KEY = "vira-panel-width";
const VALID_STATES: PanelState[] = ["expanded", "hidden"];

interface ViraPanelContextValue {
  panelState: PanelState;
  setPanelState: (state: PanelState) => void;
  setPanelStateEphemeral: (state: PanelState) => void;
  togglePanel: () => void;
  panelWidth: number;
  setPanelWidth: (w: number) => void;
}

const ViraPanelContext = createContext<ViraPanelContextValue | null>(null);

export function ViraPanelProvider({ children }: { children: ReactNode }) {
  const [panelState, setPanelStateValue] = useState<PanelState>(() => {
    if (typeof window === "undefined") return "expanded";
    const saved = localStorage.getItem(STORAGE_KEY);
    return (saved && VALID_STATES.includes(saved as PanelState))
      ? (saved as PanelState)
      : "expanded";
  });

  const [panelWidth, setPanelWidthValue] = useState<number>(() => {
    if (typeof window === "undefined") return 480;
    const saved = localStorage.getItem(WIDTH_KEY);
    if (saved) {
      const w = Number(saved);
      if (!isNaN(w) && w >= 320 && w <= 720) return w;
    }
    return 480;
  });

  function setPanelState(state: PanelState) {
    setPanelStateValue(state);
    localStorage.setItem(STORAGE_KEY, state);
  }

  function setPanelStateEphemeral(state: PanelState) {
    setPanelStateValue(state);
  }

  function setPanelWidth(w: number) {
    setPanelWidthValue(w);
    localStorage.setItem(WIDTH_KEY, String(w));
  }

  const togglePanel = useCallback(() => {
    setPanelStateValue((current) => {
      const next = current === "expanded" ? "hidden" : "expanded";
      localStorage.setItem(STORAGE_KEY, next);
      return next;
    });
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "\\" && (e.metaKey || e.ctrlKey)) {
        e.stopPropagation();
        togglePanel();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePanel]);

  return (
    <ViraPanelContext.Provider value={{ panelState, setPanelState, setPanelStateEphemeral, togglePanel, panelWidth, setPanelWidth }}>
      {children}
    </ViraPanelContext.Provider>
  );
}

export function useViraPanel() {
  const ctx = useContext(ViraPanelContext);
  if (!ctx) throw new Error("useViraPanel must be used within a ViraPanelProvider");
  return ctx;
}
