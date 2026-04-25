"use server";

import { auth } from "@clerk/nextjs/server";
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

  await connectToDB();

  const category = inferCategory(params.name, params.category);

  // Create rule with the correct schema fields
  const newRule = await Rule.create({
    userId,
    name: params.name,
    category: category,
    property: params.name, // Use name as the property to check
    value: params.value,
  });

  return {
    success: true,
    message: `Added ${params.name} to ${category} vault`,
    rule: { 
      name: newRule.name, 
      value: newRule.value, 
      category: newRule.category 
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
    rule.value = params.newValue;
  }
  if (params.newCategory !== undefined) {
    rule.category = params.newCategory;
  }

  await rule.save();

  return {
    success: true,
    message: `Updated ${params.name} in vault`,
    rule: { 
      name: rule.name, 
      value: rule.value, 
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

  const result = await Rule.deleteOne({ userId, name: params.name });
  
  if (result.deletedCount === 0) {
    throw new Error(`Rule "${params.name}" not found in vault`);
  }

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
    .select("name property value category")
    .limit(50)
    .lean();

  const rulesList = rules.map(r => ({
    name: r.name,
    value: r.value,
    category: r.category
  }));

  return {
    success: true,
    message: `Found ${rules.length} rule${rules.length !== 1 ? 's' : ''}`,
    rules: rulesList,
    count: rules.length
  };
}