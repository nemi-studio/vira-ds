import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import { VaultClient } from "./VaultClient";

export const dynamic = "force-dynamic";

export default async function VaultPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  await connectToDB();
  const rulesData = await Rule.find({ userId }).sort({ createdAt: -1 }).lean();

  const serializedRules = rulesData.map((rule: any) => ({
    _id: rule._id.toString(),
    name: rule.name,
    category: rule.category,
    property: rule.property,
    value: rule.value,
  }));

  return <VaultClient rules={serializedRules} />;
}