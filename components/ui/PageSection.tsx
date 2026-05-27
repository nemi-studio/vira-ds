import { ReactNode } from "react";

export function PageSection({
  title,
  children,
  borderBottom = true,
}: {
  title: string;
  children: ReactNode;
  borderBottom?: boolean;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
      <h2
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-section)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
          paddingBottom: borderBottom ? "var(--card-gap)" : undefined,
          borderBottom: borderBottom ? "0.8px solid var(--ui-border)" : undefined,
        }}
      >
        {title}
      </h2>
      {children}
    </div>
  );
}
