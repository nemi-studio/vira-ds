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

function inferCategory(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("color") || n.includes("colour") || n.includes("bg") || n.includes("background") || n.includes("fill") || n.includes("brand") || n.includes("primary") || n.includes("secondary") || n.includes("neutral") || n.includes("danger") || n.includes("success") || n.includes("warning")) return "Colors";
  if (n.includes("radius") || n.includes("border") || n.includes("shadow")) return "Layout";
  return "Colors"; // FILL styles are always colours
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

    const token = connection.accessToken;
    const headers = { Authorization: `Bearer ${token}` };

    // Step 1 — fetch file metadata to get style list
    console.log("[sync] fetching file metadata...");
    const fileRes = await fetch(
      `https://api.figma.com/v1/files/${fileKey}?depth=1`,
      { headers }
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
    const fileName = fileData.name;
    const allStyles = Object.entries(fileData.styles || {}) as [string, any][];

    // Step 2 — filter to FILL styles only (these are colour tokens)
    const fillStyles = allStyles.filter(([, s]) => s.styleType === "FILL");
    console.log(`[sync] file="${fileName}" total styles=${allStyles.length} fill styles=${fillStyles.length}`);

    if (fillStyles.length === 0) {
      return NextResponse.json({
        error: "No colour styles found in this Figma file. Make sure your file has Colour Styles defined.",
      }, { status: 404 });
    }

    // Step 3 — batch fetch node data for all fill style IDs
    // Figma node IDs use : which must be encoded as %3A in the query string
    const styleIds = fillStyles.map(([id]) => id);
    const encodedIds = styleIds.map(encodeURIComponent).join(",");

    console.log(`[sync] fetching nodes for ${styleIds.length} colour styles...`);
    const nodesRes = await fetch(
      `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodedIds}`,
      { headers }
    );

    if (!nodesRes.ok) {
      const err = await nodesRes.text();
      console.log("[sync] nodes fetch failed:", nodesRes.status, err);
      return NextResponse.json(
        { error: `Failed to fetch style nodes (${nodesRes.status})` },
        { status: 502 }
      );
    }

    const nodesData = await nodesRes.json();
    console.log("[sync] nodes fetched, extracting colour values...");

    // Step 4 — extract hex values from node documents
    const tokens: { name: string; value: string; category: string; description: string }[] = [];

    for (const [styleId, style] of fillStyles) {
      const node = nodesData.nodes?.[styleId];
      const doc = node?.document;
      if (!doc) continue;

      const fills: any[] = doc.fills || [];
      const solidFill = fills.find((f: any) => f.type === "SOLID" && f.visible !== false) ?? fills.find((f: any) => f.type === "SOLID");

      if (!solidFill?.color) continue;

      const { r, g, b } = solidFill.color;
      const a = solidFill.opacity ?? solidFill.color.a ?? 1;
      const hex = rgbaToHex(r, g, b, a);

      tokens.push({
        name: style.name,
        value: hex,
        category: inferCategory(style.name),
        description: `Synced from Figma: ${fileName}`,
      });
    }

    console.log(`[sync] extracted ${tokens.length} colour tokens`);

    if (tokens.length === 0) {
      return NextResponse.json({
        error: "Colour styles were found but none had solid colour fills. Gradients and images are not supported yet.",
      }, { status: 404 });
    }

    // Step 5 — bulk upsert into MongoDB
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