"use client";

import React, { useState } from "react";

type IconButtonSize = "sm" | "default" | "lg";
type IconButtonVariant = "default" | "boxed";

interface IconButtonProps {
  icon: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  size?: IconButtonSize;
  variant?: IconButtonVariant;
  shape?: "default" | "pill";
  selected?: boolean;
  disabled?: boolean;
  className?: string;
  title?: string;
  /** Numeric badge — only rendered for variant="boxed"; ignored otherwise. */
  badge?: number;
  "aria-haspopup"?: React.AriaAttributes["aria-haspopup"];
  "aria-expanded"?: boolean;
}

const iconFontSize: Record<IconButtonSize, number> = {
  sm: 14,
  default: 18,
  lg: 22,
};

const variantBaseStyle: Record<IconButtonVariant, React.CSSProperties> = {
  default: {
    background: "transparent",
    color: "var(--ui-text-2)",
    border: "none",
    borderRadius: "var(--radius-xs)",
    padding: "var(--0-25)",
  },
  boxed: {
    background: "var(--ui-fill-2)",
    color: "var(--ui-text-1)",
    border: "1px solid var(--ui-border)",
    borderRadius: "var(--radius-md)",
    width: 30,
    height: 30,
    padding: 0,
  },
};

export function IconButton({
  icon,
  onClick,
  size = "default",
  variant = "default",
  shape = "default",
  selected = false,
  disabled = false,
  className,
  title,
  badge,
  "aria-haspopup": ariaHasPopup,
  "aria-expanded": ariaExpanded,
}: IconButtonProps) {
  const [hovered, setHovered] = useState(false);

  const base = variantBaseStyle[variant];
  const active = selected || (hovered && !disabled);
  const isPill = shape === "pill";
  const iconFilled = selected || (badge != null && badge > 0);
  const showBadge = variant === "boxed" && badge != null && badge > 0;

  const style: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.4 : 1,
    transition: "background 200ms ease-in-out",
    lineHeight: 1,
    ...base,
    ...(isPill && {
      padding: "var(--0-375)",
      borderRadius: "var(--radius-pill)",
    }),
    background: isPill ? "var(--ui-fill-3)" : (active ? "var(--ui-fill-3)" : base.background),
  };

  return (
    <button
      type="button"
      style={style}
      onClick={!disabled ? onClick : undefined}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-haspopup={ariaHasPopup}
      aria-expanded={ariaExpanded}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={className}
    >
      <span
        className="material-symbols-rounded"
        style={{
          fontSize: iconFontSize[size],
          fontVariationSettings: iconFilled ? "'FILL' 1" : "'FILL' 0",
        }}
      >
        {icon}
      </span>
      {showBadge && (
        <span style={{
          position: "absolute",
          top: "calc(-1 * var(--0-25))",
          right: "calc(-1 * var(--0-25))",
          width: "var(--1)",
          height: "var(--1)",
          borderRadius: "var(--radius-pill)",
          background: "var(--primary-500)",
          color: "var(--ui-fill-1)",
          fontSize: "var(--text-micro)",
          fontWeight: 500,
          lineHeight: 1,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1,
        }}>
          {badge > 9 ? "9+" : String(badge)}
        </span>
      )}
    </button>
  );
}
