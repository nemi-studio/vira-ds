import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { connectToDB } from "@/lib/mongoose";
import Subscription from "@/models/Subscription";
import AccessLog from "@/models/AccessLog";

const VALID_PLANS    = ["free", "pro", "enterprise"] as const;
const VALID_STATUSES = ["active", "trialing", "canceled", "past_due"] as const;
type Plan   = (typeof VALID_PLANS)[number];
type Status = (typeof VALID_STATUSES)[number];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;

  const { userId: targetUserId } = await params;
  if (!targetUserId) {
    return NextResponse.json({ error: "Missing userId" }, { status: 400 });
  }

  let body: { plan?: string; status?: string; reason?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const plan = body.plan as Plan;
  if (!VALID_PLANS.includes(plan)) {
    return NextResponse.json(
      { error: `Invalid plan. Must be one of: ${VALID_PLANS.join(", ")}` },
      { status: 400 }
    );
  }

  const status = (body.status ?? "active") as Status;
  if (!VALID_STATUSES.includes(status)) {
    return NextResponse.json(
      { error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}` },
      { status: 400 }
    );
  }

  const reason = body.reason ?? "";

  await connectToDB();

  const existing = await Subscription.findOne({ userId: targetUserId }).lean() as {
    plan?: string; status?: string;
  } | null;
  const oldPlan   = existing?.plan   ?? null;
  const oldStatus = existing?.status ?? null;

  const updated = await Subscription.findOneAndUpdate(
    { userId: targetUserId },
    {
      $set: { plan, status },
      $setOnInsert: {
        userId: targetUserId,
        stripeCustomerId: "manual",
        projectLimit: plan === "free" ? 1 : 999,
      },
    },
    { upsert: true, new: true }
  );

  await AccessLog.create({
    userId: admin.actorUserId,
    action: "plan.set",
    status: "success",
    metadata: {
      targetUserId,
      oldPlan,
      oldStatus,
      newPlan:   plan,
      newStatus: status,
      reason,
      mode: admin.mode,
    },
  });

  return NextResponse.json({
    ok: true,
    subscription: {
      userId:           updated.userId,
      plan:             updated.plan,
      status:           updated.status,
      projectLimit:     updated.projectLimit,
      stripeCustomerId: updated.stripeCustomerId,
      updatedAt:        updated.updatedAt,
    },
  });
}
