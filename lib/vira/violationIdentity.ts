import { createHash } from "crypto";
import type { KeyStrategy } from "@/lib/vira/lifecycle";

/**
 * Stable cross-scan identity for violations.
 *
 * A violation's identity is `sha256(projectId : surfaceId : rule : normalize(foundValue))`.
 * The whole point of `normalizeFoundValue` is collision-collapse: two semantically
 * identical CSS values (`#fff` and `#ffffff`, `red` and `#ff0000`, `0` and `0px`)
 * MUST produce the same key, or the same drift fragments into multiple Violation
 * documents and cross-scan resolution breaks.
 *
 * IMPORTANT — this function is Vira-internal and its output is FROZEN once shipped.
 * The MCP track treats `violationKey` as an opaque token (it never recomputes it),
 * so changing this normalizer re-keys history. See the Vira↔MCP contract §2/§9.
 *
 * Lossless boundary (locked): only LOSSLESS conversions collapse.
 *   - rgba(…, 1)  → #rrggbb           (alpha == 1 → hex)
 *   - rgba(…, <1) → rgba(r, g, b, a)  (alpha < 1 stays canonical rgba — NOT hex)
 *   - hsl/hsla follow the same alpha rule
 *   - named colors → hex
 */

const CSS_NAMED_COLORS: Record<string, string> = {
  aliceblue: "#f0f8ff", antiquewhite: "#faebd7", aqua: "#00ffff", aquamarine: "#7fffd4",
  azure: "#f0ffff", beige: "#f5f5dc", bisque: "#ffe4c4", black: "#000000",
  blanchedalmond: "#ffebcd", blue: "#0000ff", blueviolet: "#8a2be2", brown: "#a52a2a",
  burlywood: "#deb887", cadetblue: "#5f9ea0", chartreuse: "#7fff00", chocolate: "#d2691e",
  coral: "#ff7f50", cornflowerblue: "#6495ed", cornsilk: "#fff8dc", crimson: "#dc143c",
  cyan: "#00ffff", darkblue: "#00008b", darkcyan: "#008b8b", darkgoldenrod: "#b8860b",
  darkgray: "#a9a9a9", darkgreen: "#006400", darkgrey: "#a9a9a9", darkkhaki: "#bdb76b",
  darkmagenta: "#8b008b", darkolivegreen: "#556b2f", darkorange: "#ff8c00", darkorchid: "#9932cc",
  darkred: "#8b0000", darksalmon: "#e9967a", darkseagreen: "#8fbc8f", darkslateblue: "#483d8b",
  darkslategray: "#2f4f4f", darkslategrey: "#2f4f4f", darkturquoise: "#00ced1", darkviolet: "#9400d3",
  deeppink: "#ff1493", deepskyblue: "#00bfff", dimgray: "#696969", dimgrey: "#696969",
  dodgerblue: "#1e90ff", firebrick: "#b22222", floralwhite: "#fffaf0", forestgreen: "#228b22",
  fuchsia: "#ff00ff", gainsboro: "#dcdcdc", ghostwhite: "#f8f8ff", gold: "#ffd700",
  goldenrod: "#daa520", gray: "#808080", green: "#008000", greenyellow: "#adff2f",
  grey: "#808080", honeydew: "#f0fff0", hotpink: "#ff69b4", indianred: "#cd5c5c",
  indigo: "#4b0082", ivory: "#fffff0", khaki: "#f0e68c", lavender: "#e6e6fa",
  lavenderblush: "#fff0f5", lawngreen: "#7cfc00", lemonchiffon: "#fffacd", lightblue: "#add8e6",
  lightcoral: "#f08080", lightcyan: "#e0ffff", lightgoldenrodyellow: "#fafad2", lightgray: "#d3d3d3",
  lightgreen: "#90ee90", lightgrey: "#d3d3d3", lightpink: "#ffb6c1", lightsalmon: "#ffa07a",
  lightseagreen: "#20b2aa", lightskyblue: "#87cefa", lightslategray: "#778899", lightslategrey: "#778899",
  lightsteelblue: "#b0c4de", lightyellow: "#ffffe0", lime: "#00ff00", limegreen: "#32cd32",
  linen: "#faf0e6", magenta: "#ff00ff", maroon: "#800000", mediumaquamarine: "#66cdaa",
  mediumblue: "#0000cd", mediumorchid: "#ba55d3", mediumpurple: "#9370db", mediumseagreen: "#3cb371",
  mediumslateblue: "#7b68ee", mediumspringgreen: "#00fa9a", mediumturquoise: "#48d1cc",
  mediumvioletred: "#c71585", midnightblue: "#191970", mintcream: "#f5fffa", mistyrose: "#ffe4e1",
  moccasin: "#ffe4b5", navajowhite: "#ffdead", navy: "#000080", oldlace: "#fdf5e6",
  olive: "#808000", olivedrab: "#6b8e23", orange: "#ffa500", orangered: "#ff4500",
  orchid: "#da70d6", palegoldenrod: "#eee8aa", palegreen: "#98fb98", paleturquoise: "#afeeee",
  palevioletred: "#db7093", papayawhip: "#ffefd5", peachpuff: "#ffdab9", peru: "#cd853f",
  pink: "#ffc0cb", plum: "#dda0dd", powderblue: "#b0e0e6", purple: "#800080",
  rebeccapurple: "#663399", red: "#ff0000", rosybrown: "#bc8f8f", royalblue: "#4169e1",
  saddlebrown: "#8b4513", salmon: "#fa8072", sandybrown: "#f4a460", seagreen: "#2e8b57",
  seashell: "#fff5ee", sienna: "#a0522d", silver: "#c0c0c0", skyblue: "#87ceeb",
  slateblue: "#6a5acd", slategray: "#708090", slategrey: "#708090", snow: "#fffafa",
  springgreen: "#00ff7f", steelblue: "#4682b4", tan: "#d2b48c", teal: "#008080",
  thistle: "#d8bfd8", tomato: "#ff6347", turquoise: "#40e0d0", violet: "#ee82ee",
  wheat: "#f5deb3", white: "#ffffff", whitesmoke: "#f5f5f5", yellow: "#ffff00",
  yellowgreen: "#9acd32",
};

