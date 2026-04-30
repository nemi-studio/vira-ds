import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";
import Rule from "@/models/Rule";

export const maxDuration = 120;

const NODES_BATCH_SIZE = 100;
const FIGMA_TIMEOUT_MS = 120_000;

async function figmaFetch(url: string, accessToken: string, retries = 3): Promise<Response> {
  for (let attempt = 0; attempt < retries; attempt++) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(FIGMA_TIMEOUT_MS),
    });
    if (res.status !== 429) return res;
    const retryAfter = Number(res.headers.get("Retry-After") ?? 2 ** attempt);
    await new Promise((r) => setTimeout(r, retryAfter * 1000));
  }
  return fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(FIGMA_TIMEOUT_MS),
  });
}

async function fetchStyleNodes(
  fileKey: string,
  styleIds: string[],
  accessToken: string
): Promise<Record<string, any>> {
  const batches: string[][] = [];
  for (let i = 0; i < styleIds.length; i += NODES_BATCH_SIZE) {
    batches.push(styleIds.slice(i, i + NODES_BATCH_SIZE));
  }

  const settled = await Promise.all(
    batches.map(async (batch) => {
      const ids = batch.map(encodeURIComponent).join(",");
      const res = await figmaFetch(
        `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${ids}`,
        accessToken
      );
      if (!res.ok) return {};
      const data = await res.json();
      return data.nodes ?? {};
    })
  );

  return Object.assign({}, ...settled);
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

function inferCategory(name: string, type: string): string {
  const n = name.toLowerCase();
  if (n.includes("color") || n.includes("bg") || n.includes("text") || type === "COLOR") return "Colors";
  if (n.includes("font") || n.includes("type") || type === "FLOAT") return "Typography";
  if (n.includes("space") || n.includes("gap") || n.includes("padding") || n.includes("margin")) return "Spacing";
  if (n.includes("radius") || n.includes("border") || n.includes("shadow")) return "Layout";
  return "Other";
}

function inferStyleCategory(styleType: string): string {
  switch (styleType) {
    case "FILL": return "Colors";
    case "TEXT": return "Typography";
    case "EFFECT": return "Layout";
    default: return "Other";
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

function rgbaToHex(r: number, g: number, b: number, a = 1): string {
  const h = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return a < 1 ? `#${h(r)}${h(g)}${h(b)}${h(a)}` : `#${h(r)}${h(g)}${h(b)}`;
}

async function extractTokensFromFile(fileKey: string, accessToken: string) {
  const [fileResponse, variablesResponse] = await Promise.all([
    figmaFetch(`https://api.figma.com/v1/files/${fileKey}?depth=1`, accessToken),
    figmaFetch(`https://api.figma.com/v1/files/${fileKey}/variables/local`, accessToken),
  ]);

  if (!fileResponse.ok) {
    const body = await fileResponse.text();
    throw new Error(`Figma file fetch failed (${fileResponse.status}): ${body}`);
  }
  const fileData = await fileResponse.json();
  console.log(`[figma-sync] file="${fileData.name}" styles=${Object.keys(fileData.styles ?? {}).length}`);

  const tokens: any[] = [];

  if (variablesResponse.ok) {
    const variablesData = await variablesResponse.json();
    Object.values(variablesData.meta?.variables || {}).forEach((variable: any) => {
      const value = extractVariableValue(variable);
      if (value) tokens.push({
        name: variable.name,
        value,
        category: inferCategory(variable.name, variable.resolvedType),
        description: `Synced from Figma: ${fileData.name}`,
      });
    });
  }

  console.log(`[figma-sync] variable tokens: ${tokens.length}`);

  if (tokens.length === 0 && fileData.styles && Object.keys(fileData.styles).length > 0) {
    const styleEntries = Object.entries(fileData.styles) as [string, any][];
    const nodes = await fetchStyleNodes(
      fileKey,
      styleEntries.map(([id]) => id),
      accessToken
    );
    for (const [styleId, style] of styleEntries) {
      const value = extractValueFromNode(nodes[styleId], style.styleType);
      if (!value) continue;
      tokens.push({
        name: style.name,
        value,
        category: inferStyleCategory(style.styleType),
        description: `Synced from Figma: ${fileData.name}`,
      });
    }
    console.log(`[figma-sync] style tokens: ${tokens.length}`);
  }

  return { tokens, fileName: fileData.name };
}

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { fileKey, projectId } = await req.json();
    if (!fileKey) return NextResponse.json({ error: "File key required" }, { status: 400 });
    if (!projectId) return NextResponse.json({ error: "Project ID required" }, { status: 400 });

    await connectToDB();

    const connection = await FigmaConnection.findOne({ userId });
    if (!connection) {
      return NextResponse.json({ error: "Figma not connected" }, { status: 404 });
    }

    const { tokens, fileName } = await extractTokensFromFile(fileKey, connection.accessToken);

    const bulkOps = tokens.map((token) => ({
      updateOne: {
        filter: { userId, projectId, name: token.name },
        update: { $set: { value: token.value, category: token.category, description: token.description } },
        upsert: true,
      },
    }));

    const bulkResult = tokens.length > 0
      ? await Rule.bulkWrite(bulkOps, { ordered: false })
      : { upsertedCount: 0, modifiedCount: 0 };

    console.log(`[figma-sync] bulkWrite done — upserted: ${bulkResult.upsertedCount ?? 0}, updated: ${bulkResult.modifiedCount ?? 0}`);

    await FigmaConnection.updateOne(
      { userId },
      { lastSyncedAt: new Date(), selectedFileKeys: [fileKey] }
    );

    return NextResponse.json({
      success: true,
      fileName,
      imported: bulkResult.upsertedCount ?? 0,
      updated: bulkResult.modifiedCount ?? 0,
      total: tokens.length,
    });
  } catch (error: any) {
    console.error("Sync error:", error);
    console.error("Sync error detail:", error.code, error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
