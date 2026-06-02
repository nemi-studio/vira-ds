import type { ReactNode, CSSProperties } from "react";

const labelStyle: CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  fontWeight: 500,
  color: "var(--ui-text-1)",
  display: "block",
  margin: 0,
};

const descriptionStyle: CSSProperties = {
  fontFamily: "var(--font-lora)",
  fontSize: "var(--text-small)",
  color: "var(--ui-text-2)",
  margin: 0,
  marginTop: "var(--0-25)",
  lineHeight: 1.5,
};

interface SettingsRowProps {
  label: string;
  description?: string;
  /** The control. Optional — rows can be label+description+action with no input. */
  children?: ReactNode;
  /**
   * When present, switches to inline layout:
   * label+description on the left, action node pinned right.
   * children (if also provided) render below the inline row, gap --0-25.
   */
  action?: ReactNode;
}

export function SettingsRow({ label, description, children, action }: SettingsRowProps) {
  // ── Inline layout (action present) ──────────────────────────────────────────
  if (action !== undefined) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--1)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
            <label style={labelStyle}>{label}</label>
            {description && <p style={descriptionStyle}>{description}</p>}
          </div>
          <div style={{ flexShrink: 0 }}>{action}</div>
        </div>
        {children !== undefined && <div>{children}</div>}
      </div>
    );
  }

  // ── Stacked layout (no action) ───────────────────────────────────────────────
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-25)" }}>
      <label style={labelStyle}>{label}</label>
      {description && <p style={descriptionStyle}>{description}</p>}
      {children !== undefined && <div>{children}</div>}
    </div>
  );
}
