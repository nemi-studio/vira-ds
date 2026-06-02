import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import { getUserPlan } from "@/lib/getUserPlan";
import { isOverLimit } from "@/lib/stripe-plans";
import { logAccess } from "@/lib/accessLog";
import ChatSession from "@/models/ChatSession";

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) {
      return NextResponse.json(
        { error: "projectId query parameter is required" },
        { status: 400 }
      );
    }

    const deny = await validateProjectAccess(userId, projectId);
    if (deny) return deny;

    await connectToDB();

    const objectId = new mongoose.Types.ObjectId(projectId);

    const countOnly = req.nextUrl.searchParams.get("countOnly") === "true";
    const { limits } = await getUserPlan(userId);

    if (countOnly) {
      const count = await ChatSession.countDocuments({
        userId,
        projectId: objectId,
        archived: { $ne: true },
      });
      return NextResponse.json({ count, limit: limits.sessionLimitPerProject });
    }

    const sessions = await ChatSession.find({
      userId,
      projectId: objectId,
      archived: { $ne: true },
    })
      .select("_id title titleManuallySet createdAt updatedAt")
      .sort({ updatedAt: -1 })
      .lean();

    return NextResponse.json({
      sessions,
      sessionLimit: limits.sessionLimitPerProject,
      messageLimit: limits.messageLimitPerSession,
      count: sessions.length,
    });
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
    const { tier, limits } = await getUserPlan(userId);

    const sessionCount = await ChatSession.countDocuments({
      userId,
      projectId: objectId,
      archived: { $ne: true },
    });

    if (isOverLimit(sessionCount, limits.sessionLimitPerProject)) {
      logAccess({
        userId,
        projectId,
        action: "counsel.session_limit_reached",
        status: "denied",
        resource: `project:${projectId}`,
        metadata: {
          tier,
          limit: limits.sessionLimitPerProject,
          count: sessionCount,
        },
      });
      return NextResponse.json(
        {
          error: "SESSION_LIMIT_REACHED",
          limit: limits.sessionLimitPerProject,
          upgrade: true,
        },
        { status: 403 }
      );
    }

    const session = await ChatSession.create({
      userId,
      projectId: objectId,
      title: null,
      titleManuallySet: false,
      messages: [],
      messageCount: 0,
    });

    return NextResponse.json({
      session: {
        _id: session._id,
        title: session.title,
        titleManuallySet: session.titleManuallySet,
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
