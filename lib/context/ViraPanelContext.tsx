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
  const [panelState, setPanelStateValue] = useState<PanelState>("expanded");
  const [panelWidth, setPanelWidthValue] = useState<number>(480);

  useEffect(() => {
    const savedState = localStorage.getItem(STORAGE_KEY);
    if (savedState && VALID_STATES.includes(savedState as PanelState)) {
      setPanelStateValue(savedState as PanelState);
    }
    const savedWidth = localStorage.getItem(WIDTH_KEY);
    if (savedWidth) {
      const w = Number(savedWidth);
      if (!isNaN(w) && w >= 320 && w <= 720) setPanelWidthValue(w);
    }
  }, []);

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
