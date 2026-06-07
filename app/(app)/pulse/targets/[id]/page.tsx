import { auth } from "@clerk/nextjs/server";
import { redirect, notFound } from "next/navigation";
import { connectToDB } from "@/lib/mongoose";
import UrlTarget from "@/models/UrlTarget";
import AuditHistory from "@/models/AuditHistory";
import TargetDetailView from "@/components/TargetDetailView";

export default async function TargetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  await connectToDB();
  const { id } = await params;

  const target = await UrlTarget.findOne({
    _id: id,
    userId,
    removedAt: null,
  }).lean();
  if (!target) notFound();

  const scans = await AuditHistory.find(
    { urlId: target._id, userId },
    { complianceScore: 1, totalViolations: 1, createdAt: 1 }
  )
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const serialized = JSON.parse(JSON.stringify({ target, scans }));

  return (
    <TargetDetailView
      target={serialized.target}
      scans={serialized.scans}
    />
  );
}
