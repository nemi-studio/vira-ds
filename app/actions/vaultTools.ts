"use server";

import { auth } from "@clerk/nextjs/server";
import Rule from "@/models/Rule";
import { connectToDB } from "@/lib/mongoose";
import { inferCategory } from "@/lib/inferCategory";

// Type definitions
type VaultActionResult = {
  success: boolean;
  message: string;
  rule?: { name: string; value: string; category: string };
  rules?: { name: string; value: string; category: string }[];
  count?: number;
};

// Add a new rule to the vault
export async function addRuleToVault(params: {
  name: string;
  value: string;
  category?: string;
  description?: string;
}, projectId: string): Promise<VaultActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  if (!projectId) throw new Error("PROJECT_CONTEXT_MISSING");

  await connectToDB();

  const category = params.category ?? inferCategory(params.name);

  try {
    const newRule = await Rule.create({
      userId,
      projectId,
      name: params.name,
      category: category,
      property: params.name,
      value: params.value,
    });
    return {
      success: true,
      message: `Added ${params.name} to ${category} vault`,
      rule: { name: newRule.name, value: newRule.value, category: newRule.category }
    };
  } catch (err: any) {
    if (err?.code === 11000) {
      throw new Error(`A token named "${params.name}" already exists in this project — to change its value, ask me to update it instead`);
    }
    throw err;
  }
}

// Update an existing rule in the vault
export async function updateRuleInVault(params: {
  name: string;
  newValue?: string;
  newCategory?: string;
  newDescription?: string;
}, projectId: string): Promise<VaultActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  if (!projectId) throw new Error("PROJECT_CONTEXT_MISSING");

  await connectToDB();

  const rule = await Rule.findOne({ userId, projectId, name: params.name });
  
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
}, projectId: string): Promise<VaultActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  if (!projectId) throw new Error("PROJECT_CONTEXT_MISSING");

  await connectToDB();

  const result = await Rule.deleteOne({ userId, projectId, name: params.name });
  
  if (result.deletedCount === 0) {
    throw new Error(`Rule "${params.name}" not found in vault`);
  }

  return {
    success: true,
    message: `Deleted ${params.name} from vault`,
  };
}

// List all rules in the vault (optionally filtered by category)
export async function listVaultRules(params: {
  category?: string
}, projectId: string): Promise<VaultActionResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  if (!projectId) throw new Error("PROJECT_CONTEXT_MISSING");

  await connectToDB();

  const query: Record<string, any> = { userId, projectId };

  if (params.category) {
    query.category = params.category;
  }

  const totalCount = await Rule.countDocuments(query);

  const rules = await Rule.find(query)
    .select("name property value category")
    .limit(50)
    .lean();

  const rulesList = rules.map(r => ({
    name: r.name,
    value: r.value,
    category: r.category
  }));

  const message = rules.length < totalCount
    ? `Showing ${rules.length} of ${totalCount} rules (vault contains ${totalCount} total — use category filter to narrow results)`
    : `Found ${totalCount} rule${totalCount !== 1 ? "s" : ""}`;

  return {
    success: true,
    message,
    rules: rulesList,
    count: totalCount,
  };
}