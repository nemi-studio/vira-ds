"use client";

import React, { useState } from "react";

interface InputProps {
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  icon?: string;
  type?: "text" | "search" | "email" | "password";
  disabled?: boolean;
  className?: string;
}

export function Input({
  placeholder,
  value,
  onChange,
  icon,
  type = "text",
  disabled = false,
  className,
}: InputProps) {
  const [focused, setFocused] = useState(false);

  const wrapperStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "var(--0-5)",
    background: "var(--ui-fill-2)",
    color: "var(--ui-text-1)",
    border: focused ? "var(--input-border-width, 1px) solid var(--ui-text-1)" : "var(--input-border)",
    borderRadius: "var(--input-radius)",
    padding: "var(--input-padding-y) var(--input-padding-x)",
    fontSize: "var(--input-font-size)",
    fontFamily: "var(--font-jakarta), system-ui, sans-serif",
    width: "100%",
    opacity: disabled ? 0.4 : 1,
    transition: "border-color 150ms ease-in-out",
    boxSizing: "border-box",
  };

  const inputStyle: React.CSSProperties = {
    flex: 1,
    background: "transparent",
    border: "none",
    outline: "none",
    color: "inherit",
    fontSize: "inherit",
    fontFamily: "inherit",
    padding: 0,
    margin: 0,
    minWidth: 0,
  };

  return (
    <label style={wrapperStyle} className={className}>
      {icon && (
        <span
          className="material-symbols-rounded"
          style={{ fontSize: 16, color: "var(--ui-fill-6)", flexShrink: 0 }}
        >
          {icon}
        </span>
      )}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        style={inputStyle}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </label>
  );
}
