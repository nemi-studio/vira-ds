import { NextRequest, NextResponse } from "next/server";
import { connectToDB } from "@/lib/mongoose";
import ViraApiKey from "@/models/ViraApiKey";
import Rule from "@/models/Rule";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: NextRequest) {
  try {
    const { tokens, projectId, apiKey } = await req.json();

    if (!tokens || !projectId || !apiKey) {
      return NextResponse.json(
        { error: "tokens, projectId, and apiKey are required" },
        { status: 400, headers: CORS }
      );
    }

    if (!Array.isArray(tokens) || tokens.length === 0) {
      return NextResponse.json({ error: "No tokens provided" }, { status: 400, headers: CORS });
    }

    await connectToDB();

    // Validate API key
    const keyRecord = await ViraApiKey.findOne({ key: apiKey, projectId }).lean() as any;
    if (!keyRecord) {
      return NextResponse.json({ error: "Invalid API key or project ID" }, { status: 401, headers: CORS });
    }

    const { userId } = keyRecord;

    // Bulk upsert tokens into Rule collection
    const ops = tokens
      .filter((t: any) => t.name && t.value)
      .map((t: any) => ({
        updateOne: {
          filter: { userId, projectId, name: t.name },
          update: {
            $set: { value: String(t.value), category: t.category ?? "Other" },
            $setOnInsert: { userId, projectId, name: t.name },
          },
          upsert: true,
        },
      }));

    if (ops.length === 0) {
      return NextResponse.json({ success: true, imported: 0, updated: 0, total: 0 }, { headers: CORS });
    }

    const result = await Rule.bulkWrite(ops, { ordered: false });

    return NextResponse.json(
      {
        success: true,
        imported: result.upsertedCount,
        updated: result.modifiedCount,
        total: result.upsertedCount + result.modifiedCount,
      },
      { headers: CORS }
    );
  } catch (err: any) {
    console.error("Plugin sync error:", err);
    return NextResponse.json({ error: err.message || "Internal error" }, { status: 500, headers: CORS });
  }
}
