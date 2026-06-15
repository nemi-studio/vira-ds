"use client";

import { useState, useRef, useEffect } from "react";
import type { ReactNode } from "react";
import { IconButton } from "@/components/ui";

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
      <IconButton
        variant="boxed"
        icon="tune"
        selected={open}
        badge={activeCount}
        onClick={() => setOpen((p) => !p)}
        title="Filter"
        aria-haspopup="menu"
        aria-expanded={open}
      />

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
