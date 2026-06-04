"use client";

import type { Tier } from "@/lib/getTier";

const TIER_LABEL: Record<Tier, string> = {
  free: "Free",
  pro: "Pro",
  enterprise: "Enterprise",
};

const TIER_STYLE: Record<Tier, React.CSSProperties> = {
  free: {
    color: "var(--ui-text-2)",
    background: "var(--ui-fill-3)",
    border: "1px solid var(--ui-border)",
  },
  pro: {
    color: "var(--primary-500)",
    background: "color-mix(in srgb, var(--primary-500) 12%, transparent)",
    border: "1px solid color-mix(in srgb, var(--primary-500) 35%, transparent)",
  },
  enterprise: {
    color: "var(--primary-500)",
    background: "color-mix(in srgb, var(--primary-500) 20%, transparent)",
    border: "1px solid color-mix(in srgb, var(--primary-500) 50%, transparent)",
  },
};

export function TierPill({ tier }: { tier: Tier }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        fontWeight: 500,
        borderRadius: "var(--radius-pill)",
        padding: "var(--0-25) var(--0-75)",
        whiteSpace: "nowrap",
        flexShrink: 0,
        ...TIER_STYLE[tier],
      }}
    >
      {TIER_LABEL[tier]}
    </span>
  );
}
