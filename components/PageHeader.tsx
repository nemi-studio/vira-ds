"use client";

import { useState } from "react";
import Link from "next/link";
import type { ReactNode } from "react";

interface PageHeaderProps {
  primary: string;
  secondary?: string;
  backTo?: string;
  actionSlot?: ReactNode;
  filterSlot?: ReactNode;
  searchSlot?: ReactNode;
}

export default function PageHeader({
  primary,
  secondary,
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
      padding: "var(--1) var(--1-5) var(--0-75)",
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

        <h1 style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-page-title)",
          fontWeight: 600,
          color: "var(--ui-text-1)",
          margin: 0,
          flexShrink: 0,
        }}>
          {primary}
        </h1>

        {secondary && (
          <>
            <span style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-page-title)",
              fontWeight: 600,
              color: "var(--ui-text-2)",
              flexShrink: 0,
              userSelect: "none",
            }}>
              /
            </span>
            <span style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-page-title)",
              fontWeight: 600,
              color: "var(--ui-text-1)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              minWidth: 0,
            }}>
              {secondary}
            </span>
          </>
        )}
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
