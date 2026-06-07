import { auth } from "@clerk/nextjs/server";
import { redirect, notFound } from "next/navigation";
import { connectToDB } from "@/lib/mongoose";
import AuditHistory from "@/models/AuditHistory";
import ScanDetailView from "@/components/ScanDetailView";

export default async function ScanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  await connectToDB();
  const { id } = await params;

  const scan = await AuditHistory.findOne({ _id: id, userId }).lean();
  if (!scan) notFound();

  const serialized = JSON.parse(JSON.stringify(scan));

  return <ScanDetailView scan={serialized} />;
}
