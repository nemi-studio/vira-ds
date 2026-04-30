import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";
import Rule from "@/models/Rule";

const NODES_BATCH_SIZE = 100;

async function figmaFetch(url: string, accessToken: string, retries = 3): Promise<Response> {
  for (let attempt = 0; attempt < retries; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (res.status !== 429) return res;
    const retryAfter = Number(res.headers.get("Retry-After") ?? 2 ** attempt);
    await new Promise((r) => setTimeout(r, retryAfter * 1000));
  }
  return fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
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
      if (fill.type === "SOLID" && fill.color) {
        return rgbaToHex(fill.color.r, fill.color.g, fill.color.b, fill.opacity ?? fill.color.a ?? 1);
      }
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
        const prefix = effect.type === "INNER_SHADOW" ? "inset " : "";
        return `${prefix}${offset.x}px ${offset.y}px ${radius ?? 0}px ${hex}`;
      }
      if (effect.type === "LAYER_BLUR" || effect.type === "BACKGROUND_BLUR") {
        return `blur(${effect.radius ?? 0}px)`;
      }
      return null;
    }

    default:
      return null;
  }
}

async function extractTokensFromFile(fileKey: string, accessToken: string) {
  const fileResponse = await figmaFetch(
    `https://api.figma.com/v1/files/${fileKey}?depth=1`,
    accessToken
  );

  if (!fileResponse.ok) {
    const body = await fileResponse.text();
    throw new Error(`Figma file fetch failed (${fileResponse.status}): ${body}`);
  }

  const fileData = await fileResponse.json();

  const variablesResponse = await figmaFetch(
    `https://api.figma.com/v1/files/${fileKey}/variables/local`,
    accessToken
  );

  const tokens: any[] = [];

  if (variablesResponse.ok) {
    const variablesData = await variablesResponse.json();

    Object.values(variablesData.meta?.variables || {}).forEach((variable: any) => {
      const category = inferCategory(variable.name, variable.resolvedType);
      const value = extractVariableValue(variable, variablesData.meta?.variableCollections);

      if (value) {
        tokens.push({
          name: variable.name,
          value,
          category,
          description: `Synced from Figma: ${fileData.name}`,
        });
      }
    });
  }

  if (fileData.styles && Object.keys(fileData.styles).length > 0) {
    const styleEntries = Object.entries(fileData.styles) as [string, any][];
    const styleIds = styleEntries.map(([id]) => id);

    const nodes = await fetchStyleNodes(fileKey, styleIds, accessToken);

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
  }

  return { tokens, fileName: fileData.name, fileKey };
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

function extractVariableValue(variable: any, collections: any): string | null {
  const modeValues = variable.valuesByMode;
  if (!modeValues) return null;

  const firstModeId = Object.keys(modeValues)[0];
  const value = modeValues[firstModeId];

  switch (variable.resolvedType) {
    case "COLOR":
      if (value.r !== undefined) return rgbaToHex(value.r, value.g, value.b, value.a);
      break;
    case "FLOAT":
      return `${value}px`;
    case "STRING":
      return value;
    default:
      return String(value);
  }

  return null;
}

function rgbaToHex(r: number, g: number, b: number, a: number = 1): string {
  const toHex = (n: number) => {
    const hex = Math.round(n * 255).toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  };
  const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  return a < 1 ? `${hex}${toHex(a)}` : hex;
}

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { fileKey, projectId } = await req.json();

    if (!fileKey) {
      return NextResponse.json({ error: "File key required" }, { status: 400 });
    }

    if (!projectId) {
      return NextResponse.json({ error: "Project ID required" }, { status: 400 });
    }

    await connectToDB();

    const connection = await FigmaConnection.findOne({ userId });
    if (!connection) {
      return NextResponse.json({ error: "Figma not connected" }, { status: 404 });
    }

    const { tokens, fileName } = await extractTokensFromFile(fileKey, connection.accessToken);

    const bulkOps = tokens.map((token) => ({
      updateOne: {
        filter: { userId, projectId, name: token.name },
        update: {
          $set: {
            value: token.value,
            category: token.category,
            description: token.description,
          },
        },
        upsert: true,
      },
    }));

    const bulkResult = tokens.length > 0
      ? await Rule.bulkWrite(bulkOps, { ordered: false })
      : { upsertedCount: 0, modifiedCount: 0 };

    const imported = bulkResult.upsertedCount ?? 0;
    const updated = bulkResult.modifiedCount ?? 0;

    await FigmaConnection.updateOne(
      { userId },
      {
        lastSyncedAt: new Date(),
        selectedFileKeys: [fileKey],
      }
    );

    return NextResponse.json({
      success: true,
      fileName,
      imported,
      updated,
      total: tokens.length,
    });

  } catch (error: any) {
    console.error("Sync error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
