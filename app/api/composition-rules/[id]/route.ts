import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import CompositionRule from "@/models/CompositionRule";
import { sanitiseText } from "@/lib/sanitise";

const VALID_TYPES = new Set([
  "hierarchy",
  "spacing",
  "density",
  "element_usage",
  "typography_pairing",
]);

const VALID_SEVERITIES = new Set(["error", "warning"]);

// PUT /api/composition-rules/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();

  await connectToDB();

  const existing = await CompositionRule.findOne({ _id: id, userId });
  if (!existing) return NextResponse.json({ error: "Rule not found" }, { status: 404 });

  const update: Record<string, unknown> = {};

  if (body.name !== undefined)
    update.name = sanitiseText(body.name, { maxLength: 200 });
  if (body.description !== undefined)
    update.description = sanitiseText(body.description, { maxLength: 500 });
  if (body.type !== undefined && VALID_TYPES.has(body.type))
    update.type = body.type;
  if (body.checkMethod !== undefined)
    update.checkMethod = sanitiseText(body.checkMethod, { maxLength: 200 });
  if (body.severity !== undefined && VALID_SEVERITIES.has(body.severity))
    update.severity = body.severity;
  if (body.active !== undefined)
    update.active = Boolean(body.active);

  if (body.parameters !== undefined) {
    const p = body.parameters;
    update.parameters = {
      threshold: p.threshold != null ? Number(p.threshold) : undefined,
      element: p.element ? sanitiseText(p.element, { maxLength: 200 }) : undefined,
      condition: p.condition ? sanitiseText(p.condition, { maxLength: 500 }) : undefined,
      minimumClearSpace: p.minimumClearSpace
        ? sanitiseText(p.minimumClearSpace, { maxLength: 50 })
        : undefined,
      permittedPairings: p.permittedPairings ?? undefined,
      dominanceLimit: p.dominanceLimit != null ? Number(p.dominanceLimit) : undefined,
    };
  }

  const updated = await CompositionRule.findOneAndUpdate(
    { _id: id, userId },
    { $set: update },
    { new: true }
  ).lean();

  return NextResponse.json(updated);
}

// DELETE /api/composition-rules/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  await connectToDB();

  const result = await CompositionRule.deleteOne({ _id: id, userId });
  if (result.deletedCount === 0)
    return NextResponse.json({ error: "Rule not found" }, { status: 404 });

  return NextResponse.json({ deleted: true });
}
