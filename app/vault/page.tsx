// app/vault/page.tsx
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule"; 
import { VaultClient } from "./VaultClient";

// Force Next.js to fetch fresh data every time you load the page
export const dynamic = "force-dynamic";

export default async function VaultPage() {
  // 1. Connect to the DB
  await connectToDB();

  // 2. Fetch all rules, newest first
  const rulesData = await Rule.find({}).sort({ createdAt: -1 }).lean();

  // 3. Serialize the data
  // Next.js requires plain objects passed to Client Components, not raw MongoDB documents
  const serializedRules = rulesData.map((rule: any) => ({
    _id: rule._id.toString(),
    name: rule.name,
    category: rule.category,
    property: rule.property,
    value: rule.value,
  }));

  // 4. Pass the data to our interactive UI
  return <VaultClient rules={serializedRules} />;
}