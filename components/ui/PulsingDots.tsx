"use client";
import React from "react";

export interface PulsingDotsProps {
  size?: "sm" | "md";
  color?: string;
  label?: string;
}

const DIMS = {
  sm: { dot: 3, gap: 2 },
  md: { dot: 5, gap: 3 },
};

export function PulsingDots({
  size = "sm",
  color = "currentColor",
  label = "Loading",
}: PulsingDotsProps) {
  const { dot, gap } = DIMS[size];
  return (
    <span
      role="status"
      aria-label={label}
      style={{
        display: "inline-grid",
        gridTemplateColumns: `repeat(2, ${dot}px)`,
        gap: `${gap}px`,
        flexShrink: 0,
        lineHeight: 0,
      }}
    >
      {[0, 1, 2, 3].map((i) => {
        const row = Math.floor(i / 2);
        const col = i % 2;
        return (
          <span
            key={i}
            className="pulsing-dot"
            style={{
              width: dot,
              height: dot,
              borderRadius: "50%",
              backgroundColor: color,
              animation: "viraThinkPulse 1.4s ease-in-out infinite",
              animationDelay: `${(row + col) * 0.15}s`,
              display: "block",
            }}
          />
        );
      })}
    </span>
  );
}
