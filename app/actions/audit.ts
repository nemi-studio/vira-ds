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

    // --- ASSET CHECKING LOGIC (Server-Side Friendly) ---
    if (rule.category === "Asset") {
      // Simple regex to find img tags and extract attributes
      const imgRegex = /<img\s+[^>]*>/gi;
      const matches = code.match(imgRegex) || [];
      
      // Find the image that likely matches the rule name (e.g. "Logo")
      const targetImg = matches.find(img => 
        img.toLowerCase().includes(rule.name.toLowerCase()) || 
        img.toLowerCase().includes("logo") // Fallback hint
      );

      if (targetImg) {
        // Extract the specific attribute (src, alt, etc.)
        const attrRegex = new RegExp(`${rule.property}="([^"]*)"`, "i");
        const attrMatch = targetImg.match(attrRegex);
        const actualValue = attrMatch ? attrMatch[1] : null;

        const isMatch = actualValue?.toLowerCase().includes(lowerVal);

        if (isMatch) {
          results.push({
            rule: rule.name,
            status: "pass",
            detail: `Confirmed: ${rule.property} matches brand truth.`
          });
        } else {
          results.push({
            rule: rule.name,
            status: "fail",
            detail: `Asset Drift: Expected ${rule.property} to contain "${rule.value}", but found "${actualValue || 'nothing'}".`,
            suggestion: `Update ${rule.property} to: ${rule.value}`
          });
        }
      } else {
        results.push({
          rule: rule.name,
          status: "fail",
          detail: `Asset "${rule.name}" not detected in this snippet.`
        });
      }
      return; 
    }

    // --- CSS / TAILWIND LOGIC ---
    // 1. Direct check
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
      if (hasTailwindMatch) hasCorrectValue = true;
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
      const tailwindFix = Object.entries(tailwindSpacingMap).find(([_, pixelVal]) => pixelVal.toLowerCase() === lowerVal);
      fix = tailwindFix ? tailwindFix[0] : `${rule.property}: ${rule.value};`;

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

  const passed = results.filter(r => r.status === "pass").length;
  const failed = results.filter(r => r.status === "fail").length;
  const total = results.length;
  const score = total > 0 ? Math.round((passed / total) * 100) : 0;

  // Save for historical tracking BEFORE returning
  if (code.includes("http") || code.length > 100) {
    try {
      await Audit.create({ score, passed, failed, results });
    } catch (e) {
      console.error("History log failed", e);
    }
  }

  return { score, passed, failed, total, results };
}