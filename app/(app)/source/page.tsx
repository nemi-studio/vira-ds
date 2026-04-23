import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import { SourceClient } from "./SourceClient";

export const dynamic = "force-dynamic";

export default async function SourcePage() {
  const { userId } = await auth();

  await connectToDB();
  const rulesData = await Rule.find({ userId }).sort({ createdAt: -1 }).lean();

  const serializedRules = rulesData.map((rule: any) => ({
    _id: rule._id.toString(),
    name: rule.name,
    category: rule.category,
    property: rule.property,
    value: rule.value,
  }));

  return <SourceClient rules={serializedRules} />;
}