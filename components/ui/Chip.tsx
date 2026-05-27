"use client";

import React from "react";
import { NavIcon } from "./NavIcon";

type ChipVariant = "nav" | "filter" | "category" | "severity" | "badge";
type SeverityType = "error" | "warning";
type ChipSize = "default" | "sm";

interface ChipProps {
  variant: ChipVariant;
  active?: boolean;
  size?: ChipSize;
  icon?: string;
  onRemove?: () => void;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
  /** For severity variant — determines active colour */
  severityType?: SeverityType;
}

function resolveStyles(
  variant: ChipVariant,
  active: boolean,
  severityType?: SeverityType
): { chip: React.CSSProperties; icon: React.CSSProperties } {
  switch (variant) {
    case "nav":
    case "filter":
      return {
        chip: active
          ? { background: "var(--ui-fill-4)", color: "var(--ui-text-1)", border: "none", fontWeight: 700 }
          : { background: "var(--ui-fill-2)", color: "var(--ui-text-1)", border: "var(--chip-border-width) solid var(--ui-border)", fontWeight: 500 },
        icon: { color: active ? "var(--ui-text-1)" : "var(--ui-fill-6)" },
      };

    case "category":
      return {
        chip: active
          ? { background: "var(--ui-text-1)", color: "var(--ui-fill-1)", border: "none", fontWeight: 500 }
          : { background: "var(--ui-fill-3)", color: "var(--ui-text-2)", border: "var(--chip-border-width) solid var(--ui-border)", fontWeight: 400 },
        icon: {},
      };

    case "severity": {
      const activeBg = severityType === "warning" ? "#d97706" : "#dc2626";
      return {
        chip: active
          ? { background: activeBg, color: "#ffffff", border: "var(--chip-border-width) solid var(--ui-border)", fontWeight: 400 }
          : { background: "var(--ui-fill-3)", color: "var(--ui-text-2)", border: "var(--chip-border-width) solid var(--ui-border)", fontWeight: 400 },
        icon: {},
      };
    }

    case "badge":
      return {
        chip: {
          background: "var(--ui-fill-3)",
          color: "var(--ui-text-2)",
          border: "var(--chip-border-width) solid var(--ui-border)",
          fontWeight: 500,
          fontSize: "var(--body-4)",
          cursor: "default",
        },
        icon: {},
      };
  }
}

export function Chip({
  variant,
  active = false,
  size = "default",
  icon,
  onRemove,
  onClick,
  children,
  className,
  severityType = "error",
}: ChipProps) {
  const { chip: variantStyle, icon: iconStyle } = resolveStyles(variant, active, severityType);

  const baseStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: "var(--0-375)",
    borderRadius: "var(--chip-radius)",
    fontSize: "var(--chip-font-size)",
    padding:
      size === "sm"
        ? "var(--chip-padding-y-sm) var(--chip-padding-x-sm)"
        : "var(--chip-padding-y-lg) var(--chip-padding-x-lg)",
    cursor: onClick ? "pointer" : "default",
    transition: "background-color 200ms ease-in-out, border-color 200ms ease-in-out, color 200ms ease-in-out",
    fontFamily: "var(--font-jakarta), system-ui, sans-serif",
    lineHeight: 1,
    ...variantStyle,
  };

  return (
    <span
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      style={baseStyle}
      onClick={onClick}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      className={className}
    >
      {icon && (
        (variant === "nav" || variant === "filter") ? (
          <NavIcon iconName={icon} isActive={active} size={16} />
        ) : (
          <span
            className="material-symbols-rounded"
            style={{ fontSize: 16, ...iconStyle }}
          >
            {icon}
          </span>
        )
      )}
      {children}
      {onRemove && (
        <span
          role="button"
          tabIndex={0}
          aria-label="Remove"
          onClick={(e) => { e.stopPropagation(); onRemove(); }}
          onKeyDown={(e) => e.key === "Enter" && (e.stopPropagation(), onRemove())}
          style={{ display: "flex", alignItems: "center", cursor: "pointer", marginLeft: "var(--0-125)" }}
        >
          ×
        </span>
      )}
    </span>
  );
}
