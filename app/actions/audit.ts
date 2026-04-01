"use server";
import Rule from "@/models/Rule";
import mongoose from "mongoose";
import { tailwindSpacingMap } from "@/lib/tailwindMap";
import Audit from "@/models/Audit";

interface AuditResult {
  rule: string;
  status: "pass" | "fail";
  detail: string;
  suggestion?: string;
}

interface AuditSummary {
  score: number;
  passed: number;
  failed: number;
  total: number;
  results: AuditResult[];
}

export async function auditCode(code: string): Promise<AuditSummary> {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  const activeRules = await Rule.find({});
  const results: AuditResult[] = [];
  const cleanCode = (code || "").toLowerCase().replace(/\s/g, "");

  activeRules.forEach((rule) => {
    const lowerProp = (rule.property || "").toLowerCase();
    const lowerVal = (rule.value || "").toLowerCase();

    // 1. Direct check using "Cleaned" code
    const cleanProp = lowerProp.replace(/\s/g, "");
    const cleanVal = lowerVal.replace(/\s/g, "");
    let hasCorrectValue = cleanCode.includes(cleanProp) && cleanCode.includes(cleanVal);
    
    // 2. Smart Tailwind Check
    let hasTailwindMatch = false;
    if (!hasCorrectValue) {
      hasTailwindMatch = Object.entries(tailwindSpacingMap).some(([twClass, pixelVal]) => {
        const containsClass = cleanCode.includes(twClass.toLowerCase());
        const matchesValue = pixelVal.toLowerCase() === lowerVal;
        return containsClass && matchesValue;
      });

      if (hasTailwindMatch) {
        hasCorrectValue = true;
      }
    }

    // 3. Determine if the property exists
    const hasPropertyInCode = cleanCode.includes(lowerProp);
    const anyTailwindInCode = Object.keys(tailwindSpacingMap).some(tw => cleanCode.includes(tw.toLowerCase()));
    const propertySatisfied = hasPropertyInCode || anyTailwindInCode;

    if (propertySatisfied && hasCorrectValue) {
      results.push({
        rule: rule.name,
        status: "pass",
        detail: `Verified: Standard met via ${hasTailwindMatch ? 'Tailwind translation' : 'Direct CSS'}.`
      });
    } else if (propertySatisfied && !hasCorrectValue) {
      let fix = "";
      const tailwindFix = Object.entries(tailwindSpacingMap).find(
        ([_, pixelVal]) => pixelVal.toLowerCase() === lowerVal
      );

      if (tailwindFix) {
        fix = tailwindFix[0];
      } else {
        fix = `${rule.property}: ${rule.value};`;
      }

      results.push({
        rule: rule.name,
        status: "fail",
        detail: `Drift: Expected ${rule.value} for ${rule.property}.`,
        suggestion: fix
      });
    } else {
      results.push({
        rule: rule.name,
        status: "fail",
        detail: `${rule.property} spec not found in this snippet.`
      });
    }
  });

  // --- CALCULATIONS HAPPEN HERE (After the loop) ---
  const passed = results.filter(r => r.status === "pass").length;
  const failed = results.filter(r => r.status === "fail").length;
  const total = results.length;
  const score = total > 0 ? Math.round((passed / total) * 100) : 0;

  return {
    score,
    passed,
    failed,
    total,
    results
  };
  // Audit for historical tracking
  if (code.includes("http")) { // Only save if it's likely a URL scan
  await Audit.create({
    score,
    passed,
    failed,
    results
  });
}
}