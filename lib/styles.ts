import type { CSSProperties } from "react";

export const descriptionTextStyle: CSSProperties = {
  fontFamily: "var(--font-lora)",
  fontSize: "var(--text-secondary)",
  color: "var(--ui-text-2)",
  margin: 0,
};

export const SECTION_HEADER: CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-small)",
  fontWeight: 500,
  color: "var(--ui-text-2)",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  padding: "var(--0-5) var(--0-75) var(--0-25) var(--0-75)",
  margin: 0,
};

export const DIVIDER: CSSProperties = {
  height: "1px",
  background: "var(--ui-border)",
  margin: "var(--0-25) 0",
};

export const CLEAR_ITEM: CSSProperties = {
  display: "block",
  width: "100%",
  padding: "var(--0-5) var(--0-75)",
  background: "transparent",
  border: "none",
  borderRadius: "var(--radius-sm)",
  cursor: "pointer",
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-small)",
  color: "var(--ui-text-2)",
  textAlign: "left",
  textDecoration: "none",
};

export function menuItemStyle(checked: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: "var(--0-75)",
    padding: "var(--0-5) var(--0-75)",
    background: checked ? "var(--ui-fill-3)" : "transparent",
    border: "none",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-secondary)",
    color: "var(--ui-text-1)",
    textAlign: "left",
    width: "100%",
  };
}
