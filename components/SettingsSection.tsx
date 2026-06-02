import type { ReactNode, CSSProperties } from "react";

// Note: --text-section-title is not defined in globals.css.
// Using --text-section (20px / --body-1) as the canonical nearest token.
const headingStyle: CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-section)",
  fontWeight: 600,
  color: "var(--ui-text-1)",
  margin: 0,
};

const descriptionStyle: CSSProperties = {
  fontFamily: "var(--font-lora)",
  fontSize: "var(--text-body)",
  color: "var(--ui-text-2)",
  margin: 0,
  marginTop: "var(--0-25)",
  lineHeight: 1.5,
};

const cardBase: CSSProperties = {
  width: "100%",
  border: "1px solid var(--ui-border)",
  borderRadius: "var(--radius-lg)",
  backgroundColor: "var(--ui-fill-1)",
};

interface SettingsSectionProps {
  title?: string;
  description?: string;
  /** CTA or icon rendered top-right of the header row. */
  action?: ReactNode;
  /** Right-aligned slot rendered below body, separated by --block-gap. */
  footer?: ReactNode;
  /**
   * 'destructive' tints the card border with --color-destructive.
   * Wired but unused in Directive A; available for future danger-row cards.
   */
  tone?: "default" | "destructive";
  /**
   * Renders the Danger Zone variant — red-tinted border, "Danger zone"
   * eyebrow label, full-width children (rows handle their own padding).
   */
  danger?: boolean;
  /**
   * Removes inner card padding so children (list rows, divider rows) span
   * edge-to-edge. The header keeps its own padding and a bottom border.
   */
  flush?: boolean;
  children?: ReactNode;
}

export function SettingsSection({
  title,
  description,
  action,
  footer,
  tone = "default",
  danger = false,
  flush = false,
  children,
}: SettingsSectionProps) {
  // ── Danger Zone variant ──────────────────────────────────────────────────────
  if (danger) {
    return (
      <div
        style={{
          ...cardBase,
          border: "1px solid color-mix(in srgb, var(--relationship-negative) 40%, transparent)",
        }}
      >
        <div
          style={{
            padding: "var(--0-75) var(--section-gap)",
            borderBottom:
              "1px solid color-mix(in srgb, var(--relationship-negative) 20%, transparent)",
          }}
        >
          <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)" }}>
            Danger zone
          </span>
        </div>
        {children}
      </div>
    );
  }

  const borderStyle =
    tone === "destructive"
      ? "1px solid var(--color-destructive)"
      : "1px solid var(--ui-border)";

  const hasHeader = !!(title || action);

  // ── Flush variant (list rows that need edge-to-edge width) ───────────────────
  if (flush) {
    return (
      <div style={{ ...cardBase, border: borderStyle }}>
        {hasHeader && (
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: "var(--1)",
              padding: "var(--section-gap)",
              borderBottom: "1px solid var(--ui-border)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              {title && <h2 style={headingStyle}>{title}</h2>}
              {description && <p style={descriptionStyle}>{description}</p>}
            </div>
            {action && <div style={{ flexShrink: 0 }}>{action}</div>}
          </div>
        )}
        {children}
        {footer && (
          <div style={{ display: "flex", justifyContent: "flex-end", padding: "var(--section-gap)", paddingTop: 0 }}>
            {footer}
          </div>
        )}
      </div>
    );
  }

  // ── Standard padded card ─────────────────────────────────────────────────────
  return (
    <div style={{ ...cardBase, border: borderStyle, padding: "var(--section-gap)" }}>
      {hasHeader && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "var(--1)",
            marginBottom: children ? "var(--block-gap)" : undefined,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            {title && <h2 style={headingStyle}>{title}</h2>}
            {description && <p style={descriptionStyle}>{description}</p>}
          </div>
          {action && <div style={{ flexShrink: 0 }}>{action}</div>}
        </div>
      )}
      {children && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--block-gap)" }}>
          {children}
        </div>
      )}
      {footer && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "var(--block-gap)" }}>
          {footer}
        </div>
      )}
    </div>
  );
}
