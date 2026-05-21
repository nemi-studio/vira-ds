"use client";

import React from "react";

type ButtonVariant = "primary" | "ghost" | "destructive" | "text" | "text-danger";
type ButtonSize = "default" | "sm";

interface ButtonProps {
  variant: ButtonVariant;
  size?: ButtonSize;
  icon?: string;
  iconPosition?: "left" | "right";
  loading?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
  type?: "button" | "submit";
}

const variantStyles: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    background: "var(--ui-text-1)",
    color: "var(--ui-fill-1)",
    border: "none",
    fontWeight: 500,
  },
  ghost: {
    background: "transparent",
    color: "var(--ui-text-2)",
    border: "var(--btn-border-width) solid var(--ui-border)",
    fontWeight: 400,
  },
  destructive: {
    background: "#dc2626",
    color: "#ffffff",
    border: "none",
    fontWeight: 500,
  },
  text: {
    background: "transparent",
    color: "var(--ui-text-2)",
    border: "none",
    fontWeight: 400,
  },
  "text-danger": {
    background: "transparent",
    color: "#dc2626",
    border: "none",
    fontWeight: 500,
  },
};

function Spinner() {
  return (
    <span
      style={{
        display: "inline-block",
        width: 14,
        height: 14,
        border: "2px solid currentColor",
        borderTopColor: "transparent",
        borderRadius: "50%",
        animation: "btnSpin 600ms linear infinite",
        flexShrink: 0,
      }}
    />
  );
}

export function Button({
  variant,
  size = "default",
  icon,
  iconPosition = "left",
  loading = false,
  disabled = false,
  onClick,
  children,
  className,
  type = "button",
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const baseStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: "var(--0-375)",
    borderRadius: "var(--btn-radius)",
    fontSize: size === "sm" ? "var(--body-4)" : "var(--btn-font-size)",
    padding:
      size === "sm"
        ? "var(--btn-padding-y-sm) var(--btn-padding-x-sm)"
        : "var(--btn-padding-y) var(--btn-padding-x)",
    cursor: isDisabled ? "not-allowed" : "pointer",
    opacity: isDisabled ? 0.4 : 1,
    transition: "opacity 200ms ease-in-out",
    fontFamily: "var(--font-jakarta), system-ui, sans-serif",
    lineHeight: 1,
    ...variantStyles[variant],
  };

  const iconEl = loading ? (
    <Spinner />
  ) : icon ? (
    <span className="material-symbols-rounded" style={{ fontSize: 16 }}>
      {icon}
    </span>
  ) : null;

  return (
    <>
      <style>{`@keyframes btnSpin { to { transform: rotate(360deg); } }`}</style>
      <button
        type={type}
        style={baseStyle}
        disabled={isDisabled}
        onClick={!isDisabled ? onClick : undefined}
        className={className}
      >
        {iconPosition === "left" && iconEl}
        {children}
        {iconPosition === "right" && iconEl}
      </button>
    </>
  );
}
