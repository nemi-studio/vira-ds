"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";

export type PanelState = "expanded" | "rail" | "hidden";

const STORAGE_KEY = "vira-panel-state";
const VALID_STATES: PanelState[] = ["expanded", "rail", "hidden"];

interface ViraPanelContextValue {
  panelState: PanelState;
  setPanelState: (state: PanelState) => void;
  togglePanel: () => void;
}

const ViraPanelContext = createContext<ViraPanelContextValue | null>(null);

export function ViraPanelProvider({ children }: { children: ReactNode }) {
  const [panelState, setPanelStateValue] = useState<PanelState>("expanded");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && VALID_STATES.includes(saved as PanelState)) {
      setPanelStateValue(saved as PanelState);
    }
  }, []);

  function setPanelState(state: PanelState) {
    setPanelStateValue(state);
    localStorage.setItem(STORAGE_KEY, state);
  }

  const togglePanel = useCallback(() => {
    setPanelStateValue((current) => {
      const next = current === "expanded" ? "rail" : "expanded";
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
    <ViraPanelContext.Provider value={{ panelState, setPanelState, togglePanel }}>
      {children}
    </ViraPanelContext.Provider>
  );
}

export function useViraPanel() {
  const ctx = useContext(ViraPanelContext);
  if (!ctx) throw new Error("useViraPanel must be used within a ViraPanelProvider");
  return ctx;
}
