import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import ChatSession from "@/models/ChatSession";
import Subscription from "@/models/Subscription";

// Free tier: max active (non-archived) ChatSessions per project.
// Hoist to lib/getTier when the per-tier limit structure is formalised.
const SESSION_LIMIT = 3;

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) return NextResponse.json({ error: "projectId required" }, { status: 400 });

    const deny = await validateProjectAccess(userId, projectId);
    if (deny) return deny;

    await connectToDB();

    const countOnly = req.nextUrl.searchParams.get("countOnly") === "true";
    if (countOnly) {
      const [count, subscription] = await Promise.all([
        ChatSession.countDocuments({
          userId,
          projectId: new mongoose.Types.ObjectId(projectId),
          archived: false,
        }),
        Subscription.findOne({ userId }),
      ]);
      const plan = subscription?.plan ?? "free";
      const limit = plan === "free" ? SESSION_LIMIT : null;
      return NextResponse.json({ count, limit });
    }

    const sessions = await ChatSession.find({
      userId,
      projectId: new mongoose.Types.ObjectId(projectId),
      archived: false,
    })
      .sort({ updatedAt: -1 })
      .select("_id title messageCount updatedAt createdAt")
      .lean();

    return NextResponse.json({ sessions });
  } catch (error: any) {
    console.error("Failed to fetch chat sessions:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const { projectId } = body;
    if (!projectId) return NextResponse.json({ error: "projectId required" }, { status: 400 });

    const deny = await validateProjectAccess(userId, projectId);
    if (deny) return deny;

    await connectToDB();

    const objectId = new mongoose.Types.ObjectId(projectId);

    const sessionCount = await ChatSession.countDocuments({
      userId,
      projectId: objectId,
      archived: false,
    });

    const subscription = await Subscription.findOne({ userId });
    const plan = subscription?.plan ?? "free";

    if (plan === "free" && sessionCount >= SESSION_LIMIT) {
      return NextResponse.json(
        { error: "Session limit reached", limit: SESSION_LIMIT, upgrade: true },
        { status: 403 }
      );
    }

    const session = await ChatSession.create({
      userId,
      projectId: objectId,
      title: "New chat",
      messages: [],
      messageCount: 0,
    });

    return NextResponse.json({
      session: {
        _id: session._id,
        title: session.title,
        messageCount: session.messageCount,
        updatedAt: session.updatedAt,
        createdAt: session.createdAt,
      },
    });
  } catch (error: any) {
    console.error("Failed to create chat session:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
