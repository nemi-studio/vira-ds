"use server";
import Rule from "@/models/Rule";
import mongoose from "mongoose";
import { tailwindSpacingMap } from "@/lib/tailwindMap";
import AuditLog from "@/models/AuditLog"; // Updated to the new AuditLog model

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

// Added the optional "target" parameter so the database knows what was audited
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

    // --- 1. ASSET AUDIT (Regex based) ---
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

    // --- 2. CSS & TAILWIND AUDIT (String based) ---
    const cleanProp = lowerProp.replace(/\s/g, "");
    const cleanVal = lowerVal.replace(/\s/g, "");
    
    // Check Direct CSS
    let hasCorrectValue = cleanCode.includes(cleanProp) && cleanCode.includes(cleanVal);

    // Check Tailwind Translation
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

  // --- 3. FINAL SUMMARY & GROUPING ---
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

  // --- NEW: SAVE EVERY AUDIT TO DATABASE ---
  try {
    await AuditLog.create({ 
      target, // Logs whether this was a Sandbox run or a specific URL
      score, 
      passed, 
      failed 
    });
  } catch (e) {
    console.error("Failed to save Audit History", e);
  }

  return { score, passed, failed, total, results, categories: groupedCategories };
}