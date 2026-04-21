"use server";

import Rule from "@/models/Rule";
import { connectToDB } from "@/lib/mongoose";
import { revalidatePath } from "next/cache";

function revalidateAll() {
  revalidatePath("/dashboard");
  revalidatePath("/vault");
  revalidatePath("/sandbox");
}

export async function createRule(formData: FormData) {
  const name     = formData.get("name")     as string;
  const property = formData.get("property") as string;
  const value    = formData.get("value")    as string;
  const category = formData.get("category") as string;

  if (!name || !property || !value) {
    throw new Error("Missing required fields: name, property, value");
  }

  await connectToDB();

  // Upsert — update if name+property combo exists, otherwise create
  await Rule.findOneAndUpdate(
    { name, property },
    { name, property, value, category },
    { upsert: true, new: true }
  );

  revalidateAll();
}

export async function createManyRules(
  rules: { name: string; category: string; property: string; value: string }[]
) {
  if (!rules.length) return;

  await connectToDB();

  // Bulk upsert — same name+property logic applied to each rule
  await Promise.all(
    rules.map((rule) =>
      Rule.findOneAndUpdate(
        { name: rule.name, property: rule.property },
        rule,
        { upsert: true, new: true }
      )
    )
  );

  revalidateAll();
}

export async function deleteRule(id: string) {
  if (!id) throw new Error("Missing rule ID");

  await connectToDB();
  await Rule.findByIdAndDelete(id);

  revalidateAll();
}

export async function deleteAllRules() {
  await connectToDB();
  await Rule.deleteMany({});
  revalidateAll();
}

export async function updateRule(
  id: string,
  data: Partial<{ name: string; category: string; property: string; value: string }>
) {
  if (!id) throw new Error("Missing rule ID");

  await connectToDB();
  await Rule.findByIdAndUpdate(id, data, { new: true });

  revalidateAll();
}