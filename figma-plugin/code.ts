// Figma plugin — main thread
// Compiled to code.js; this file is the TypeScript source for reference.

function rgbaToHex(r: number, g: number, b: number, a?: number): string {
  const toHex = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
  const hex = "#" + toHex(r) + toHex(g) + toHex(b);
  if (a !== undefined && Math.round(a * 255) < 255) return hex + toHex(a);
  return hex;
}

// Source of truth: lib/inferCategory.ts — keep in sync with that file.
// The plugin runs in Figma's sandbox and cannot import from lib/.
type TokenCategory = "Colors" | "Typography" | "Size" | "Spacing" | "Radius" | "Motion" | "Other";
function inferCategory(name: string, resolvedType?: string): TokenCategory {
  const n = name.toLowerCase();
  if (resolvedType === "COLOR") return "Colors";
  if (/color|colour|bg|background|fill|brand|primary|secondary|neutral|danger|success|warning|palette|hue|tint|shade|stroke|surface|foreground|on-/.test(n)) return "Colors";
  if (/font-family|font-weight|font-style|-family|-weight|typeface|letterform/.test(n)) return "Typography";
  if (/font-size|line-height|letter-spacing|text-size|-size|-scale|-leading|-tracking/.test(n)) return "Size";
  if (/spacing|space|gap|padding|margin|indent|inset|offset/.test(n)) return "Spacing";
  if (/radius|rounded|corner/.test(n)) return "Radius";
  if (/duration|easing|transition|animation|motion|delay|timing/.test(n)) return "Motion";
  return "Other";
}

type Property = { key: string; value: string };
type Token = { name: string; value: string; category: string; type: string; properties?: Property[] };
interface FigmaFontName { family: string; style: string; }

function resolveValue(raw: unknown, resolvedType: string): string {
  if (raw && typeof raw === "object" && "type" in raw && (raw as any).type === "VARIABLE_ALIAS") return "";
  if (resolvedType === "COLOR") {
    const c = raw as RGBA;
    return rgbaToHex(c.r, c.g, c.b, c.a);
  }
  if (resolvedType === "FLOAT") return `${raw}px`;
  if (resolvedType === "STRING" || resolvedType === "BOOLEAN") return String(raw);
  return "";
}

function inferPropertyKey(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("font-family") || n.includes("-family")) return "font-family";
  if (n.includes("font-weight") || n.includes("-weight")) return "font-weight";
  if (n.includes("font-size")   || n.includes("-size"))   return "font-size";
  if (n.includes("line-height") || n.includes("-leading")) return "line-height";
  if (n.includes("letter-spacing") || n.includes("-tracking")) return "letter-spacing";
  if (n.includes("border-radius") || n.includes("radius")) return "border-radius";
  if (n.includes("gap") || n.includes("spacing") || n.includes("space")) return "gap";
  if (n.includes("padding")) return "padding";
  if (n.includes("margin"))  return "margin";
  if (n.includes("duration")) return "animation-duration";
  if (n.includes("easing"))   return "animation-timing-function";
  return "value";
}

async function collectTokens(): Promise<Token[]> {
  const tokens: Token[] = [];

  // ── Local Variables (Design Token API) ─────────────────────────────────
  try {
    const variables = await figma.variables.getLocalVariablesAsync();
    for (const variable of variables) {
      const modeIds = Object.keys(variable.valuesByMode);
      if (modeIds.length === 0) continue;

      const firstRaw = variable.valuesByMode[modeIds[0]];
      // Skip if primary mode is an alias
      if (firstRaw && typeof firstRaw === "object" && "type" in firstRaw && (firstRaw as any).type === "VARIABLE_ALIAS") continue;

      const { resolvedType } = variable;
      const firstValue = resolveValue(firstRaw, resolvedType);
      if (!firstValue) continue; // unsupported resolvedType

      const name = variable.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
      const category = inferCategory(name, resolvedType);

      const collection = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
      const collectionModes = collection?.modes ?? [];

      let properties: Property[];

      if (collectionModes.length <= 1) {
        // Single mode — keep existing behaviour
        properties = resolvedType !== "COLOR"
          ? [{ key: inferPropertyKey(name), value: firstValue }]
          : [];
      } else {
        // Multiple modes — one property per mode
        properties = collectionModes
          .map((mode: { modeId: string; name: string }): Property | null => {
            const raw = variable.valuesByMode[mode.modeId];
            const v = resolveValue(raw, resolvedType);
            return v ? { key: mode.name.toLowerCase().replace(/\s+/g, "-"), value: v } : null;
          })
          .filter((p: Property | null): p is Property => p !== null);
      }

      tokens.push({ name, value: firstValue, category, type: resolvedType, ...(properties.length ? { properties } : {}) });
    }
  } catch {
    // Variables API may not be available on all Figma plans — continue gracefully
  }

  // ── Local Paint Styles (Colour Styles) ──────────────────────────────────
  for (const style of await figma.getLocalPaintStylesAsync()) {
    const solid = style.paints.find((p) => p.type === "SOLID") as SolidPaint | undefined;
    if (!solid) continue;
    const { r, g, b } = solid.color;
    const a = solid.opacity ?? 1;
    const name = style.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
    tokens.push({ name, value: rgbaToHex(r, g, b, a), category: "Colors", type: "PAINT_STYLE" });
  }

  // ── Local Text Styles (Typography) ──────────────────────────────────────
  for (const style of await figma.getLocalTextStylesAsync()) {
    const name = style.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
    const family = style.fontName ? (style.fontName as FigmaFontName).family : "";
    if (!family && !style.fontSize) continue;

    const lh = style.lineHeight as any;
    const lineHeightValue: string =
      lh?.unit === "PERCENT" ? `${lh.value}%` :
      lh?.unit === "PIXELS"  ? `${lh.value}px` :
      "normal";

    const ls = style.letterSpacing as any;
    const letterSpacingValue: string = ls
      ? ls.unit === "PERCENT" ? `${ls.value}%` : `${ls.value}px`
      : "0px";

    const properties: Property[] = [
      { key: "font-family",    value: family },
      { key: "font-size",      value: style.fontSize ? `${style.fontSize}px` : "" },
      { key: "font-weight",    value: style.fontName ? (style.fontName as FigmaFontName).style : "" },
      { key: "line-height",    value: lineHeightValue },
      { key: "letter-spacing", value: letterSpacingValue },
    ].filter((p) => p.value !== "");

    tokens.push({
      name,
      value: family,
      category: inferCategory(name, "TEXT_STYLE"),
      type: "TEXT_STYLE",
      properties,
    });
  }

  return tokens;
}

figma.showUI(__html__, { width: 340, height: 480 });

collectTokens().then((tokens) => {
  figma.ui.postMessage({ type: "tokens", tokens, fileName: figma.root.name });
});

figma.ui.onmessage = (msg) => {
  if (msg.type === "close") figma.closePlugin();
};
