import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import SuggestedFix from "@/models/SuggestedFix";

const VALID_STATUSES = ["pending", "applied", "dismissed"] as const;
type FixStatus = typeof VALID_STATUSES[number];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { status } = body as { status?: string };

  if (!status || !VALID_STATUSES.includes(status as FixStatus)) {
    return NextResponse.json({ error: "status must be one of: pending, applied, dismissed" }, { status: 400 });
  }

  await connectToDB();

  const doc = await SuggestedFix.findOneAndUpdate(
    { _id: id, userId },
    { status },
    { new: true }
  );

  if (!doc) return NextResponse.json({ error: "Fix not found" }, { status: 404 });

  return NextResponse.json({ fix: doc });
}
