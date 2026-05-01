import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";
import Rule from "@/models/Rule";
import { decrypt } from "@/lib/crypto";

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
      if (value?.r !== undefined) return rgbaToHex(value.r, value.g, value.b, value.a ?? 1);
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
  if (type === "COLOR" || n.includes("color") || n.includes("colour") || n.includes("bg") || n.includes("background") || n.includes("brand") || n.includes("primary") || n.includes("secondary") || n.includes("neutral") || n.includes("danger") || n.includes("success") || n.includes("warning") || n.includes("fill") || n.includes("text")) return "Colors";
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

    await connectToDB();
    console.log("[sync] DB connected");

    const connection = await FigmaConnection.findOne({ userId });
    if (!connection) {
      return NextResponse.json({ error: "Figma not connected" }, { status: 404 });
    }
    console.log("[sync] connection.figmaPat exists:", !!connection.figmaPat);
    console.log("[sync] connection.figmaPat preview:", connection.figmaPat?.slice(0, 10));

    const oauthHeaders = { Authorization: `Bearer ${decrypt(connection.accessToken)}` };
    const patHeaders = connection.figmaPat
      ? { "X-Figma-Token": decrypt(connection.figmaPat) }
      : null;

    let tokens: { name: string; value: string; category: string; description: string }[] = [];
    let fileName = fileKey;

    // Step 1 — Variables API (requires PAT)
    if (patHeaders) {
      console.log("[sync] PAT found, trying Variables API...");
      const variablesRes = await fetch(
        `https://api.figma.com/v1/files/${fileKey}/variables/local`,
        { headers: patHeaders }
      );
      console.log("[sync] variables status:", variablesRes.status);

      if (!variablesRes.ok) {
        const errBody = await variablesRes.text();
        console.log("[sync] variables 403 body:", errBody);
      }

      if (variablesRes.ok) {
        const variablesData = await variablesRes.json();
        const variables = Object.values(variablesData.meta?.variables || {}) as any[];
        console.log("[sync] variables found:", variables.length);

        for (const variable of variables) {
          const value = extractVariableValue(variable);
          if (!value) continue;
          tokens.push({
            name: variable.name,
            value,
            category: inferCategory(variable.name, variable.resolvedType),
            description: "Synced from Figma",
          });
        }
        console.log("[sync] tokens from variables:", tokens.length);
      }
    } else {
      console.log("[sync] no PAT, skipping Variables API");
    }

    // Step 2 — Styles API fallback (uses OAuth token)
    if (tokens.length === 0) {
      console.log("[sync] falling back to Styles API...");

      const fileRes = await fetch(
        `https://api.figma.com/v1/files/${fileKey}?depth=1`,
        { headers: oauthHeaders }
      );

      if (!fileRes.ok) {
        const err = await fileRes.text();
        console.log("[sync] file fetch failed:", fileRes.status, err);
        return NextResponse.json(
          { error: `Failed to fetch Figma file (${fileRes.status})` },
          { status: 502 }
        );
      }

      const fileData = await fileRes.json();
      fileName = fileData.name;
      const allStyles = Object.entries(fileData.styles || {}) as [string, any][];
      const fillStyles = allStyles.filter(([, s]) => s.styleType === "FILL");
      console.log(`[sync] file="${fileName}" fill styles=${fillStyles.length}`);

      if (fillStyles.length > 0) {
        const encodedIds = fillStyles.map(([id]) => encodeURIComponent(id)).join(",");
        const nodesRes = await fetch(
          `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodedIds}`,
          { headers: oauthHeaders }
        );

        if (nodesRes.ok) {
          const nodesData = await nodesRes.json();

          for (const [styleId, style] of fillStyles) {
            const node = nodesData.nodes?.[styleId];
            const doc = node?.document;
            if (!doc) continue;
            const fills: any[] = doc.fills || [];
            const solidFill = fills.find((f: any) => f.type === "SOLID" && f.visible !== false)
              ?? fills.find((f: any) => f.type === "SOLID");
            if (!solidFill?.color) continue;
            const { r, g, b } = solidFill.color;
            const a = solidFill.opacity ?? solidFill.color.a ?? 1;
            tokens.push({
              name: style.name,
              value: rgbaToHex(r, g, b, a),
              category: "Colors",
              description: `Synced from Figma: ${fileName}`,
            });
          }
          console.log("[sync] tokens from styles:", tokens.length);
        }
      }
    } else {
      // Fetch file name to include in descriptions
      const fileRes = await fetch(
        `https://api.figma.com/v1/files/${fileKey}?depth=1`,
        { headers: oauthHeaders }
      );
      if (fileRes.ok) {
        const fileData = await fileRes.json();
        fileName = fileData.name;
        tokens = tokens.map((t) => ({ ...t, description: `Synced from Figma: ${fileName}` }));
      }
    }

    if (tokens.length === 0) {
      return NextResponse.json({
        error: "No design tokens found. Make sure your file has Figma Variables or Colour Styles defined.",
      }, { status: 404 });
    }

    // Step 3 — bulk upsert into MongoDB
    const bulkOps = tokens.map((t) => ({
      updateOne: {
        filter: { userId, projectId, name: t.name },
        update: { $set: { value: t.value, category: t.category, description: t.description } },
        upsert: true,
      },
    }));

    console.log(`[sync] bulkWrite ${bulkOps.length} ops...`);
    const bulkResult = await Rule.bulkWrite(bulkOps, { ordered: false });
    console.log(`[sync] done — upserted: ${bulkResult.upsertedCount} modified: ${bulkResult.modifiedCount}`);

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
    console.error("[sync] caught error:", error.code, error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}