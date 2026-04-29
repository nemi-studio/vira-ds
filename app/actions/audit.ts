"use server";

import { auth } from "@clerk/nextjs/server";
import Rule from "@/models/Rule";
import AuditLog from "@/models/AuditLog";
import AuditHistory from "@/models/AuditHistory";
import { connectToDB } from "@/lib/mongoose";
import { tailwindSpacingMap } from "@/lib/tailwindMap";

interface AuditResult {
  rule: string;
  status: "pass" | "fail";
  detail: string;
  suggestion?: string;
  category?: string;
}

interface AuditSummary {
  score: number;
  passed: number;
  failed: number;
  total: number;
  results: AuditResult[];
  categories: Record<string, AuditResult[]>;
}

async function requireAuth() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  return userId;
}

export async function auditCode(code: string, target: string = "Code Sandbox"): Promise<AuditSummary> {
  const userId = await requireAuth();
  await connectToDB();

  const activeRules = await Rule.find({ userId });
  const results: AuditResult[] = [];
  const cleanCode = (code || "").toLowerCase().replace(/\s/g, "");

  activeRules.forEach((rule) => {
    const lowerProp = (rule.property || "").toLowerCase();
    const lowerVal = (rule.value || "").toLowerCase();
    const category = rule.category || "General";

    // --- 1. ASSET AUDIT ---
    if (category === "Asset") {
      const imgRegex = /<img\s+[^>]*>/gi;
      const matches = code.match(imgRegex) || [];
      const targetImg = matches.find(img => 
        img.toLowerCase().includes(rule.name.toLowerCase()) || 
        img.toLowerCase().includes("logo")
      );

      if (targetImg) {
        const attrRegex = new RegExp(`${rule.property}="([^"]*)"`, "i");
        const attrMatch = targetImg.match(attrRegex);
        const actualValue = attrMatch ? attrMatch[1] : null;

        if (actualValue?.toLowerCase().includes(lowerVal)) {
          results.push({
            rule: rule.name,
            status: "pass",
            detail: `Confirmed: ${rule.property} matches brand truth.`,
            category
          });
        } else {
          results.push({
            rule: rule.name,
            status: "fail",
            detail: `Asset Drift: Expected ${rule.property} to contain "${rule.value}".`,
            suggestion: `<img ${rule.property}="${rule.value}" ... />`,
            category
          });
        }
      } else {
        results.push({
          rule: rule.name,
          status: "fail",
          detail: `Asset "${rule.name}" not found in snippet.`,
          category
        });
      }
      return; 
    }

    // --- 2. CSS & TAILWIND AUDIT ---
    const cleanProp = lowerProp.replace(/\s/g, "");
    const cleanVal = lowerVal.replace(/\s/g, "");
    
    let hasCorrectValue = cleanCode.includes(cleanProp) && cleanCode.includes(cleanVal);

    let hasTailwindMatch = false;
    if (!hasCorrectValue) {
      hasTailwindMatch = Object.entries(tailwindSpacingMap).some(([twClass, pixelVal]) => {
        const containsClass = cleanCode.includes(twClass.toLowerCase());
        const matchesValue = pixelVal.toLowerCase() === lowerVal;
        return containsClass && matchesValue;
      });
      if (hasTailwindMatch) hasCorrectValue = true;
    }

    const hasPropertyInCode = cleanCode.includes(lowerProp);
    const anyTailwindInCode = Object.keys(tailwindSpacingMap).some(tw => cleanCode.includes(tw.toLowerCase()));
    const propertySatisfied = hasPropertyInCode || anyTailwindInCode;

    if (propertySatisfied && hasCorrectValue) {
      results.push({
        rule: rule.name,
        status: "pass",
        detail: `Verified via ${hasTailwindMatch ? 'Tailwind' : 'CSS'}.`,
        category
      });
    } else if (propertySatisfied && !hasCorrectValue) {
      const tailwindFix = Object.entries(tailwindSpacingMap).find(([_, pixelVal]) => pixelVal.toLowerCase() === lowerVal);
      results.push({
        rule: rule.name,
        status: "fail",
        detail: `Drift: Expected ${rule.value} for ${rule.property}.`,
        suggestion: tailwindFix ? tailwindFix[0] : `${rule.property}: ${rule.value};`,
        category
      });
    } else {
      results.push({
        rule: rule.name,
        status: "fail",
        detail: `${rule.property} spec not found.`,
        category
      });
    }
  });

  // --- 3. FINAL SUMMARY ---
  const passed = results.filter(r => r.status === "pass").length;
  const failed = results.filter(r => r.status === "fail").length;
  const total = results.length;
  const score = total > 0 ? Math.round((passed / total) * 100) : 0;

  const groupedCategories = results.reduce((acc: Record<string, AuditResult[]>, res) => {
    const cat = res.category || "General";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(res);
    return acc;
  }, {});

  // Save to AuditLog (for dashboard chart)
  try {
    await AuditLog.create({ 
      userId,
      target, 
      score, 
      passed, 
      failed 
    });
  } catch (e) {
    console.error("Failed to save Audit Log", e);
  }

  return { score, passed, failed, total, results, categories: groupedCategories };
}

// Get recent audit logs for dashboard chart (uses AuditLog model)
export async function getRecentAuditLogs(userId: string) {
  await connectToDB();
  
  const logs = await AuditLog.find({ userId }).sort({ timestamp: -1 }).limit(15);
  
  return logs.reverse().map((log) => ({
    id: log._id.toString(),
    score: log.score,
    target: log.target || "System",
    passed: log.passed,
    failed: log.failed,
    date: new Date(log.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })
  }));
}

// Get detailed audit history (uses AuditHistory model)
export async function getDetailedAuditHistory(userId: string, projectId?: string, limit = 50) {
  try {
    await connectToDB();
    
    const query: any = { userId };
    if (projectId) {
      query.projectId = projectId;
    }
    
    const history = await AuditHistory.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    
    return JSON.parse(JSON.stringify(history));
  } catch (error: any) {
    console.error("Failed to fetch audit history:", error);
    return [];
  }
}

// Save audit to detailed history (uses AuditHistory model)
export async function saveAuditToHistory(
  userId: string,
  projectId: string,
  auditData: {
    targetType: "code" | "url" | "file";
    targetIdentifier: string;
    complianceScore: number;
    totalViolations: number;
    violationsByCategory: Record<string, number>;
    violations: any[];
    aiSummary: string;
    aiRecommendations: string[];
  }
) {
  try {
    await connectToDB();
    
    await AuditHistory.create({
      userId,
      projectId,
      ...auditData,
    });
    
    return { success: true };
  } catch (error: any) {
    console.error("Failed to save audit history:", error);
    return { success: false, error: error.message };
  }
}