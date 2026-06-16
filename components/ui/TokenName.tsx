import React from "react";

interface TokenNameProps {
  name: string;
  reserveAction?: boolean;        // default false; true reserves paddingRight:40px for top-right hover actions
  size?: "secondary" | "small";   // default "secondary"; Typography passes "small"
  style?: React.CSSProperties;    // escape hatch for per-card adjustments
  className?: string;
}

export function TokenName({
  name,
  reserveAction = false,
  size = "secondary",
  style,
  className,
}: TokenNameProps) {
  return (
    <p
      className={className}
      style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: size === "small" ? "var(--text-small)" : "var(--text-secondary)",
        fontWeight: 500,
        color: "var(--ui-text-1)",
        margin: 0,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        ...(reserveAction ? { paddingRight: "40px" } : {}),
        ...style,
      }}
    >
      {name}
    </p>
  );
}
