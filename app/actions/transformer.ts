"use server";

import Rule from "@/models/Rule";
import mongoose from "mongoose";
import { tailwindSpacingMap } from "@/lib/tailwindMap";

export async function autoFixCode(code: string) {
  if (!code) return { transformedCode: "", fixes: 0 };
  
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI!);
  }

  // Fetch THEIR Truths
  const activeRules = await Rule.find({});
  let transformedCode = code;
  let fixes = 0;

  activeRules.forEach((rule) => {
    const val = (rule.value || "").trim().toLowerCase();
    if (!val) return;

    // We generate the user's intended token based on exactly what they named the rule.
    // e.g., "Brand Primary" -> "brand-primary"
    const userToken = (rule.name || "").toLowerCase().replace(/\s+/g, '-');

    // --- 1. FIX SPACING (e.g., p-[16px] -> p-their-token) ---
    if (rule.category === "Spacing") {
      const twEntry = Object.entries(tailwindSpacingMap).find(
        ([_, pixelVal]) => pixelVal.toLowerCase() === val
      );
      
      if (twEntry) {
        // We use standard tailwind sizing if it maps perfectly, 
        // OR we use their custom token if they defined one.
        const targetClass = rule.property.includes('-') ? rule.property : twEntry[0]; 
        const arbitraryRegex = new RegExp(`([a-z]+)-\\[${val}\\]`, 'gi');
        
        transformedCode = transformedCode.replace(arbitraryRegex, (match, prefix) => {
          fixes++;
          // if targetClass is 'p-4', we replace the whole thing. 
          // If it's just a token like 'brand-sm', we append it to the prefix (e.g., p-brand-sm)
          return targetClass.startsWith(prefix) ? targetClass : `${prefix}-${userToken}`;
        });
      }
    }

    // --- 2. FIX COLORS (e.g., bg-[#ff0000] -> bg-their-token) ---
    if (rule.category === "Color") {
      const escapedVal = val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      
      // Look for arbitrary Tailwind colors e.g., text-[#ff0000]
      const arbitraryColorRegex = new RegExp(`([a-z]+)-\\[${escapedVal}\\]`, 'gi');
      
      transformedCode = transformedCode.replace(arbitraryColorRegex, (match, prefix) => {
        fixes++;
        // Applies THEIR token namespace: e.g., bg-brand-primary
        return `${prefix}-${userToken}`;
      });

      // Fix raw CSS hex replacements (e.g., background-color: #ff0000)
      const rawHexRegex = new RegExp(escapedVal, 'gi');
      if (rule.property.startsWith('--')) { 
        transformedCode = transformedCode.replace(rawHexRegex, () => {
          fixes++;
          // Replaces hex with THEIR exact CSS variable: var(--their-variable)
          return `var(${rule.property})`;
        });
      }
    }
  });

  return { transformedCode, fixes };
}