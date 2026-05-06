// Figma plugin — main thread
// Compiled to code.js; this file is the TypeScript source for reference.

function rgbaToHex(r: number, g: number, b: number, a?: number): string {
  const toHex = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
  const hex = "#" + toHex(r) + toHex(g) + toHex(b);
  if (a !== undefined && Math.round(a * 255) < 255) return hex + toHex(a);
  return hex;
}

function inferCategory(name: string, resolvedType: string): string {
  if (resolvedType === "COLOR") return "Colors";
  const n = name.toLowerCase();
  if (n.includes("font") || n.includes("text") || n.includes("type") || n.includes("heading") || n.includes("size")) return "Typography";
  if (n.includes("space") || n.includes("gap") || n.includes("padding") || n.includes("margin")) return "Spacing";
  if (n.includes("radius") || n.includes("border") || n.includes("shadow") || n.includes("breakpoint") || n.includes("grid")) return "Layout";
  return "Other";
}

type Token = { name: string; value: string; category: string; type: string };

async function collectTokens(): Promise<Token[]> {
  const tokens: Token[] = [];

  // ── Local Variables (Design Token API) ─────────────────────────────────
  try {
    const variables = figma.variables.getLocalVariables();
    for (const variable of variables) {
      const modes = Object.keys(variable.valuesByMode);
      if (modes.length === 0) continue;
      const raw = variable.valuesByMode[modes[0]];

      // Skip variable aliases
      if (raw && typeof raw === "object" && "type" in raw && (raw as any).type === "VARIABLE_ALIAS") continue;

      let value = "";
      const { resolvedType } = variable;

      if (resolvedType === "COLOR") {
        const c = raw as RGBA;
        value = rgbaToHex(c.r, c.g, c.b, c.a);
      } else if (resolvedType === "FLOAT") {
        value = `${raw}px`;
      } else if (resolvedType === "STRING" || resolvedType === "BOOLEAN") {
        value = String(raw);
      } else {
        continue;
      }

      const name = variable.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
      tokens.push({ name, value, category: inferCategory(name, resolvedType), type: resolvedType });
    }
  } catch {
    // Variables API may not be available on all Figma plans — continue gracefully
  }

  // ── Local Paint Styles (Colour Styles) ──────────────────────────────────
  for (const style of figma.getLocalPaintStyles()) {
    const solid = style.paints.find((p) => p.type === "SOLID") as SolidPaint | undefined;
    if (!solid) continue;
    const { r, g, b } = solid.color;
    const a = solid.opacity ?? 1;
    const name = style.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
    tokens.push({ name, value: rgbaToHex(r, g, b, a), category: "Colors", type: "PAINT_STYLE" });
  }

  // ── Local Text Styles (Typography) ──────────────────────────────────────
  for (const style of figma.getLocalTextStyles()) {
    const name = style.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
    if (style.fontSize) {
      tokens.push({ name: `${name}-size`, value: `${style.fontSize}px`, category: "Typography", type: "TEXT_STYLE" });
    }
    if (style.fontName) {
      tokens.push({ name: `${name}-family`, value: (style.fontName as FontName).family, category: "Typography", type: "TEXT_STYLE" });
    }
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
