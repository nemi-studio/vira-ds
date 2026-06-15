import type { CSSProperties } from "react";

const SIZES = {
  xs: { px: 16, border: 2 },
  sm: { px: 20, border: 2 },
  md: { px: 24, border: 4 },
  lg: { px: 32, border: 4 },
} as const;

export interface SpinnerProps {
  size?: "xs" | "sm" | "md" | "lg";
  color?: string;
  className?: string;
  style?: CSSProperties;
}

export function Spinner({ size = "md", color = "var(--primary-500)", className, style }: SpinnerProps) {
  const { px, border } = SIZES[size];
  return (
    <div
      role="status"
      aria-label="Loading"
      className={`rounded-full animate-spin${className ? ` ${className}` : ""}`}
      style={{
        width: px,
        height: px,
        borderWidth: border,
        borderStyle: "solid",
        borderColor: `color-mix(in oklab, ${color} 30%, transparent)`,
        borderTopColor: color,
        ...style,
      }}
    />
  );
}
