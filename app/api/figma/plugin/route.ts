import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { waitUntil } from "@vercel/functions";
import { connectToDB } from "@/lib/mongoose";
import ViraApiKey from "@/models/ViraApiKey";
import Rule from "@/models/Rule";
import SyncMeta from "@/models/SyncMeta";
import { checkRateLimit, rateLimitExceeded } from "@/lib/rateLimit";
import { LIMITS } from "@/lib/getTier";
import { GET as runRelationshipInference } from "@/app/api/cron/relationships/route";
import { hashApiKey } from "@/lib/hashApiKey";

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

    const keyHash = hashApiKey(apiKey);
    const keyRecord = await ViraApiKey.findOne({ key: keyHash, projectId }).lean() as any;
    if (!keyRecord) {
      return withCORS(
        NextResponse.json({ error: "Invalid API key or project ID" }, { status: 401 })
      );
    }

    // Fire-and-forget — never blocks the sync.
    void ViraApiKey.updateOne({ _id: keyRecord._id }, { $set: { lastUsedAt: new Date() } });

    const { userId } = keyRecord;

    const rl = checkRateLimit(`figma:${userId}`, LIMITS.assets.free);
    if (!rl.allowed) return rateLimitExceeded(rl.resetAt);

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

    // Record sync for async AI inference by the cron job.
    const syncId = `sync_${Date.now()}`;
    try {
      await SyncMeta.findOneAndUpdate(
        { syncId },
        {
          $setOnInsert: {
            userId,
            projectId: new mongoose.Types.ObjectId(projectId),
            syncId,
            tokenCount: ops.length,
            inferenceStatus: "pending",
          },
        },
        { upsert: true }
      );
      console.log("[figma/plugin] SyncMeta written for syncId:", syncId, "projectId:", projectId);

      const secret = process.env.CRON_SECRET ?? "";
      waitUntil(
        (async () => {
          try {
            const cronReq = new NextRequest(
              new URL("/api/cron/relationships", "http://localhost"),
              { headers: { authorization: `Bearer ${secret}` } }
            );
            await runRelationshipInference(cronReq);
            console.log("[figma/plugin] waitUntil inference: succeeded");
          } catch (inferErr) {
            console.error("[figma/plugin] waitUntil inference: failed", inferErr);
          }
        })()
      );
    } catch (syncErr) {
      console.error("[figma/plugin] SyncMeta write failed:", JSON.stringify(syncErr, Object.getOwnPropertyNames(syncErr)));
    }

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

