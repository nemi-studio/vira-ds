"use client";

import { Button } from "@/components/ui";

interface LockedSectionProps {
  title: string;
  description?: string;
  onUpgrade: () => void;
}

export function LockedSection({ title, description, onUpgrade }: LockedSectionProps) {
  return (
    <div style={{
      background: "var(--ui-fill-2)",
      border: "1px solid var(--ui-border)",
      borderRadius: "var(--card-radius-metric)",
      padding: "var(--card-padding)",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "var(--1)",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--0-75)" }}>
        <span
          className="material-symbols-rounded"
          style={{ fontSize: "18px", color: "var(--ui-text-2)", fontVariationSettings: "'FILL' 0" }}
        >
          lock
        </span>
        <div>
          <p style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            fontWeight: 500,
            color: "var(--ui-text-1)",
            margin: 0,
          }}>
            {title}
          </p>
          {description && (
            <p style={{
              fontFamily: "var(--font-lora)",
              fontSize: "var(--text-small)",
              color: "var(--ui-text-2)",
              margin: "2px 0 0",
            }}>
              {description}
            </p>
          )}
        </div>
      </div>
      <span style={{ flexShrink: 0 }}>
        <Button variant="primary" onClick={onUpgrade}>
          Upgrade to Pro
        </Button>
      </span>
    </div>
  );
}
