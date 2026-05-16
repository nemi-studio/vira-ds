import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import mongoose from "mongoose";
import { z } from "zod";
import { validateProjectAccess } from "@/lib/validateProject";
import { validateJSON } from "@/lib/sanitise";

const tokenSchema = z.object({
  name: z.string().min(1).max(200),
  value: z.string().max(500),
  category: z.string().max(100).optional(),
  properties: z
    .array(z.object({ key: z.string().max(100), value: z.string().max(500) }))
    .optional(),
});

const savePayloadSchema = z.object({
  projectId: z.string().min(1),
  tokens: z.array(tokenSchema).min(1).max(5000),
});

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  const parsed = validateJSON(body, savePayloadSchema);
  if (!parsed.valid) {
    return NextResponse.json({ error: `Invalid payload: ${parsed.error}` }, { status: 400 });
  }

  const { projectId, tokens } = parsed.data;

  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const projId = new mongoose.Types.ObjectId(projectId);

  const ops = tokens.map((t) => ({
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
