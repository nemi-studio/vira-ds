"use client";

import { useState } from "react";
import Link from "next/link";
import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  backTo?: string;
  actionSlot?: ReactNode;
  filterSlot?: ReactNode;
  searchSlot?: ReactNode;
}

export default function PageHeader({
  title,
  backTo,
  actionSlot,
  filterSlot,
  searchSlot,
}: PageHeaderProps) {
  const [backHovered, setBackHovered] = useState(false);

  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      padding: "var(--0-75) var(--1-5)",
      minHeight: "var(--header-min-height)",
      borderBottom: "1px solid var(--ui-border)",
      gap: "var(--0-5)",
      flexShrink: 0,
    }}>

      {/* Left: optional back arrow + primary / secondary */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)", flex: 1, minWidth: 0 }}>
        {backTo && (
          <Link
            href={backTo}
            aria-label="Go back"
            onMouseEnter={() => setBackHovered(true)}
            onMouseLeave={() => setBackHovered(false)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              color: backHovered ? "var(--ui-text-1)" : "var(--ui-text-2)",
              textDecoration: "none",
              flexShrink: 0,
              transition: "color 150ms ease",
            }}
          >
            <span className="material-symbols-rounded" style={{ fontSize: 18, lineHeight: 1 }}>
              arrow_back
            </span>
          </Link>
        )}

        <h1 title={title} style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-body)",
          fontWeight: 600,
          color: "var(--ui-text-1)",
          margin: 0,
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          {title}
        </h1>
      </div>

      {/* Right: search + filter slots */}
      {(filterSlot || searchSlot || actionSlot) && (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)", flexShrink: 0, marginRight: "var(--counsel-toggle-reserve, 0px)", transition: "margin-right 200ms ease" }}>
          {searchSlot}
          {filterSlot}
          {actionSlot}
        </div>
      )}

    </div>
  );
}
