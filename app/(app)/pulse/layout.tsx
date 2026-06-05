"use client";

import { useState, useEffect } from "react";
import { IconButton } from "@/components/ui";

export default function PulseLayout({ children }: { children: React.ReactNode }) {
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (
      params.get("welcome") === "1" &&
      localStorage.getItem("vira-welcome-dismissed") !== "1"
    ) {
      setShowWelcome(true);
    }
  }, []);

  function dismissWelcome() {
    localStorage.setItem("vira-welcome-dismissed", "1");
    setShowWelcome(false);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>

      {/* Page title */}
      <div style={{
        display: "flex",
        padding: "16px 24px 12px 24px",
        alignItems: "center",
        borderBottom: "1px solid var(--ui-border)",
      }}>
        <h1 style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-page-title)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
        }}>
          Pulse
        </h1>
      </div>

      {/* Welcome banner */}
      {showWelcome && (
        <div style={{
          margin: "12px 24px 0",
          position: "relative",
          borderRadius: "12px",
          padding: "12px 16px 12px 20px",
          backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 8%, transparent)",
          border: "1px solid color-mix(in srgb, var(--color-vira-primary-500) 30%, transparent)",
          borderLeft: "3px solid var(--color-vira-primary-500)",
        }}>
          <p style={{
            margin: 0,
            fontSize: "var(--text-secondary)",
            fontWeight: 500,
            paddingRight: "32px",
            color: "var(--ui-text-1)",
            fontFamily: "var(--font-jakarta)",
          }}>
            Your workspace is ready — here&apos;s what Vira found during setup.
          </p>
          <div style={{ position: "absolute", top: "8px", right: "12px" }}>
            <IconButton icon="close" onClick={dismissWelcome} />
          </div>
        </div>
      )}

      {/* Content */}
      <div style={{
        display: "flex",
        flexDirection: "column",
        flex: "1 0 0",
        overflow: "auto",
        borderTop: "1px solid var(--ui-border)",
      }}>
        {children}
      </div>

    </div>
  );
}
