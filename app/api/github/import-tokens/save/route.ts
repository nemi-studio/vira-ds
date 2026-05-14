import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import mongoose from "mongoose";

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { projectId, tokens } = body;

  if (!projectId || !Array.isArray(tokens) || tokens.length === 0) {
    return NextResponse.json({ error: "projectId and tokens are required" }, { status: 400 });
  }

  await connectToDB();

  const projId = new mongoose.Types.ObjectId(projectId);

  const ops = tokens.map((t: any) => ({
    updateOne: {
      filter: { userId, projectId: projId, name: t.name },
      update: {
        $set: {
          value: t.value,
          category: t.category,
          properties: t.properties ?? [],
        },
        $setOnInsert: {
          userId,
          projectId: projId,
          name: t.name,
          layer: 2,
          tolerance: null,
        },
      },
      upsert: true,
    },
  }));

  const result = await Rule.bulkWrite(ops);

  return NextResponse.json({
    upserted: result.upsertedCount,
    modified: result.modifiedCount,
  });
}
