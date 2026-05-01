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
  foundValue?: string;  // raw hardcoded value, used by classifier
  tokenVar?: string;    // e.g. "--color-accent-50", used by classifier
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

export async function auditCode(code: string, projectId: string, target: string = "Code Sandbox"): Promise<AuditSummary> {
  const userId = await requireAuth();
  await connectToDB();

  const activeRules = await Rule.find({ userId, projectId });
  console.log("[audit] rules found:", activeRules.length);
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
    // Tokens are stored as name="color-accent-50", value="#74C69D"
    const cssVar = `--${rule.name}`;
    const cleanVar = cssVar.toLowerCase();
    const cleanVal = lowerVal.replace(/\s/g, "");

    // Check 1: token CSS variable present in code (e.g. var(--color-accent-50) or --color-accent-50:)
    const usesTokenVar = cleanCode.includes(cleanVar);

    // Check 2: matching Tailwind spacing class
    const tailwindEntry = Object.entries(tailwindSpacingMap).find(([_, px]) => px.toLowerCase() === lowerVal);
    const hasTailwindMatch = !!tailwindEntry && cleanCode.includes(tailwindEntry[0].toLowerCase());

    // Check 3: hardcoded raw value present without using the token
    // Require length >= 4 to avoid matching single px values too broadly
    const hardcodedInCode = cleanVal.length >= 4 && cleanCode.includes(cleanVal);

    if (usesTokenVar || hasTailwindMatch) {
      results.push({
        rule: rule.name,
        status: "pass",
        detail: `Token ${cssVar} in use.`,
        category,
      });
    } else if (hardcodedInCode) {
      results.push({
        rule: rule.name,
        status: "fail",
        detail: `Hardcoded ${rule.value} found — replace with var(${cssVar})`,
        suggestion: `var(${cssVar})`,
        category,
        foundValue: rule.value,
        tokenVar: cssVar,
      });
    }
    // Tokens not referenced in the snippet at all are skipped — not actionable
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

// Resolve a stylesheet href to an absolute URL given the page's base URL
function resolveHref(href: string, baseUrl: string): string | null {
  try {
    if (href.startsWith("http://") || href.startsWith("https://")) return href;
    if (href.startsWith("//")) return `https:${href}`;
    return new URL(href, baseUrl).toString();
  } catch {
    return null;
  }
}

// Parse up to `limit` external stylesheet URLs from HTML
function extractStylesheetUrls(html: string, baseUrl: string, limit = 3): string[] {
  const urls: string[] = [];
  const linkRe = /<link[^>]+>/gi;
  let tag: RegExpExecArray | null;
  while ((tag = linkRe.exec(html)) !== null && urls.length < limit) {
    if (!/rel=["']stylesheet["']/i.test(tag[0])) continue;
    const hrefMatch = tag[0].match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const resolved = resolveHref(hrefMatch[1], baseUrl);
    if (resolved) urls.push(resolved);
  }
  return urls;
}

export async function auditUrl(url: string, projectId: string): Promise<AuditSummary> {
  // 1. Fetch HTML
  const htmlRes = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!htmlRes.ok) throw new Error(`Failed to fetch URL (${htmlRes.status})`);
  const html = await htmlRes.text();

  // 2. Fetch up to 3 external stylesheets in parallel
  const sheetUrls = extractStylesheetUrls(html, url, 3);
  console.log("[audit] stylesheets found:", sheetUrls);

  const cssChunks = await Promise.all(
    sheetUrls.map((sheetUrl) =>
      fetch(sheetUrl, { signal: AbortSignal.timeout(8_000) })
        .then((r) => (r.ok ? r.text() : ""))
        .catch(() => "")
    )
  );

  cssChunks.forEach((chunk) => {
    console.log("[audit] fetched stylesheet length:", chunk.length);
  });

  const css = cssChunks.filter(Boolean).join("\n");
  const code = css ? `${html}\n\n/* --- External stylesheets (${sheetUrls.length}) --- */\n${css}` : html;
  console.log("[audit] total code length:", code.length);

  return auditCode(code, projectId, `URL: ${url}`);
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