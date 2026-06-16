"use client";

import { ReactNode, useEffect, useRef, useState } from "react";

interface MenuPopoverProps {
  trigger: (props: { open: boolean; toggle: () => void; close: () => void }) => ReactNode;
  children: (props: { close: () => void }) => ReactNode;
  align?: "left" | "right";
  placement?: "down" | "up";
  minWidth?: number | string;
}

export function MenuPopover({
  trigger,
  children,
  align = "right",
  placement = "down",
  minWidth = 240,
}: MenuPopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const toggle = () => setOpen((prev) => !prev);
  const close = () => setOpen(false);

  return (
    <div ref={wrapperRef} style={{ position: "relative", flexShrink: 0 }}>
      {trigger({ open, toggle, close })}
      {open && (
        <div
          role="menu"
          style={{
            position: "absolute",
            [placement === "up" ? "bottom" : "top"]: "calc(100% + var(--0-5))",
            [align === "right" ? "right" : "left"]: 0,
            background: "var(--ui-fill-1)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-md)",
            padding: "var(--0-5)",
            minWidth: typeof minWidth === "number" ? `${minWidth}px` : minWidth,
            zIndex: 20,
            display: "flex",
            flexDirection: "column",
            gap: "var(--0-25)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {children({ close })}
        </div>
      )}
    </div>
  );
}
