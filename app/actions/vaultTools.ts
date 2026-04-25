"use server";

import { auth } from "@clerk/nextjs/server";
import { createRule, deleteRule } from "./rules";
import Rule from "@/models/Rule";
import dbConnect from "@/lib/mongodb";

export async function addRuleToVault(params: {
  name: string;
  value: string;
  category?: string;
  description?: string;
}) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  // Infer category from name if not provided
  let category = params.category || "Other";
  const lowerName = params.name.toLowerCase();
  
  if (!params.category) {
    if (lowerName.includes("color") || lowerName.includes("bg") || lowerName.includes("border")) {
      category = "Colors";
    } else if (lowerName.includes("font") || lowerName.includes("text") || lowerName.includes("letter") || lowerName.includes("line")) {
      category = "Typography";
    } else if (lowerName.includes("spacing") || lowerName.includes("margin") || lowerName.includes("padding") || lowerName.includes("gap")) {
      category = "Spacing";
    } else if (lowerName.includes("width") || lowerName.includes("height") || lowerName.includes("size") || lowerName.includes("radius")) {
      category = "Layout";
    }
  }

  await createRule({
    name: params.name,
    description: params.description || `Use ${params.value} for ${params.name}`,
    category,
    severity: "warning",
    pattern: params.value,
    message: `Use CSS variable var(--${params.name}) instead of hardcoded value`,
  });

  return {
    success: true,
    message: `Added ${params.name} to ${category} vault`,
    rule: { name: params.name, value: params.value, category }
  };
}

export async function updateRuleInVault(params: {
  name: string;
  newValue?: string;
  newCategory?: string;
  newDescription?: string;
}) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await dbConnect();

  const rule = await Rule.findOne({ userId, name: params.name });
  if (!rule) {
    throw new Error(`Rule "${params.name}" not found in vault`);
  }

  if (params.newValue) rule.pattern = params.newValue;
  if (params.newCategory) rule.category = params.newCategory;
  if (params.newDescription) rule.description = params.newDescription;

  await rule.save();

  return {
    success: true,
    message: `Updated ${params.name} in vault`,
    rule: { name: rule.name, value: rule.pattern, category: rule.category }
  };
}

export async function deleteRuleFromVault(params: { name: string }) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await dbConnect();

  const rule = await Rule.findOne({ userId, name: params.name });
  if (!rule) {
    throw new Error(`Rule "${params.name}" not found in vault`);
  }

  await deleteRule(rule._id.toString());

  return {
    success: true,
    message: `Deleted ${params.name} from vault`,
  };
}

export async function listVaultRules(params?: { category?: string }) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await dbConnect();

  const query: any = { userId };
  if (params?.category) {
    query.category = params.category;
  }

  const rules = await Rule.find(query).select("name pattern category").limit(50);

  return {
    success: true,
    rules: rules.map(r => ({
      name: r.name,
      value: r.pattern,
      category: r.category
    })),
    count: rules.length
  };
}