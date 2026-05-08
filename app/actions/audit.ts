"use server";

import { auth } from "@clerk/nextjs/server";
import Rule from "@/models/Rule";
import AuditLog from "@/models/AuditLog";
import AuditHistory from "@/models/AuditHistory";
import { connectToDB } from "@/lib/mongoose";
import { tailwindSpacingMap } from "@/lib/tailwindMap";
import type { TokenCategory } from "@/lib/inferCategory";

function normaliseCategory(cat: string): TokenCategory {
  const legacyMap: Record<string, TokenCategory> = {
    Layout: "Spacing",
    Components: "Other",
    Accessibility: "Other",
    Performance: "Other",
    General: "Other",
  };
  return (legacyMap[cat] ?? cat) as TokenCategory;
}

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
  auditHistoryId?: string;
}

async function requireAuth() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  return userId;
}

export async function runAuditInternal(code: string, projectId: string, userId: string, target: string = "Code Sandbox"): Promise<AuditSummary> {
  await connectToDB();

  const activeRules = await Rule.find({ userId, projectId });
  console.log("[audit] rules found:", activeRules.length);
  const results: AuditResult[] = [];
  const cleanCode = (code || "").toLowerCase().replace(/\s/g, "");

  activeRules.forEach((rule) => {
    const lowerVal = (rule.value || "").toLowerCase();
    const category = normaliseCategory(rule.category || "Other");

    // --- 1. ASSET AUDIT ---
    if (rule.category === "Asset") {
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
    const cssVar = `--${rule.name}`;
    const cleanVar = cssVar.toLowerCase();
    const cleanVal = lowerVal.replace(/\s/g, "");

    const usesTokenVar = cleanCode.includes(cleanVar);
    const tailwindEntry = Object.entries(tailwindSpacingMap).find(([_, px]) => px.toLowerCase() === lowerVal);
    const hasTailwindMatch = !!tailwindEntry && cleanCode.includes(tailwindEntry[0].toLowerCase());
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
  });

  // --- 3. FINAL SUMMARY ---
  const passed = results.filter(r => r.status === "pass").length;
  const failed = results.filter(r => r.status === "fail").length;
  const total = results.length;
  const score = total > 0 ? Math.round((passed / total) * 100) : 0;

  const groupedCategories = results.reduce((acc: Record<string, AuditResult[]>, res) => {
    const cat = normaliseCategory(res.category || "Other");
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(res);
    return acc;
  }, {});

  try {
    await AuditLog.create({ userId, target, score, passed, failed });
  } catch (e) {
    console.error("Failed to save Audit Log", e);
  }

  const violationsByCategory = results
    .filter((r) => r.status === "fail")
    .reduce((acc: Record<string, number>, r) => {
      const cat = normaliseCategory(r.category || "Other");
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

  const isUrl = target.startsWith("URL:") || target.startsWith("http");
  const targetType: "code" | "url" = isUrl ? "url" : "code";
  const targetIdentifier = isUrl ? target.replace(/^URL:\s*/, "") : target;

  let auditHistoryId: string | undefined;
  try {
    const histResult = await saveAuditToHistory(userId, projectId, {
      targetType,
      targetIdentifier,
      complianceScore: score,
      totalViolations: failed,
      violationsByCategory,
      violations: results
        .filter((r) => r.status === "fail")
        .map((r) => ({
          rule: r.rule,
          category: normaliseCategory(r.category || "Other"),
          severity: "medium" as const,
          message: r.detail,
          suggestion: r.suggestion,
        })),
      aiSummary: "",
      aiRecommendations: [],
    });
    auditHistoryId = histResult.id;
  } catch (e) {
    console.error("Failed to save audit history", e);
  }

  return { score, passed, failed, total, results, categories: groupedCategories, auditHistoryId };
}

export async function auditCode(code: string, projectId: string, target: string = "Code Sandbox"): Promise<AuditSummary> {
  const userId = await requireAuth();
  return runAuditInternal(code, projectId, userId, target);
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

export async function fetchAndAuditUrl(url: string, projectId: string, userId: string): Promise<AuditSummary> {
  const htmlRes = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!htmlRes.ok) throw new Error(`Failed to fetch URL (${htmlRes.status})`);
  const html = await htmlRes.text();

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

  return runAuditInternal(code, projectId, userId, `URL: ${url}`);
}

export async function auditUrl(url: string, projectId: string): Promise<AuditSummary> {
  const userId = await requireAuth();
  return fetchAndAuditUrl(url, projectId, userId);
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
  projectId: string | undefined,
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
): Promise<{ success: boolean; id?: string }> {
  try {
    await connectToDB();

    const doc = await AuditHistory.create({
      userId,
      ...(projectId ? { projectId } : {}),
      ...auditData,
    });

    return { success: true, id: doc._id.toString() };
  } catch (error: any) {
    console.error("Failed to save audit history:", error);
    return { success: false };
  }
}

// Patch violation confidence + fixType after classifier runs
export async function patchAuditViolationClassifications(
  auditHistoryId: string,
  classifications: Array<{ name: string; confidence: number; fixType: string }>
): Promise<void> {
  try {
    await connectToDB();
    const doc = await AuditHistory.findById(auditHistoryId);
    if (!doc) return;

    for (const v of doc.violations) {
      const cls = classifications.find((c) => c.name === v.rule);
      if (cls) {
        // reasoning intentionally excluded from persistence —
        // free-text classifier output may contain reflected
        // customer CSS content. Display only, not stored.
        v.confidence = cls.confidence;
        v.fixType = cls.fixType;
        v.severity =
          cls.confidence >= 0.8 ? "high" : cls.confidence >= 0.5 ? "medium" : "low";
      }
    }

    await doc.save();
  } catch (e) {
    console.error("Failed to patch audit violation classifications:", e);
  }
}