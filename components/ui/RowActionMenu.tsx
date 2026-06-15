"use client";

import type React from "react";
import { useRef, useState, useEffect, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./IconButton";

const CONFIRM_TIMEOUT_MS = 3000;

export interface RowActionItem {
  label: string;
  icon?: string;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
  confirmLabel?: string;
}

export interface RowActionMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: RowActionItem[];
  icon?: string;
  title?: string;
  align?: "left" | "right";
  minWidth?: number | string;
}

export function RowActionMenu({
  open,
  onOpenChange,
  items,
  icon = "more_vert",
  title = "Actions",
  align = "right",
  minWidth = 180,
}: RowActionMenuProps) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; right: number } | null>(null);
  const [confirmingIdx, setConfirmingIdx] = useState<number | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clearConfirm() {
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    confirmTimerRef.current = null;
    setConfirmingIdx(null);
  }

  function close() {
    clearConfirm();
    onOpenChange(false);
  }

  useEffect(() => {
    if (!open) return;
    function handleDown(e: MouseEvent) {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close();
    }
    function handleKey(e: KeyboardEvent) { if (e.key === "Escape") close(); }
    function handleReposition() { close(); }
    document.addEventListener("mousedown", handleDown);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("mousedown", handleDown);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => { if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current); }, []);

  function toggle(e?: React.MouseEvent) {
    e?.preventDefault();
    e?.stopPropagation();
    if (open) { close(); return; }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) setPos({ top: rect.bottom + 4, left: rect.left, right: window.innerWidth - rect.right });
    onOpenChange(true);
  }

  function handleItemClick(item: RowActionItem, idx: number) {
    if (item.disabled) return;
    if (item.confirmLabel && confirmingIdx !== idx) {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      setConfirmingIdx(idx);
      confirmTimerRef.current = setTimeout(() => setConfirmingIdx(null), CONFIRM_TIMEOUT_MS);
      return;
    }
    clearConfirm();
    item.onClick();
    close();
  }

  const itemStyle: CSSProperties = {
    display: "block",
    width: "100%",
    textAlign: "left",
    padding: "var(--0-5) var(--0-75)",
    fontSize: "var(--body-3)",
    borderRadius: "var(--radius-xs)",
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontFamily: "var(--font-jakarta)",
    whiteSpace: "nowrap",
  };

  return (
    <div
      ref={triggerRef}
      style={{ display: "inline-flex" }}
      onClick={(e) => e.stopPropagation()}
    >
      <IconButton icon={icon} onClick={toggle} title={title} selected={open} />
      {open && pos && createPortal(
        <div
          ref={menuRef}
          role="menu"
          style={{
            position: "fixed",
            top: pos.top,
            ...(align === "right" ? { right: pos.right } : { left: pos.left }),
            minWidth: typeof minWidth === "number" ? `${minWidth}px` : minWidth,
            borderRadius: "var(--radius-md)",
            zIndex: 50,
            backgroundColor: "var(--ui-fill-1)",
            border: "1px solid var(--ui-border)",
            boxShadow: "var(--shadow-popover)",
            padding: "var(--0-25)",
          }}
        >
          {items.map((item, idx) => {
            const confirming = confirmingIdx === idx;
            const color = item.destructive
              ? (confirming ? "var(--color-destructive-emphasis)" : "var(--color-destructive)")
              : "var(--ui-text-1)";
            return (
              <button
                key={idx}
                role="menuitem"
                disabled={item.disabled}
                onClick={() => handleItemClick(item, idx)}
                onMouseEnter={(e) => { if (!item.disabled) e.currentTarget.style.background = "var(--ui-fill-3)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                style={{
                  ...itemStyle,
                  color,
                  cursor: item.disabled ? "not-allowed" : "pointer",
                  opacity: item.disabled ? 0.4 : 1,
                }}
              >
                {confirming && item.confirmLabel ? item.confirmLabel : item.label}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}