type Rgba = { r: number; g: number; b: number; a: number };

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHex(r: number, g: number, b: number): string {
  const h = (n: number) => clampByte(n).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** Parse an alpha token that may be a decimal ("0.5") or a percentage ("50%"). */
function parseAlpha(raw: string | undefined): number {
  if (raw == null || raw === "") return 1;
  const t = raw.trim();
  if (t.endsWith("%")) return Math.max(0, Math.min(1, parseFloat(t) / 100));
  return Math.max(0, Math.min(1, parseFloat(t)));
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

/** Try to parse a string into {r,g,b,a}; returns null if it is not a recognized color. */
function parseColor(value: string): Rgba | null {
  const v = value.trim().toLowerCase();

  // Named color
  if (CSS_NAMED_COLORS[v]) {
    const hex = CSS_NAMED_COLORS[v];
    return { r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16), a: 1 };
  }

  // Hex (3/4/6/8)
  const hexMatch = v.match(/^#([0-9a-f]{3,8})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3) {
      return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: 1 };
    }
    if (h.length === 4) {
      return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: parseInt(h[3] + h[3], 16) / 255 };
    }
    if (h.length === 6) {
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
    }
    if (h.length === 8) {
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: parseInt(h.slice(6, 8), 16) / 255 };
    }
    return null; // 5/7-length hex is invalid
  }

  // rgb()/rgba() — comma syntax
  const rgbMatch = v.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+%?)\s*)?\)$/);
  if (rgbMatch) {
    return { r: parseFloat(rgbMatch[1]), g: parseFloat(rgbMatch[2]), b: parseFloat(rgbMatch[3]), a: parseAlpha(rgbMatch[4]) };
  }

  // hsl()/hsla() — comma syntax
  const hslMatch = v.match(/^hsla?\(\s*([\d.]+)(?:deg)?\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+%?)\s*)?\)$/);
  if (hslMatch) {
    const { r, g, b } = hslToRgb(parseFloat(hslMatch[1]), parseFloat(hslMatch[2]) / 100, parseFloat(hslMatch[3]) / 100);
    return { r, g, b, a: parseAlpha(hslMatch[4]) };
  }

  return null;
}

