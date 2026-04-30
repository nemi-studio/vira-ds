import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";
import Rule from "@/models/Rule";

export const maxDuration = 300;

function rgbaToHex(r: number, g: number, b: number, a = 1): string {
  const h = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return a < 1 ? `#${h(r)}${h(g)}${h(b)}${h(a)}` : `#${h(r)}${h(g)}${h(b)}`;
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
      return typeof value === "string" ? value : null;
    default:
      return null;
  }
}

function inferCategory(name: string, type: string): string {
  const n = name.toLowerCase();
  if (type === "COLOR" || n.includes("color") || n.includes("bg") || n.includes("text")) return "Colors";
  if (n.includes("font") || n.includes("type") || n.includes("size")) return "Typography";
  if (n.includes("space") || n.includes("gap") || n.includes("padding") || n.includes("margin")) return "Spacing";
  if (n.includes("radius") || n.includes("border") || n.includes("shadow")) return "Layout";
  return "Other";
}

export async function POST(req: NextRequest) {
  console.log("[sync] POST received");

  try {
    const { userId } = await auth();
    console.log("[sync] userId:", userId);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { fileKey, projectId } = body;
    console.log("[sync] fileKey:", fileKey, "projectId:", projectId);

    if (!fileKey) return NextResponse.json({ error: "File key required" }, { status: 400 });
    if (!projectId) return NextResponse.json({ error: "Project ID required" }, { status: 400 });

    console.log("[sync] connecting to DB...");
    await connectToDB();
    console.log("[sync] DB connected");

    const connection = await FigmaConnection.findOne({ userId });
    console.log("[sync] figma connection found:", !!connection);
    if (!connection) {
      return NextResponse.json({ error: "Figma not connected" }, { status: 404 });
    }

    const url = `https://api.figma.com/v1/files/${fileKey}/variables/local`;
    console.log("[sync] fetching variables from:", url);

    const variablesRes = await fetch(url, {
      headers: { Authorization: `Bearer ${connection.accessToken}` },
    });

    console.log("[sync] variables response status:", variablesRes.status);

    if (!variablesRes.ok) {
      const body = await variablesRes.text();
      console.log("[sync] variables error body:", body);
      return NextResponse.json({ error: `Figma variables fetch failed (${variablesRes.status}): ${body}` }, { status: 502 });
    }

    const variablesData = await variablesRes.json();
    const variables = Object.values(variablesData.meta?.variables || {}) as any[];
    console.log("[sync] total variables found:", variables.length);

    const tokens: any[] = [];
    for (const variable of variables) {
      const value = extractVariableValue(variable);
      if (!value) continue;
      tokens.push({
        name: variable.name,
        value,
        category: inferCategory(variable.name, variable.resolvedType),
        description: `Synced from Figma`,
      });
    }
    console.log("[sync] tokens extracted:", tokens.length);

    if (tokens.length === 0) {
      return NextResponse.json({ success: true, fileName: fileKey, imported: 0, updated: 0, total: 0 });
    }

    const bulkOps = tokens.map((token) => ({
      updateOne: {
        filter: { userId, projectId, name: token.name },
        update: { $set: { value: token.value, category: token.category, description: token.description } },
        upsert: true,
      },
    }));

    console.log("[sync] running bulkWrite for", bulkOps.length, "ops...");
    const bulkResult = await Rule.bulkWrite(bulkOps, { ordered: false });
    console.log("[sync] bulkWrite done — upserted:", bulkResult.upsertedCount, "modified:", bulkResult.modifiedCount);

    await FigmaConnection.updateOne({ userId }, { lastSyncedAt: new Date(), selectedFileKeys: [fileKey] });

    console.log("[sync] done ✓");
    return NextResponse.json({
      success: true,
      fileName: fileKey,
      imported: bulkResult.upsertedCount ?? 0,
      updated: bulkResult.modifiedCount ?? 0,
      total: tokens.length,
    });

  } catch (error: any) {
    console.error("[sync] caught error:", error.code, error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
