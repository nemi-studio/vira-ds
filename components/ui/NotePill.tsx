import type { CSSProperties } from "react";

export interface NotePillProps {
  icon: string;
  text: string;
  className?: string;
  style?: CSSProperties;
}

export function NotePill({ icon, text, className, style }: NotePillProps) {
  return (
    <span
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "flex-start",
        gap: "4px",
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        fontWeight: 500,
        padding: "var(--0-25) var(--0-5)",
        background: "var(--ui-fill-3)",
        color: "var(--ui-text-2)",
        borderRadius: "var(--radius-pill)",
        whiteSpace: "normal",
        ...style,
      }}
    >
      <span
        className="material-symbols-rounded"
        style={{ fontSize: "14px", lineHeight: 1, flexShrink: 0, marginTop: "1px" }}
      >
        {icon}
      </span>
      <span>{text}</span>
    </span>
  );
}
