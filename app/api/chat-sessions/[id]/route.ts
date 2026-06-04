import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import { logAccess, extractIp } from "@/lib/accessLog";
import ChatSession from "@/models/ChatSession";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    await connectToDB();

    const session = await ChatSession.findOne({ _id: id, userId, archived: false });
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

    // Op — Update existing message's data by index
    if (typeof body.messageIndex === "number" && body.dataUpdate) {
      const idx = body.messageIndex;
      if (idx < 0 || idx >= session.messages.length) {
        return NextResponse.json({ error: "Invalid messageIndex" }, { status: 400 });
      }
      const existing = session.messages[idx];
      if (!existing) {
        return NextResponse.json({ error: "Message not found at index" }, { status: 404 });
      }
      session.messages[idx].data = { ...(existing.data || {}), ...body.dataUpdate };
      session.markModified("messages");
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

    // Op 1 — Append message
    if (body.message) {
      const msg = body.message;
      session.messages.push(msg);
      session.messageCount = (session.messageCount ?? 0) + 1;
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
      const trimmed = body.title.trim();
      if (!trimmed || trimmed.length > 100) {
        return NextResponse.json(
          { error: "title must be 1-100 characters" },
          { status: 400 }
        );
      }
      session.title = trimmed;
      session.titleManuallySet = true;
      await session.save();

      logAccess({
        userId,
        projectId: session.projectId ? String(session.projectId) : undefined,
        action: "counsel.session_renamed",
        status: "success",
        resource: `session:${id}`,
      });

      return NextResponse.json({
        ok: true,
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

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    await connectToDB();

    // Hard delete. User-initiated chat deletion must mean immediate
    // erasure — the document is removed from the DB, not flagged for
    // TTL sweep. The scoping by both _id and userId ensures a user
    // can only delete their own sessions.
    const result = await ChatSession.findOneAndDelete({ _id: id, userId }).lean() as any;
    if (!result) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    // Audit log: who deleted what, when. Status "success" since the
    // deletion completed on a session the user owned.
    logAccess({
      userId,
      projectId: result.projectId ? String(result.projectId) : undefined,
      action: "counsel.session_deleted",
      resource: `session:${id}`,
      status: "success",
      ipAddress: extractIp(req.headers),
      userAgent: req.headers.get("user-agent") ?? undefined,
    });

    return NextResponse.json({ deleted: true });
  } catch (error: any) {
    console.error("Failed to delete chat session:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
