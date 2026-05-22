import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import ViraApiKey from "@/models/ViraApiKey";
import Rule from "@/models/Rule";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";

type IncomingToken = {
  name: string;
  value: string;
  category?: string;
  properties?: Array<{ key: string; value: string }>;
};

function withCORS(res: NextResponse): NextResponse {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return res;
}

export async function OPTIONS() {
  return new Response(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const { tokens, projectId, apiKey } = await req.json();

    if (!tokens || !projectId || !apiKey) {
      return withCORS(
        NextResponse.json(
          { error: "tokens, projectId, and apiKey are required" },
          { status: 400 }
        )
      );
    }

    if (!Array.isArray(tokens) || tokens.length === 0) {
      return withCORS(
        NextResponse.json({ error: "No tokens provided" }, { status: 400 })
      );
    }

    await connectToDB();

    const keyRecord = await ViraApiKey.findOne({ key: apiKey, projectId }).lean() as any;
    if (!keyRecord) {
      return withCORS(
        NextResponse.json({ error: "Invalid API key or project ID" }, { status: 401 })
      );
    }

    const { userId } = keyRecord;

    const ops = (tokens as IncomingToken[])
      .filter((t) => t.name && t.value !== undefined && t.value !== null && t.value !== "")
      .map((t) => ({
        updateOne: {
          filter: { userId, projectId, name: t.name },
          update: {
            $set: {
              value: String(t.value),
              category: t.category ?? "Other",
              properties: t.properties ?? [],
              userId: userId,
              projectId: new mongoose.Types.ObjectId(projectId),
            },
            $setOnInsert: { name: t.name },
          },
          upsert: true,
        },
      }));

    if (ops.length === 0) {
      return withCORS(
        NextResponse.json({ success: true, imported: 0, updated: 0, total: 0 })
      );
    }

    const result = await Rule.bulkWrite(ops, { ordered: false });

    // Fire-and-forget: analyse synced tokens and create relationship suggestions.
    const syncId = `sync_${Date.now()}`;
    void generateRelationshipSuggestions(
      userId,
      projectId,
      tokens as IncomingToken[],
      syncId
    );

    return withCORS(
      NextResponse.json({
        success: true,
        imported: result.upsertedCount,
        updated: result.modifiedCount,
        total: result.upsertedCount + result.modifiedCount,
      })
    );
  } catch (err: any) {
    console.error("Plugin sync error:", err);
    return withCORS(
      NextResponse.json({ error: err.message || "Internal error" }, { status: 500 })
    );
  }
}

// ── Relationship suggestion generation ───────────────────────────────────────
// Groups synced tokens by their leading name segment, then creates
// "works_well_with" suggestions for the first pair in each group.
// Capped at 20 suggestions per sync; old pending suggestions are pruned first.

async function generateRelationshipSuggestions(
  userId: string,
  projectId: string,
  tokens: IncomingToken[],
  syncId: string
) {
  try {
    const names = tokens.map((t) => t.name).filter(Boolean);
    if (names.length < 2) return;

    const rules = await Rule.find(
      { userId, projectId, name: { $in: names } },
      { _id: 1, name: 1 }
    ).lean() as Array<{ _id: mongoose.Types.ObjectId; name: string }>;

    if (rules.length < 2) return;

    // Group rules by the first hyphen-/slash-delimited segment of their name.
    const groups = new Map<string, typeof rules>();
    for (const rule of rules) {
      const prefix = rule.name.split(/[-./]/)[0];
      const group = groups.get(prefix) ?? [];
      group.push(rule);
      groups.set(prefix, group);
    }

    const suggestions: Array<{
      userId: string;
      projectId: mongoose.Types.ObjectId;
      sourceTokenId: mongoose.Types.ObjectId;
      targetTokenId: mongoose.Types.ObjectId;
      relationshipType: string;
      syncId: string;
      confidence: number;
    }> = [];

    const pid = new mongoose.Types.ObjectId(projectId);

    for (const group of groups.values()) {
      if (group.length < 2) continue;
      suggestions.push({
        userId,
        projectId: pid,
        sourceTokenId: group[0]._id,
        targetTokenId: group[1]._id,
        relationshipType: "works_well_with",
        syncId,
        confidence: 0.7,
      });
      if (suggestions.length >= 20) break;
    }

    if (suggestions.length === 0) return;

    // Remove stale pending suggestions before inserting fresh ones.
    await RelationshipSuggestion.deleteMany({ userId, projectId, status: "pending" });
    await RelationshipSuggestion.insertMany(suggestions);
  } catch (err) {
    console.error("[suggestion-generation]", err);
  }
}
