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

type MetaChipProps =
  | { variant?: "default"; label: string; accent?: boolean }
  | { variant: "severity"; label: string; severity: Severity }
  | { variant: "tone";     label: string; tone: Tone };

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
