"use client";

// --color-accent is not defined in globals.css.
// Using --primary-500 (canonical green accent) for current-plan border + badge.
// Flag for globals.css housekeeping pass.

import type { CSSProperties } from "react";
import { Button } from "@/components/ui";

const TIER_META = {
  free: {
    name: "Free",
    price: "Free",
    features: [
      "1 project",
      "5 conversations / month",
      "15 messages per conversation",
      "Basic Pulse score",
      "1 monitored URL",
      "7-day audit history",
    ],
  },
  pro: {
    name: "Pro",
    price: "$29 / month",
    features: [
      "Unlimited projects",
      "Unlimited conversations",
      "50 messages per conversation",
      "Full Pulse with trends",
      "Export reports",
      "10 monitored URLs",
      "12-month audit history",
    ],
  },
  enterprise: {
    name: "Enterprise",
    price: "Contact sales",
    features: [
      "Everything in Pro, unlimited",
      "SSO / SAML",
      "Multi-brand support",
      "Data residency options",
      "Dedicated support",
    ],
  },
} as const;

interface BillingPlanCardProps {
  tier: "free" | "pro" | "enterprise";
  isCurrent: boolean;
  usage?: { used: number; limit: number };
  onUpgrade?: () => void;
  onContactSales?: () => void;
}

export function BillingPlanCard({
  tier,
  isCurrent,
  usage,
  onUpgrade,
  onContactSales,
}: BillingPlanCardProps) {
  const meta = TIER_META[tier];

  const cardStyle: CSSProperties = {
    background: "var(--ui-fill-1)",
    borderRadius: "var(--radius-lg)",
    padding: "var(--card-padding)",
    border: isCurrent
      ? "2px solid var(--primary-500)"
      : "1px solid var(--ui-border)",
  };

  const handleSales = onContactSales ?? (() => { window.location.href = "mailto:sales@vira.tools"; });

  let cta: React.ReactNode = null;
  if (isCurrent) {
    cta = (
      <span style={{
        display: "inline-flex",
        alignItems: "center",
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        fontWeight: 500,
        color: "var(--primary-500)",
        background: "color-mix(in srgb, var(--primary-500) 12%, transparent)",
        border: "1px solid color-mix(in srgb, var(--primary-500) 35%, transparent)",
        borderRadius: "var(--radius-pill)",
        padding: "var(--0-25) var(--0-75)",
        whiteSpace: "nowrap",
      }}>
        Current plan
      </span>
    );
  } else if (tier === "pro" && onUpgrade) {
    cta = <Button variant="primary" onClick={onUpgrade}>Upgrade to Pro</Button>;
  } else if (tier === "enterprise") {
    cta = <Button variant="ghost" onClick={handleSales}>Contact sales</Button>;
  }

  return (
    <div style={cardStyle}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--1)" }}>
        <div>
          <p style={{ margin: 0, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)" }}>
            {meta.name}
          </p>
          <p style={{ margin: "var(--0-25) 0 0", fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-2)" }}>
            {meta.price}
          </p>
        </div>
        {cta && <div style={{ flexShrink: 0 }}>{cta}</div>}
      </div>

      {/* Features */}
      <ul style={{
        margin: "var(--block-gap) 0 0",
        paddingLeft: "var(--1)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--0-5)",
        listStyleType: "disc",
      }}>
        {meta.features.map((f) => (
          <li key={f} style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
            {f}
          </li>
        ))}
      </ul>

      {/* Usage — only on current tier when usage prop provided */}
      {isCurrent && usage && (
        <p style={{ margin: "var(--0-5) 0 0", fontFamily: "var(--font-lora)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
          {usage.used} / {usage.limit} {usage.limit === 1 ? "project" : "projects"} used
        </p>
      )}
    </div>
  );
}
