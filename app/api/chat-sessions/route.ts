import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import { validateProjectAccess } from "@/lib/validateProject";
import { getUserPlan } from "@/lib/getUserPlan";
import { logAccess } from "@/lib/accessLog";
import ChatSession from "@/models/ChatSession";
import Subscription from "@/models/Subscription";
import {
  currentMonthKey,
  getMonthlyUsage,
  incrementMonthlySessionCount,
  isFirstCalendarMonth,
} from "@/lib/usageCounters";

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
    const { tier, limits } = await getUserPlan(userId);

    // Monthly session counter — shared between both response paths
    const subscription = await Subscription.findOne({ userId }).lean<{ createdAt?: Date }>();
    const monthKey = currentMonthKey();
    const isFirstMonth = subscription?.createdAt
      ? isFirstCalendarMonth(subscription.createdAt)
      : true;
    const cap = isFirstMonth ? limits.sessionsFirstMonth : limits.sessionsPerMonth;
    const { sessionsCreated } = cap !== null
      ? await getMonthlyUsage(userId, monthKey)
      : { sessionsCreated: 0 };
    const resetsAt = new Date(Date.UTC(
      new Date().getUTCFullYear(),
      new Date().getUTCMonth() + 1,
      1
    )).toISOString();

    if (countOnly) {
      const count = await ChatSession.countDocuments({
        userId,
        projectId: objectId,
        archived: { $ne: true },
      });
      return NextResponse.json({
        count,
        limit: cap ?? null,
        used: sessionsCreated,
        isFirstMonth,
        resetsAt,
      });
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
      sessionLimit: cap ?? null,
      sessionUsed: sessionsCreated,
      isFirstMonth,
      resetsAt,
      tier,
      messageLimit: limits.messageLimitPerSession ?? null,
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

    const subscription = await Subscription.findOne({ userId }).lean<{ createdAt?: Date }>();
    const monthKey = currentMonthKey();
    const isFirstMonth = subscription?.createdAt
      ? isFirstCalendarMonth(subscription.createdAt)
      : true;

    const cap = isFirstMonth ? limits.sessionsFirstMonth : limits.sessionsPerMonth;

    if (cap !== null && cap !== undefined) {
      const { sessionsCreated } = await getMonthlyUsage(userId, monthKey);
      if (sessionsCreated >= cap) {
        const now = new Date();
        const resetsAt = new Date(Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth() + 1,
          1
        ));
        logAccess({
          userId,
          projectId,
          action: "counsel.session_limit_reached",
          status: "denied",
          resource: `project:${projectId}`,
          metadata: {
            tier,
            cap,
            used: sessionsCreated,
            isFirstMonth,
            resetsAt: resetsAt.toISOString(),
          },
        });
        return NextResponse.json(
          {
            error: "SESSION_LIMIT_REACHED",
            limit: cap,
            used: sessionsCreated,
            isFirstMonth,
            resetsAt: resetsAt.toISOString(),
            upgrade: true,
          },
          { status: 403 }
        );
      }
    }

    const session = await ChatSession.create({
      userId,
      projectId: objectId,
      title: null,
      titleManuallySet: false,
      messages: [],
      messageCount: 0,
    });

    if (cap !== null && cap !== undefined) {
      try {
        await incrementMonthlySessionCount(userId, monthKey);
      } catch (err) {
        console.error("Failed to increment session counter:", err);
      }
    }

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
