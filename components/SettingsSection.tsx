import type { ReactNode, CSSProperties } from "react";

// Shared structural token for all settings card headings.
const headingStyle: CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-section)",
  fontWeight: 600,
  color: "var(--ui-text-1)",
  margin: 0,
};

const descriptionStyle: CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  color: "var(--ui-text-2)",
  margin: 0,
  marginTop: "var(--0-25)",
};

const cardBase: CSSProperties = {
  width: "100%",
  border: "1px solid var(--color-border)",
  borderRadius: "var(--card-radius-list)",
  backgroundColor: "var(--ui-bg-1)",
};

interface SettingsSectionProps {
  title?: string;
  description?: string;
  /** CTA or icon rendered top-right of the header row. */
  action?: ReactNode;
  /**
   * Renders the Danger Zone variant — red-tinted border, "Danger zone"
   * eyebrow label, full-width children (rows handle their own padding).
   */
  danger?: boolean;
  /**
   * Removes inner card padding so children (list rows, divider rows) span
   * edge-to-edge. The header, if present, keeps its own padding and a
   * bottom border to separate it from the flush content.
   */
  flush?: boolean;
  children: ReactNode;
}

export function SettingsSection({
  title,
  description,
  action,
  danger = false,
  flush = false,
  children,
}: SettingsSectionProps) {
  // ── Danger Zone variant ───────────────────────────────────────────────────
  if (danger) {
    return (
      <div
        style={{
          width: "100%",
          border: "1px solid color-mix(in srgb, var(--relationship-negative) 40%, transparent)",
          borderRadius: "var(--card-radius-list)",
        }}
      >
        <div
          style={{
            padding: "var(--0-75) var(--section-gap)",
            borderBottom:
              "1px solid color-mix(in srgb, var(--relationship-negative) 20%, transparent)",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              fontWeight: 600,
              color: "var(--relationship-negative)",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            } as CSSProperties}
          >
            Danger zone
          </span>
        </div>
        {children}
      </div>
    );
  }

  const hasHeader = !!(title || action);

  // ── Flush variant (list rows that need edge-to-edge width) ────────────────
  if (flush) {
    return (
      <div style={cardBase}>
        {hasHeader && (
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: "var(--1)",
              padding: "var(--section-gap)",
              borderBottom: "1px solid var(--color-border)",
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
      </div>
    );
  }

  // ── Standard padded card ──────────────────────────────────────────────────
  return (
    <div style={{ ...cardBase, padding: "var(--section-gap)" }}>
      {hasHeader && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "var(--1)",
            marginBottom: "var(--card-gap)",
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
    </div>
  );
}
