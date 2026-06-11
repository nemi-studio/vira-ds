const PROVENANCE: Record<string, { icon: string; label: string }> = {
  watch:   { icon: "schedule",   label: "Watch" },
  counsel: { icon: "chat",       label: "Counsel" },
  manual:  { icon: "play_arrow", label: "Manual" },
};

export default function ProvenanceBadge({ source }: { source?: string }) {
  const entry = source ? PROVENANCE[source] : undefined;
  const icon  = entry?.icon  ?? "help";
  const label = entry?.label ?? "Unknown";

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "var(--0-25)",
        padding: "var(--chip-padding-y-sm) var(--chip-padding-x-sm)",
        borderRadius: "var(--radius-s)",
        background: "var(--ui-fill-3)",
        flexShrink: 0,
      }}
    >
      <span
        className="material-symbols-rounded"
        style={{ fontSize: "14px", color: "var(--ui-text-2)", lineHeight: 1 }}
      >
        {icon}
      </span>
      <span
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          fontWeight: 500,
          color: "var(--ui-text-2)",
          lineHeight: 1,
        }}
      >
        {label}
      </span>
    </span>
  );
}
