import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import { z } from "zod";
import { sanitiseText, validateJSON } from "@/lib/sanitise";

const ruleSchema = z.object({
  name: z.string().min(1).max(200),
  value: z.string().max(500),
  category: z.string().max(100).optional(),
  description: z.string().max(1000).optional(),
  projectId: z.string().optional(),
  layer: z.number().optional(),
  tolerance: z.number().nullable().optional(),
});

const bulkPayloadSchema = z.object({
  rules: z.array(ruleSchema).min(1).max(1000),
});

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    const parsed = validateJSON(body, bulkPayloadSchema);
    if (!parsed.valid) {
      return NextResponse.json({ error: `Invalid payload: ${parsed.error}` }, { status: 400 });
    }

    await connectToDB();

    const rulesWithUserId = parsed.data.rules.map((rule) => ({
      ...rule,
      name: sanitiseText(rule.name, { maxLength: 200 }),
      value: sanitiseText(rule.value, { maxLength: 500 }),
      userId,
    }));

    await Rule.insertMany(rulesWithUserId);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Bulk import error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
