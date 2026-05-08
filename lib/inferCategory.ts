export type TokenCategory =
  | "Colors"
  | "Typography"
  | "Size"
  | "Spacing"
  | "Radius"
  | "Motion"
  | "Other";

export function inferCategory(
  name: string,
  resolvedType?: string
): TokenCategory {
  const n = name.toLowerCase();

  // Figma type takes highest priority for unambiguous cases
  if (resolvedType === "COLOR") return "Colors";

  // Color — explicit color semantics
  if (/color|colour|bg|background|fill|brand|primary|secondary|neutral|danger|success|warning|palette|hue|tint|shade|stroke|surface|foreground|on-/.test(n)) return "Colors";

  // Typography — font identity only (family, weight, style)
  if (/font-family|font-weight|font-style|-family|-weight|typeface|letterform/.test(n)) return "Typography";

  // Size — dimensional type tokens and general sizing
  if (/font-size|line-height|letter-spacing|text-size|-size|-scale|-leading|-tracking/.test(n)) return "Size";

  // Spacing — layout distance tokens
  if (/spacing|space|gap|padding|margin|indent|inset|offset/.test(n)) return "Spacing";

  // Radius — border radius tokens
  if (/radius|rounded|corner/.test(n)) return "Radius";

  // Motion — animation and transition tokens
  if (/duration|easing|transition|animation|motion|delay|timing/.test(n)) return "Motion";

  return "Other";
}
