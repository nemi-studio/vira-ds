export type Severity = "high" | "medium" | "low";

export const SEVERITY_CHIP: Record<Severity, { bg: string; color: string }> = {
  high:   { bg: "var(--relationship-negative-subtle)", color: "var(--relationship-negative)" },
  medium: { bg: "var(--confidence-medium-subtle)",     color: "var(--confidence-medium)"     },
  low:    { bg: "var(--relationship-neutral-subtle)",  color: "var(--relationship-neutral)"  },
};

export type Tone = "positive" | "negative" | "neutral";

export const TONE_CHIP: Record<Tone, { bg: string; color: string }> = {
  positive: { bg: "var(--relationship-positive-subtle)", color: "var(--relationship-positive)" },
  negative: { bg: "var(--relationship-negative-subtle)", color: "var(--relationship-negative)" },
  neutral:  { bg: "var(--ui-fill-3)",                    color: "var(--ui-text-2)"             },
};

export type Relationship = "works_well_with" | "doesnt_work_with" | "derived_from";

export const RELATIONSHIP_CHIP: Record<Relationship, { color: string; bg: string; border: string }> = {
  works_well_with:  { color: "var(--relationship-positive)", bg: "var(--relationship-positive-subtle)", border: "1px solid var(--relationship-positive)" },
  doesnt_work_with: { color: "var(--relationship-negative)", bg: "var(--relationship-negative-subtle)", border: "1px solid var(--relationship-negative)" },
  derived_from:     { color: "var(--relationship-neutral)",  bg: "var(--relationship-neutral-subtle)",  border: "1px solid var(--relationship-neutral)"  },
};

export const RELATIONSHIP_LABELS: Record<Relationship, string> = {
  works_well_with:  "Works well with",
  doesnt_work_with: "Doesn't work with",
  derived_from:     "Derived from",
};

export type Confidence = "high" | "medium" | "low";

export const CONFIDENCE_CHIP: Record<Confidence, { color: string; bg: string; border: string }> = {
  high:   { color: "var(--confidence-high)",   bg: "var(--confidence-high-subtle)",   border: "1px solid var(--confidence-high)" },
  medium: { color: "var(--confidence-medium)", bg: "var(--confidence-medium-subtle)", border: "1px solid var(--confidence-medium)" },
  low:    { color: "var(--confidence-low)",    bg: "var(--confidence-low-subtle)",    border: "1px solid var(--confidence-low)" },
};

export type Category = "Colors" | "Typography" | "Size" | "Spacing" | "Radius" | "Other";

export const CATEGORY_CHIP: Record<Category, { bg: string; color: string }> = {
  Colors:     { bg: "var(--confidence-high-subtle)",   color: "var(--primary-500)" },
  Typography: { bg: "var(--ui-fill-3)",                color: "var(--ui-text-2)" },
  Size:       { bg: "var(--confidence-medium-subtle)", color: "var(--confidence-medium)" },
  Spacing:    { bg: "var(--confidence-medium-subtle)", color: "var(--confidence-medium)" },
  Radius:     { bg: "var(--ui-fill-3)",                color: "var(--ui-text-2)" },
  Other:      { bg: "var(--ui-fill-3)",                color: "var(--ui-text-2)" },
};

type MetaChipProps =
  | { variant?: "default"; label: string; accent?: boolean }
  | { variant: "severity"; label: string; severity: Severity }
  | { variant: "tone";     label: string; tone: Tone }
  | { variant: "relationship"; relationship: Relationship; label?: string }
  | { variant: "confidence"; confidence: Confidence; label?: string }
  | { variant: "category"; category: Category; label?: string };

export function MetaChip(props: MetaChipProps) {
  if (props.variant === "severity") {
    const { bg, color } = SEVERITY_CHIP[props.severity];
    return (
      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        fontWeight: 600,
        padding: "var(--chip-padding-y-sm) var(--chip-padding-x-sm)",
        borderRadius: "var(--radius-s)",
        background: bg,
        color,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}>
        {props.label}
      </span>
    );
  }

  if (props.variant === "tone") {
    const { bg, color } = TONE_CHIP[props.tone];
    return (
      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        fontWeight: 600,
        padding: "var(--chip-padding-y-sm) var(--chip-padding-x-sm)",
        borderRadius: "var(--radius-s)",
        background: bg,
        color,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}>
        {props.label}
      </span>
    );
  }

  if (props.variant === "relationship") {
    const { color, bg, border } = RELATIONSHIP_CHIP[props.relationship];
    const label = props.label ?? RELATIONSHIP_LABELS[props.relationship];
    return (
      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        fontWeight: 500,
        padding: "2px 8px",
        borderRadius: "var(--radius-pill)",
        background: bg,
        color,
        border,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}>
        {label}
      </span>
    );
  }

  if (props.variant === "confidence") {
    const { color, bg, border } = CONFIDENCE_CHIP[props.confidence];
    const label = props.label ?? `${props.confidence} confidence`;
    return (
      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        fontWeight: 500,
        padding: "2px 8px",
        borderRadius: "var(--radius-pill)",
        background: bg,
        color,
        border,
        textTransform: "capitalize",
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}>
        {label}
      </span>
    );
  }

  if (props.variant === "category") {
    const { bg, color } = CATEGORY_CHIP[props.category] ?? CATEGORY_CHIP.Other;
    const label = props.label ?? props.category;
    return (
      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-micro)",
        fontWeight: 500,
        padding: "2px 8px",
        borderRadius: "var(--radius-pill)",
        background: bg,
        color,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}>
        {label}
      </span>
    );
  }

  return (
    <span style={{
      fontFamily: "var(--font-jakarta)",
      fontSize: "var(--text-micro)",
      fontWeight: 500,
      padding: "2px 8px",
      borderRadius: "999px",
      background: props.accent
        ? "color-mix(in srgb, var(--primary-500) 12%, transparent)"
        : "var(--ui-fill-3)",
      color: props.accent ? "var(--primary-500)" : "var(--ui-text-2)",
      whiteSpace: "nowrap",
      flexShrink: 0,
    }}>
      {props.label}
    </span>
  );
}
