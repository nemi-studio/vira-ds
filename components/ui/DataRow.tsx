"use client";

import { useState } from "react";
import Link from "next/link";
import type { ReactNode } from "react";

interface DataRowProps {
  leading?: ReactNode;
  primary: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  href?: string;
  isLast?: boolean;
  compact?: boolean;
  noPaddingX?: boolean;
  hoverBg?: string;
}

export function DataRow({
  leading,
  primary,
  trailing,
  onClick,
  href,
  isLast = false,
  compact = false,
  noPaddingX = false,
  hoverBg = "var(--ui-fill-2)",
}: DataRowProps) {
  const [hovered, setHovered] = useState(false);
  const isInteractive = !!(onClick || href);

  const paddingV = compact ? "var(--0-5)" : "var(--0-75)";
  const paddingH = noPaddingX ? "0" : (compact ? "var(--0-75)" : "var(--1)");

  const rowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "var(--0-75)",
    padding: `${paddingV} ${paddingH}`,
    borderBottom: isLast ? "none" : "1px solid var(--ui-border)",
    background: isInteractive && hovered ? hoverBg : "transparent",
    transition: isInteractive ? "background 150ms ease" : undefined,
    cursor: isInteractive ? "pointer" : undefined,
    textDecoration: "none",
    color: "inherit",
  };

  const inner = (
    <>
      {leading}
      <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center" }}>
        {primary}
      </span>
      {trailing && (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)", flexShrink: 0 }}>
          {trailing}
        </div>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        style={rowStyle}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {inner}
      </Link>
    );
  }

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") onClick(); } : undefined}
      onMouseEnter={isInteractive ? () => setHovered(true) : undefined}
      onMouseLeave={isInteractive ? () => setHovered(false) : undefined}
      style={rowStyle}
    >
      {inner}
    </div>
  );
}
