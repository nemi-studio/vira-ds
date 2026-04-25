"use server";

import { auth } from "@clerk/nextjs/server";
import { createRule, deleteRule } from "./rules";
import Rule from "@/models/Rule";
import { connectToDB } from "@/lib/mongoose";

// Type definitions
type VaultActionResult = {
  success: boolean;
  message: string;
  rule?: { name: string; value: string; category: string };
  rules?: { name: string; value: string; category: string }[];
  count?: number;
};

type RuleSeverity = "error" | "warning" | "info";

// Helper function to infer category from rule name
function inferCategory(name: string, providedCategory?: string): string {
  if (providedCategory) return providedCategory;
  
  const lowerName = name.toLowerCase();
  
  if (lowerName.includes("color") || lowerName.includes("bg") || lowerName.includes("border")) {
    return "Colors";
  }
  if (lowerName.includes("font") || lowerName.includes("text") || lowerName.includes("letter") || lowerName.includes("line")) {
    return "Typography";
  }
  if (lowerName.includes("spacing") || lowerName.includes("margin") || lowerName.includes("padding") || lowerName.includes("gap")) {
    return "Spacing";
  }
  if (lowerName.includes("width") || lowerName.includes("height") || lowerName.includes("size") || lowerName.includes("radius")) {
    return "Layout";
  }
  
  return "Other";
}

// Add a new rule to the vault
export async function addRuleToVault(params: {
  name: string;
  value: string;
  category?: string;
  description?: string;
}): Promise<VaultActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const category = inferCategory(params.name, params.category);
  const description = params.description || `Use ${params.value} for ${params.name}`;
  const severity: RuleSeverity = "warning";

  await createRule({
    name: params.name,
    description: description,
    category: category,
    severity: severity,
    pattern: params.value,
    message: `Use CSS variable var(--${params.name}) instead of hardcoded value`,
  });

  return {
    success: true,
    message: `Added ${params.name} to ${category} vault`,
    rule: { 
      name: params.name, 
      value: params.value, 
      category: category 
    }
  };
}

// Update an existing rule in the vault
export async function updateRuleInVault(params: {
  name: string;
  newValue?: string;
  newCategory?: string;
  newDescription?: string;
}): Promise<VaultActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await connectToDB();

  const rule = await Rule.findOne({ userId, name: params.name });
  
  if (!rule) {
    throw new Error(`Rule "${params.name}" not found in vault`);
  }

  if (params.newValue !== undefined) {
    rule.pattern = params.newValue;
  }
  if (params.newCategory !== undefined) {
    rule.category = params.newCategory;
  }
  if (params.newDescription !== undefined) {
    rule.description = params.newDescription;
  }

  await rule.save();

  return {
    success: true,
    message: `Updated ${params.name} in vault`,
    rule: { 
      name: rule.name, 
      value: rule.pattern || "", 
      category: rule.category 
    }
  };
}

// Delete a rule from the vault
export async function deleteRuleFromVault(params: { 
  name: string 
}): Promise<VaultActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await connectToDB();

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

// List all rules in the vault (optionally filtered by category)
export async function listVaultRules(params?: { 
  category?: string 
}): Promise<VaultActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await connectToDB();

  const query: Record<string, any> = { userId };
  
  if (params?.category) {
    query.category = params.category;
  }

  const rules = await Rule.find(query)
    .select("name pattern category")
    .limit(50)
    .lean();

  const rulesList = rules.map(r => ({
    name: r.name,
    value: r.pattern || "",
    category: r.category
  }));

  return {
    success: true,
    message: `Found ${rules.length} rule${rules.length !== 1 ? 's' : ''}`,
    rules: rulesList,
    count: rules.length
  };
}