/** Format alpha to a stable, minimal decimal string (no trailing zeros). */
function formatAlpha(a: number): string {
  return parseFloat(a.toFixed(4)).toString();
}

/**
 * Canonicalize a found value so semantically-identical CSS values share one key.
 * Non-color values fall through to generic normalization (whitespace, case, zero-units).
 */
export function normalizeFoundValue(raw: string | null | undefined): string {
  if (raw == null) return "";
  let v = String(raw).trim().toLowerCase();
  if (v === "") return "";

  const color = parseColor(v);
  if (color) {
    // Lossless boundary: opaque → hex; translucent → canonical rgba.
    if (color.a >= 1) return toHex(color.r, color.g, color.b);
    return `rgba(${clampByte(color.r)}, ${clampByte(color.g)}, ${clampByte(color.b)}, ${formatAlpha(color.a)})`;
  }

  // Generic normalization for non-colors.
  v = v.replace(/\s+/g, " ");                       // collapse internal whitespace
  // zero-units → 0. Lookahead (not \b) so the `%` unit also matches: \b after a
  // non-word char like % never fires.
  v = v.replace(/\b0(?:px|rem|em|%|vh|vw|pt|ex|ch)(?![\w%])/g, "0");
  return v;
}

/**
 * Surface = the scanned thing. URL scans use the UrlTarget id (stable); ad-hoc
 * code/file scans hash their target identifier (best-effort, non-repeatable).
 */
export function surfaceId(urlId: string | undefined | null, targetIdentifier: string): string {
  if (urlId) return urlId;
  return createHash("sha256").update(`code:${targetIdentifier}`).digest("hex");
}

/**
 * Stable cross-scan identity for the found_value strategy.
 * Formula is exactly `sha256(projectId:surfaceId:rule:normalize(foundValue))`
 * — matches the documented contract in models/Violation.ts.
 */
export function violationKey(
  projectId: string,
  surface: string,
  rule: string,
  foundValue: string | null | undefined
): string {
  const normalized = normalizeFoundValue(foundValue);
  return createHash("sha256")
    .update(`${projectId}:${surface}:${rule}:${normalized}`)
    .digest("hex");
}

function normalizeText(raw: string | null | undefined): string {
  if (raw == null) return "";
  return String(raw).trim().replace(/\s+/g, " ").toLowerCase();
}

export interface ViolationIdentity {
  violationKey: string;
  keyStrategy: KeyStrategy;
}

/**
 * Resolve a violation's identity, choosing the strongest available strategy.
 *   1. found_value — preferred; canonicalized CSS value (collision-collapse).
 *   2. snippet     — when there is no found value but a code snippet anchors it.
 *   3. message     — last resort, so keyStrategy is always satisfiable.
 * The strategy is folded into the hash for non-found_value cases so two
 * different strategies can never collide on the same surface+rule.
 */
export function computeViolationIdentity(input: {
  projectId: string;
  surfaceId: string;
  rule: string;
  foundValue?: string | null;
  snippet?: string | null;
  message?: string | null;
}): ViolationIdentity {
  const { projectId, surfaceId, rule } = input;

  if (normalizeFoundValue(input.foundValue) !== "") {
    return {
      violationKey: violationKey(projectId, surfaceId, rule, input.foundValue),
      keyStrategy: "found_value",
    };
  }

  const snippet = normalizeText(input.snippet);
  if (snippet !== "") {
    return {
      violationKey: createHash("sha256")
        .update(`${projectId}:${surfaceId}:${rule}:snippet:${snippet}`)
        .digest("hex"),
      keyStrategy: "snippet",
    };
  }

  return {
    violationKey: createHash("sha256")
      .update(`${projectId}:${surfaceId}:${rule}:message:${normalizeText(input.message)}`)
      .digest("hex"),
    keyStrategy: "message",
  };
}
