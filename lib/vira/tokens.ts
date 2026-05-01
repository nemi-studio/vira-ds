import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";

export async function getTokenLibrary(projectId: string): Promise<Record<string, string>> {
  await connectToDB();
  const rules = await Rule.find({ projectId }).select("name value").lean() as { name: string; value: string }[];
  return Object.fromEntries(rules.map((r) => [`--${r.name}`, r.value]));
}
