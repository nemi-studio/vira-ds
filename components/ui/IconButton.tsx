"use client";

import React, { useState } from "react";

type IconButtonSize = "sm" | "default" | "lg";
type IconButtonVariant = "default" | "ghost";

interface IconButtonProps {
  icon: string;
  onClick?: () => void;
  size?: IconButtonSize;
  variant?: IconButtonVariant;
  selected?: boolean;
  disabled?: boolean;
  className?: string;
  title?: string;
}

const iconFontSize: Record<IconButtonSize, number> = {
  sm: 14,
  default: 18,
  lg: 22,
};

export function IconButton({
  icon,
  onClick,
  size = "default",
  variant = "default",
  selected = false,
  disabled = false,
  className,
  title,
}: IconButtonProps) {
  const [hovered, setHovered] = useState(false);

  const style: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background:
      selected || (hovered && !disabled) ? "var(--ui-fill-3)" : "transparent",
    color: "var(--ui-text-2)",
    border: "none",
    borderRadius: "var(--radius-xs)",
    padding: "var(--0-25)",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.4 : 1,
    transition: "background 200ms ease-in-out",
    lineHeight: 1,
  };

  return (
    <button
      type="button"
      style={style}
      onClick={!disabled ? onClick : undefined}
      disabled={disabled}
      title={title}
      aria-label={title}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={className}
    >
      <span
        className="material-symbols-rounded"
        style={{
          fontSize: iconFontSize[size],
          fontVariationSettings: selected ? "'FILL' 1" : "'FILL' 0",
        }}
      >
        {icon}
      </span>
    </button>
  );
}
