"use client";

import React from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";

export interface NotificationBannerProps {
  icon: string;
  message: string;
  loading?: boolean;
  ctaLabel?: string;
  ctaHref?: string;
  onDismiss?: () => void;
}

export function NotificationBanner({
  icon,
  message,
  loading,
  ctaLabel,
  ctaHref,
  onDismiss,
}: NotificationBannerProps) {
  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "9px 12px 9px 16px",
        background: "color-mix(in srgb, var(--primary-500) 10%, transparent)",
        border: "0.8px solid color-mix(in srgb, var(--primary-500) 28%, transparent)",
        borderLeft: "3px solid var(--primary-500)",
        borderRadius: "var(--card-radius-list)",
      }}
    >
      <span
        style={{
          display: "flex",
          alignItems: "center",
          color: "var(--primary-500)",
          flexShrink: 0,
        }}
      >
        <Icon name={icon} size={15} />
      </span>

      <p
        style={{
          margin: 0,
          flex: 1,
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-1)",
          minWidth: 0,
        }}
      >
        {message}
      </p>

      {loading ? (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-25)", flexShrink: 0 }}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                width: "5px",
                height: "5px",
                borderRadius: "50%",
                backgroundColor: "var(--primary-500)",
                animation: "viraThinkPulse 1.4s ease-in-out infinite",
                animationDelay: `${i * 0.2}s`,
                display: "block",
              }}
            />
          ))}
        </div>
      ) : (
        <>
          {ctaLabel && ctaHref && (
            <Link
              href={ctaHref}
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                fontWeight: 500,
                color: "var(--primary-500)",
                textDecoration: "none",
                whiteSpace: "nowrap",
                flexShrink: 0,
              }}
            >
              {ctaLabel}
            </Link>
          )}

          {onDismiss && (
            <button
              onClick={(e) => {
                e.preventDefault();
                onDismiss();
              }}
              aria-label="Dismiss notification"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "2px",
                marginLeft: "2px",
                color: "var(--ui-text-2)",
                flexShrink: 0,
                lineHeight: 1,
              }}
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
