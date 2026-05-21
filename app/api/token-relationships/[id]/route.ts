import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import TokenRelationship from "@/models/TokenRelationship";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    await connectToDB();
    const rel = await TokenRelationship.findOneAndDelete({ _id: id, userId });
    if (!rel) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("[token-relationships DELETE]", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
