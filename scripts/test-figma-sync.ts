import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env.local") });

import mongoose from "mongoose";

const FIGMA_FILE_URL = process.argv[2];
if (!FIGMA_FILE_URL) {
  console.error("Usage: npx tsx scripts/test-figma-sync.ts <figma-file-url>");
  process.exit(1);
}

function extractFileKey(input: string): string {
  if (!input.includes("/")) return input.trim();
  const match = input.match(/figma\.com\/(?:design|file)\/([a-zA-Z0-9]+)/);
  return match ? match[1] : input.trim();
}

const fileKey = extractFileKey(FIGMA_FILE_URL);

const FigmaConnectionSchema = new mongoose.Schema({
  userId: String,
  accessToken: String,
  figmaEmail: String,
  expiresAt: Date,
});
const FigmaConnection =
  mongoose.models.FigmaConnection ||
  mongoose.model("FigmaConnection", FigmaConnectionSchema);

const NODES_BATCH_SIZE = 100;

async function fetchStyleNodes(
  key: string,
  styleIds: string[],
  token: string
): Promise<Record<string, any>> {
  const results: Record<string, any> = {};
  for (let i = 0; i < styleIds.length; i += NODES_BATCH_SIZE) {
    const batch = styleIds.slice(i, i + NODES_BATCH_SIZE);
    const ids = batch.map(encodeURIComponent).join(",");
    const res = await fetch(`https://api.figma.com/v1/files/${key}/nodes?ids=${ids}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      console.warn(`  nodes batch failed: ${res.status} ${await res.text()}`);
      continue;
    }
    const data = await res.json();
    Object.assign(results, data.nodes || {});
  }
  return results;
}

function rgbaToHex(r: number, g: number, b: number, a = 1): string {
  const h = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return a < 1 ? `#${h(r)}${h(g)}${h(b)}${h(a)}` : `#${h(r)}${h(g)}${h(b)}`;
}

function extractValueFromNode(node: any, styleType: string): string | null {
  const doc = node?.document;
  if (!doc) return null;
  switch (styleType) {
    case "FILL": {
      const fills: any[] = doc.fills || [];
      const fill = fills.find((f: any) => f.visible !== false) ?? fills[0];
      if (!fill) return null;
      if (fill.type === "SOLID" && fill.color)
        return rgbaToHex(fill.color.r, fill.color.g, fill.color.b, fill.opacity ?? fill.color.a ?? 1);
      if (fill.type?.startsWith("GRADIENT") && fill.gradientStops?.length) {
        const stop = fill.gradientStops[0].color;
        return `gradient(${rgbaToHex(stop.r, stop.g, stop.b, stop.a ?? 1)}, …)`;
      }
      return null;
    }
    case "TEXT": {
      const style = doc.style;
      if (!style) return null;
      const size = style.fontSize != null ? `${style.fontSize}px` : null;
      const family: string | null = style.fontFamily ?? null;
      const weight: number | null = style.fontWeight ?? null;
      if (family && size) return `${family}${weight ? ` ${weight}` : ""} ${size}`;
      return size ?? null;
    }
    case "EFFECT": {
      const effects: any[] = doc.effects || [];
      const effect = effects.find((e: any) => e.visible !== false) ?? effects[0];
      if (!effect) return null;
      const { color, offset, radius } = effect;
      if ((effect.type === "DROP_SHADOW" || effect.type === "INNER_SHADOW") && color && offset) {
        const hex = rgbaToHex(color.r, color.g, color.b, color.a ?? 1);
        return `${effect.type === "INNER_SHADOW" ? "inset " : ""}${offset.x}px ${offset.y}px ${radius ?? 0}px ${hex}`;
      }
      if (effect.type === "LAYER_BLUR" || effect.type === "BACKGROUND_BLUR")
        return `blur(${effect.radius ?? 0}px)`;
      return null;
    }
    default:
      return null;
  }
}

function extractVariableValue(variable: any): string | null {
  const modeValues = variable.valuesByMode;
  if (!modeValues) return null;
  const value = modeValues[Object.keys(modeValues)[0]];
  switch (variable.resolvedType) {
    case "COLOR":
      if (value?.r !== undefined) return rgbaToHex(value.r, value.g, value.b, value.a);
      return null;
    case "FLOAT":
      return `${value}px`;
    case "STRING":
      return value;
    default:
      return String(value);
  }
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI!);
  console.log("Connected to MongoDB");

  const connections = await FigmaConnection.find({}).lean() as any[];
  if (!connections.length) {
    console.error("No Figma connections found in DB. Connect Figma via the UI first.");
    process.exit(1);
  }

  console.log(`Found ${connections.length} Figma connection(s)`);
  const conn = connections[0];
  console.log(`Using connection for: ${conn.figmaEmail ?? conn.userId}`);

  // Validate token
  const meRes = await fetch("https://api.figma.com/v1/me", {
    headers: { Authorization: `Bearer ${conn.accessToken}` },
  });
  if (!meRes.ok) {
    console.error(`Token invalid: ${meRes.status} — reconnect Figma in the UI`);
    process.exit(1);
  }
  const me = await meRes.json();
  console.log(`Token valid. Figma user: ${me.email}\n`);

  // Fetch file
  console.log(`Fetching file: ${fileKey}`);
  const fileRes = await fetch(`https://api.figma.com/v1/files/${fileKey}`, {
    headers: { Authorization: `Bearer ${conn.accessToken}` },
  });
  if (!fileRes.ok) {
    const body = await fileRes.text();
    console.error(`File fetch failed: ${fileRes.status} — ${body}`);
    process.exit(1);
  }
  const fileData = await fileRes.json();
  console.log(`File: "${fileData.name}"\n`);

  const tokens: { name: string; value: string; category: string }[] = [];

  // Variables
  const varRes = await fetch(`https://api.figma.com/v1/files/${fileKey}/variables/local`, {
    headers: { Authorization: `Bearer ${conn.accessToken}` },
  });
  if (varRes.ok) {
    const varData = await varRes.json();
    const variables = Object.values(varData.meta?.variables || {}) as any[];
    console.log(`Variables found: ${variables.length}`);
    for (const v of variables) {
      const value = extractVariableValue(v);
      if (value) tokens.push({ name: v.name, value, category: v.resolvedType });
    }
  } else {
    console.warn(`Variables endpoint: ${varRes.status} (may require higher plan)`);
  }

  // Styles
  const styleEntries = Object.entries(fileData.styles || {}) as [string, any][];
  console.log(`Styles found: ${styleEntries.length}`);
  if (styleEntries.length > 0) {
    const nodes = await fetchStyleNodes(fileKey, styleEntries.map(([id]) => id), conn.accessToken);
    for (const [styleId, style] of styleEntries) {
      const value = extractValueFromNode(nodes[styleId], style.styleType);
      if (value) tokens.push({ name: style.name, value, category: style.styleType });
    }
  }

  console.log(`\nTotal tokens with values: ${tokens.length}`);

  if (tokens.length === 0) {
    console.warn("No tokens extracted — file may have no published styles or variables.");
    process.exit(0);
  }

  // Group by category and show samples
  const byCategory: Record<string, typeof tokens> = {};
  for (const t of tokens) {
    (byCategory[t.category] ??= []).push(t);
  }

  for (const [cat, items] of Object.entries(byCategory)) {
    console.log(`\n--- ${cat} (${items.length}) ---`);
    for (const item of items.slice(0, 5)) {
      console.log(`  ${item.name.padEnd(40)} ${item.value}`);
    }
    if (items.length > 5) console.log(`  ... and ${items.length - 5} more`);
  }

  const hasRealValues = tokens.some(
    (t) => t.value.startsWith("#") || /^\d/.test(t.value) || t.value.includes("px")
  );
  console.log(`\nResult: ${hasRealValues ? "PASS — real values extracted" : "FAIL — no recognisable token values"}`);

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
