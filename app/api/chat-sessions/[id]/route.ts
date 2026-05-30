import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import ChatSession from "@/models/ChatSession";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    await connectToDB();

    const session = await ChatSession.findOne({ _id: id, userId });
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    return NextResponse.json({ session });
  } catch (error: any) {
    console.error("Failed to fetch chat session:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const body = await req.json();

    await connectToDB();

    const session = await ChatSession.findOne({ _id: id, userId });
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    // Op 1 — Append message
    if (body.message) {
      const msg = body.message;
      session.messages.push(msg);
      session.messageCount = (session.messageCount ?? 0) + 1;

      if (msg.role === "user" && session.title === "New chat" && session.messages.filter((m: any) => m.role === "user").length === 1) {
        const raw = (msg.content as string).replace(/\n/g, " ").trim();
        session.title = raw.length > 50 ? raw.slice(0, 50) + "…" : raw;
      }

      await session.save();
      return NextResponse.json({
        session: {
          _id: session._id,
          title: session.title,
          messageCount: session.messageCount,
          updatedAt: session.updatedAt,
        },
      });
    }

    // Op 2 — Rename
    if (typeof body.title === "string") {
      const trimmed = body.title.trim().slice(0, 100);
      if (!trimmed) return NextResponse.json({ error: "Title cannot be empty" }, { status: 400 });
      session.title = trimmed;
      await session.save();
      return NextResponse.json({
        session: {
          _id: session._id,
          title: session.title,
          updatedAt: session.updatedAt,
        },
      });
    }

    // Op 3 — Archive
    if (body.archived === true) {
      session.archived = true;
      session.archivedAt = new Date();
      await session.save();
      return NextResponse.json({ archived: true });
    }

    return NextResponse.json({ error: "No valid operation in body" }, { status: 400 });
  } catch (error: any) {
    console.error("Failed to update chat session:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    await connectToDB();

    const session = await ChatSession.findOne({ _id: id, userId });
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    session.archived = true;
    session.archivedAt = new Date();
    await session.save();

    return NextResponse.json({ archived: true });
  } catch (error: any) {
    console.error("Failed to archive chat session:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
