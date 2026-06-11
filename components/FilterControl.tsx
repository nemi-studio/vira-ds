"use client";

import { useState, useRef, useEffect } from "react";
import type { ReactNode } from "react";

interface FilterControlProps {
  activeCount: number;
  children: ReactNode;
  align?: "left" | "right";
}

export default function FilterControl({
  activeCount,
  children,
  align = "right",
}: FilterControlProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} style={{ position: "relative", flexShrink: 0 }}>
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label="Filter"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: open ? "var(--ui-fill-3)" : "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--radius-md)",
          width: 30,
          height: 30,
          cursor: "pointer",
          color: "var(--ui-text-1)",
          position: "relative",
          transition: "background 150ms ease",
        }}
      >
        <span
          className="material-symbols-rounded"
          style={{
            fontVariationSettings: activeCount > 0 ? "'FILL' 1" : "'FILL' 0",
            fontSize: "var(--text-body)",
            transition: "font-variation-settings 150ms ease",
          }}
        >
          tune
        </span>
        {activeCount > 0 && (
          <span style={{
            position: "absolute",
            top: "calc(-1 * var(--0-25))",
            right: "calc(-1 * var(--0-25))",
            background: "var(--primary-500)",
            color: "var(--ui-fill-1)",
            borderRadius: "var(--radius-pill)",
            padding: "0 var(--0-25)",
            fontSize: "var(--text-small)",
            fontWeight: 500,
            minWidth: "var(--1)",
            textAlign: "center",
            lineHeight: 1,
          }}>
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: "absolute",
            top: "100%",
            ...(align === "right" ? { right: 0 } : { left: 0 }),
            marginTop: "var(--0-5)",
            background: "var(--ui-fill-1)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-md)",
            padding: "var(--0-5)",
            minWidth: "240px",
            zIndex: 20,
            display: "flex",
            flexDirection: "column",
            gap: "var(--0-25)",
            boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
