"use server";

import { auth } from "@clerk/nextjs/server";
import Rule from "@/models/Rule";
import { connectToDB } from "@/lib/mongoose";
import { revalidatePath } from "next/cache";

function revalidateAll() {
  revalidatePath("/dashboard");
  revalidatePath("/source");
  revalidatePath("/sandbox");
}

async function requireAuth() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  return userId;
}

export async function createRule(formData: FormData) {
  const userId = await requireAuth();
  const name     = formData.get("name")     as string;
  const property = formData.get("property") as string;
  const value    = formData.get("value")    as string;
  const category = formData.get("category") as string;

  if (!name || !property || !value) {
    throw new Error("Missing required fields: name, property, value");
  }

  await connectToDB();

  await Rule.findOneAndUpdate(
    { userId, name, property },
    { userId, name, property, value, category },
    { upsert: true, new: true }
  );

  revalidateAll();
}

export async function createManyRules(
  rules: { name: string; category: string; property: string; value: string }[]
) {
  const userId = await requireAuth();
  if (!rules.length) return;

  await connectToDB();

  await Promise.all(
    rules.map((rule) =>
      Rule.findOneAndUpdate(
        { userId, name: rule.name, property: rule.property },
        { userId, ...rule },
        { upsert: true, new: true }
      )
    )
  );

  revalidateAll();
}

export async function deleteRule(id: string) {
  const userId = await requireAuth();
  if (!id) throw new Error("Missing rule ID");

  await connectToDB();
  
  // Only delete if it belongs to this user
  await Rule.findOneAndDelete({ _id: id, userId });

  revalidateAll();
}

export async function deleteAllRules() {
  const userId = await requireAuth();
  await connectToDB();
  await Rule.deleteMany({ userId });
  revalidateAll();
}

export async function updateRule(
  id: string,
  data: Partial<{ name: string; category: string; property: string; value: string }>
) {
  const userId = await requireAuth();
  if (!id) throw new Error("Missing rule ID");

  await connectToDB();
  await Rule.findOneAndUpdate({ _id: id, userId }, data, { new: true });

  revalidateAll();
}