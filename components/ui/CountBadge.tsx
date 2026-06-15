import type { CSSProperties } from "react";

export interface CountBadgeProps {
  value: number;
  className?: string;
  style?: CSSProperties;
}

export function CountBadge({ value, className, style }: CountBadgeProps) {
  if (value <= 0) return null;
  return (
    <span
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-micro)",
        fontWeight: 600,
        background: "var(--primary-500)",
        color: "var(--ui-fill-1)",
        borderRadius: "var(--radius-pill)",
        padding: "1px 7px",
        minWidth: "18px",
        lineHeight: "var(--line-height-ui)",
        flexShrink: 0,
        ...style,
      }}
    >
      {value}
    </span>
  );
}
