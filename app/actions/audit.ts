"use server";

import { auth } from "@clerk/nextjs/server";
import Rule from "@/models/Rule";
import AuditLog from "@/models/AuditLog";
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

export async function auditCode(code: string, target: string = "Code Sandbox"): Promise<AuditSummary> {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  const activeRules = await Rule.find({});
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

  try {
    await AuditLog.create({ 
      target, 
      score, 
      passed, 
      failed 
    });
  } catch (e) {
    console.error("Failed to save Audit History", e);
  }

  return { score, passed, failed, total, results, categories: groupedCategories };
}

// --- NEW DATA VISUALIZATION ACTION ---
export async function getAuditHistory() {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }
  
  const logs = await AuditLog.find({}).sort({ timestamp: -1 }).limit(15);
  
  return logs.reverse().map((log) => ({
    id: log._id.toString(),
    score: log.score,
    target: log.target || "System",
    passed: log.passed,
    failed: log.failed,
    date: new Date(log.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })
  }));
}

async function requireAuth() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  return userId;
}

export async function auditCode(code: string, target: string = "Code Sandbox"): Promise<AuditSummary> {
  const userId = await requireAuth();
  await connectToDB();

  const activeRules = await Rule.find({ userId }); // ← Filter by user
  const results: AuditResult[] = [];
  const cleanCode = (code || "").toLowerCase().replace(/\s/g, "");

  // ... keep all the existing audit logic exactly as-is ...

  try {
    await AuditLog.create({ 
      userId,  // ← Add userId
      target, 
      score, 
      passed, 
      failed 
    });
  } catch (e) {
    console.error("Failed to save Audit History", e);
  }

  return { score, passed, failed, total, results, categories: groupedCategories };
}

export async function getAuditHistory() {
  const userId = await requireAuth();
  await connectToDB();
  
  const logs = await AuditLog.find({ userId }).sort({ timestamp: -1 }).limit(15); // ← Filter by user
  
  return logs.reverse().map((log) => ({
    id: log._id.toString(),
    score: log.score,
    target: log.target || "System",
    passed: log.passed,
    failed: log.failed,
    date: new Date(log.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })
  }));
}