"use client";

import { useState } from "react";
import Link from "next/link";
import type { ReactNode } from "react";

interface DataCardProps {
  leading?: ReactNode;
  primary: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  href?: string;
  hoverBg?: string;
  compact?: boolean;
}

export function DataCard({
  leading,
  primary,
  trailing,
  onClick,
  href,
  hoverBg = "var(--ui-fill-2)",
  compact = false,
}: DataCardProps) {
  const [hovered, setHovered] = useState(false);
  const isInteractive = !!(onClick || href);

  const padding = compact ? "var(--0-75)" : "var(--card-padding)";

  const cardStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "var(--0-75)",
    padding,
    background: isInteractive && hovered ? hoverBg : "var(--ui-fill-1)",
    border: "1px solid var(--ui-border)",
    borderRadius: "var(--card-radius)",
    transition: isInteractive ? "background 150ms ease" : undefined,
    cursor: isInteractive ? "pointer" : undefined,
    textDecoration: "none",
    color: "inherit",
  };

  const inner = (
    <>
      {leading}
      <div style={{ flex: 1, minWidth: 0 }}>
        {primary}
      </div>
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
        style={cardStyle}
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
      style={cardStyle}
    >
      {inner}
    </div>
  );
}
