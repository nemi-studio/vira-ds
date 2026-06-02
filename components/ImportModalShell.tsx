"use client";

import { type ReactNode } from "react";
import { IconButton } from "@/components/ui";

interface ImportModalShellProps {
  icon?: ReactNode;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function ImportModalShell({
  icon,
  title,
  onClose,
  children,
  footer,
}: ImportModalShellProps) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "var(--1)",
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          background: "var(--ui-fill-1)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--modal-radius)",
          width: "var(--modal-md)",
          maxWidth: "calc(100vw - var(--2))",
          maxHeight: "var(--modal-max-height)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          fontFamily: "var(--font-jakarta)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: icon + title + close, left-aligned, divider beneath */}
        <div
          style={{
            padding: "var(--card-padding)",
            display: "flex",
            alignItems: "center",
            gap: "var(--1)",
            borderBottom: "1px solid var(--ui-border)",
            flexShrink: 0,
          }}
        >
          {icon && (
            <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
              {icon}
            </div>
          )}
          <h2
            style={{
              margin: 0,
              fontSize: "var(--text-section)",
              fontWeight: 500,
              color: "var(--ui-text-1)",
              fontFamily: "var(--font-jakarta)",
              flex: 1,
            }}
          >
            {title}
          </h2>
          <IconButton icon="close" size="sm" onClick={onClose} title="Close" />
        </div>

        {/* Body */}
        <div
          style={{
            padding: "var(--card-padding)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--card-gap)",
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
          }}
        >
          {children}
        </div>

        {/* Footer: divider above, right-aligned buttons */}
        {footer && (
          <div
            style={{
              padding: "var(--card-padding)",
              borderTop: "1px solid var(--ui-border)",
              display: "flex",
              justifyContent: "flex-end",
              gap: "var(--1)",
              flexShrink: 0,
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
