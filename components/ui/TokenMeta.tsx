import React from "react";

interface TokenMetaProps {
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}

export function TokenMeta({ children, style, className }: TokenMetaProps) {
  return (
    <p
      className={className}
      style={{
        fontFamily: "var(--font-jetbrains)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-2)",
        margin: 0,
        ...style,
      }}
    >
      {children}
    </p>
  );
}
