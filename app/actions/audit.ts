"use server";

import { auth } from "@clerk/nextjs/server";
import Rule from "@/models/Rule";
import AuditLog from "@/models/AuditLog";
import AuditHistory from "@/models/AuditHistory";
import UrlTarget from "@/models/UrlTarget";
import { connectToDB } from "@/lib/mongoose";
import { reconcileScanViolations } from "@/lib/vira/violationEngine";
import { tailwindSpacingMap } from "@/lib/tailwindMap";
import { getActiveTolerance } from "@/lib/getActiveTolerance";
import type { TokenCategory } from "@/lib/inferCategory";
import { getUserPlan } from "@/lib/getUserPlan";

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

// ── Colour helpers ────────────────────────────────────────────────────────────

function parseHex(hex: string): [number, number, number] | null {
  const h = hex.replace(/^#/, "");
  if (h.length !== 6) return null;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
  return [r, g, b];
}

function hexDistance(hex1: string, hex2: string): number {
  const c1 = parseHex(hex1);
  const c2 = parseHex(hex2);
  if (!c1 || !c2) return 100;
  const [r1, g1, b1] = c1;
  const [r2, g2, b2] = c2;
  return Math.sqrt(((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2) / (3 * 255 ** 2)) * 100;
}

function extractHexValues(code: string): string[] {
  return [...new Set(code.match(/#[0-9a-f]{6}/gi) ?? [])];
}

// ── Numeric helpers ───────────────────────────────────────────────────────────

function parseUnitValue(value: string): { num: number; unit: string } | null {
  const m = value.match(/^([0-9]+(?:\.[0-9]+)?)(px|rem|em|%)$/i);
  if (!m) return null;
  return { num: parseFloat(m[1]), unit: m[2].toLowerCase() };
}

function extractNumericsByUnit(code: string, unit: string): number[] {
  const re = new RegExp(`([0-9]+(?:\\.[0-9]+)?)${unit}`, "gi");
  const found = new Set<number>();
  let m;
  while ((m = re.exec(code)) !== null) {
    found.add(parseFloat(m[1]));
  }
  return [...found];
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface AuditResult {
  rule: string;
  status: "pass" | "fail" | "within-latitude";
  detail: string;
  suggestion?: string;
  category?: string;
  foundValue?: string;
  tokenVar?: string;
  deviation?: number;   // % deviation (colour distance or numeric %)
}

interface LatitudeInfo {
  withinLatitude: number;
  activeContext: string | null;
  tolerances: Record<string, number>;
}

interface AuditSummary {
  score: number;
  passed: number;
  failed: number;
  total: number;
  results: AuditResult[];
  categories: Record<string, AuditResult[]>;
  auditHistoryId?: string;
  latitudeInfo: LatitudeInfo;
}

async function requireAuth() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  return userId;
}

export async function runAuditInternal(
  code: string,
  projectId: string,
  userId: string,
  target: string = "Code Sandbox",
  urlId?: string,
  source?: "watch" | "counsel" | "manual"
): Promise<AuditSummary> {
  await connectToDB();

  const [activeRules, { tolerances: activeTolerance, activeContextName }] = await Promise.all([
    Rule.find({ userId, projectId }),
    getActiveTolerance(projectId, userId),
  ]);

  console.log("[audit] rules found:", activeRules.length);
  const results: AuditResult[] = [];
  const cleanCode = (code || "").toLowerCase().replace(/\s/g, "");

  activeRules.forEach((rule) => {
    const lowerVal = (rule.value || "").toLowerCase();
    const category = normaliseCategory(rule.category || "Other");

    // ── ASSET AUDIT ───────────────────────────────────────────────────────────
    if (rule.category === "Asset") {
      const imgRegex = /<img\s+[^>]*>/gi;
      const matches = code.match(imgRegex) || [];
      const targetImg = matches.find((img) =>
        img.toLowerCase().includes(rule.name.toLowerCase()) ||
        img.toLowerCase().includes("logo")
      );

      if (targetImg) {
        const attrRegex = new RegExp(`${rule.property}="([^"]*)"`, "i");
        const attrMatch = targetImg.match(attrRegex);
        const actualValue = attrMatch ? attrMatch[1] : null;

        if (actualValue?.toLowerCase().includes(lowerVal)) {
          results.push({ rule: rule.name, status: "pass", detail: `Confirmed: ${rule.property} matches brand truth.`, category });
        } else {
          results.push({
            rule: rule.name, status: "fail",
            detail: `Asset Drift: Expected ${rule.property} to contain "${rule.value}".`,
            suggestion: `<img ${rule.property}="${rule.value}" ... />`, category,
          });
        }
      } else {
        results.push({ rule: rule.name, status: "fail", detail: `Asset "${rule.name}" not found in snippet.`, category });
      }
      return;
    }

    // ── CSS & TAILWIND AUDIT ──────────────────────────────────────────────────
    const cssVar = `--${rule.name}`;
    const cleanVar = cssVar.toLowerCase();
    const cleanVal = lowerVal.replace(/\s/g, "");

    const usesTokenVar = cleanCode.includes(cleanVar);
    const tailwindEntry = Object.entries(tailwindSpacingMap).find(([_, px]) => px.toLowerCase() === lowerVal);
    const hasTailwindMatch = !!tailwindEntry && cleanCode.includes(tailwindEntry[0].toLowerCase());
    const hardcodedInCode = cleanVal.length >= 4 && cleanCode.includes(cleanVal);

    // Token var or Tailwind class → always passes regardless of layer
    if (usesTokenVar || hasTailwindMatch) {
      results.push({ rule: rule.name, status: "pass", detail: `Token ${cssVar} in use.`, category });
      return;
    }

    const ruleLayer: number = rule.layer ?? 2;
    const effectiveTolerance: number =
      rule.tolerance !== null && rule.tolerance !== undefined
        ? rule.tolerance
        : (activeTolerance[category] ?? 0);

    const useProximity = ruleLayer > 1 && effectiveTolerance > 0;
    const layer1Suffix = ruleLayer === 1 ? " [Core token — no tolerance applied]" : "";

    // ── COLOUR PROXIMITY ─────────────────────────────────────────────────────
    if (category === "Colors" && useProximity) {
      const hexesInCode = extractHexValues(code);

      if (hexesInCode.length === 0) {
        // Fall back silently to exact match
        if (hardcodedInCode) {
          results.push({
            rule: rule.name, status: "fail",
            detail: `Hardcoded ${rule.value} found — replace with var(${cssVar})`,
            suggestion: `var(${cssVar})`, category, foundValue: rule.value, tokenVar: cssVar,
          });
        }
        return;
      }

      // Find the hex closest to the token value, within a 40% practical max
      let closestDist = 101;
      let closestHex = "";
      for (const hex of hexesInCode) {
        const d = hexDistance(rule.value, hex);
        if (d < closestDist) { closestDist = d; closestHex = hex; }
      }

      if (closestDist > 40) {
        // No related hex found — no result for this rule
        return;
      }

      if (closestDist === 0) {
        results.push({ rule: rule.name, status: "pass", detail: `Token ${cssVar} value in use.`, category });
      } else if (closestDist <= effectiveTolerance) {
        results.push({
          rule: rule.name, status: "within-latitude",
          detail: `${closestHex} is ${closestDist.toFixed(1)}% from ${rule.value} — within ${effectiveTolerance}% latitude`,
          category, deviation: closestDist,
        });
      } else {
        results.push({
          rule: rule.name, status: "fail",
          detail: `Colour drift: ${closestHex} is ${closestDist.toFixed(1)}% from token ${cssVar} (${rule.value}) — tolerance: ${effectiveTolerance}%`,
          suggestion: `var(${cssVar})`, category, foundValue: closestHex, tokenVar: cssVar, deviation: closestDist,
        });
      }
      return;
    }

    // ── NUMERIC PROXIMITY (Size, Spacing, Radius) ─────────────────────────────
    if ((category === "Size" || category === "Spacing" || category === "Radius") && useProximity) {
      const parsed = parseUnitValue(rule.value);

      if (!parsed) {
        if (hardcodedInCode) {
          results.push({
            rule: rule.name, status: "fail",
            detail: `Hardcoded ${rule.value} found — replace with var(${cssVar})${layer1Suffix}`,
            suggestion: `var(${cssVar})`, category, foundValue: rule.value, tokenVar: cssVar,
          });
        }
        return;
      }

      const { num: expected, unit } = parsed;
      const foundNums = extractNumericsByUnit(code, unit);

      if (foundNums.length === 0) {
        if (hardcodedInCode) {
          results.push({
            rule: rule.name, status: "fail",
            detail: `Hardcoded ${rule.value} found — replace with var(${cssVar})`,
            suggestion: `var(${cssVar})`, category, foundValue: rule.value, tokenVar: cssVar,
          });
        }
        return;
      }

      // Find closest numeric value, within 50% practical max
      let closestDev = 101;
      let closestNum = -1;
      for (const n of foundNums) {
        const dev = expected > 0
          ? (Math.abs(n - expected) / expected) * 100
          : n === 0 ? 0 : 100;
        if (dev < closestDev) { closestDev = dev; closestNum = n; }
      }

      if (closestDev > 50) {
        return; // No related value found
      }

      if (closestDev === 0) {
        results.push({ rule: rule.name, status: "pass", detail: `Token ${cssVar} value in use.`, category });
      } else if (closestDev <= effectiveTolerance) {
        results.push({
          rule: rule.name, status: "within-latitude",
          detail: `${closestNum}${unit} is ${closestDev.toFixed(1)}% from ${rule.value} — within ${effectiveTolerance}% latitude`,
          category, deviation: closestDev,
        });
      } else {
        results.push({
          rule: rule.name, status: "fail",
          detail: `Found ${closestNum}${unit}, expected ${expected}${unit} (${closestDev.toFixed(1)}% deviation, tolerance: ${effectiveTolerance}%)`,
          suggestion: `var(${cssVar})`, category, foundValue: `${closestNum}${unit}`, tokenVar: cssVar, deviation: closestDev,
        });
      }
      return;
    }

    // ── DEFAULT EXACT MATCH (Typography, Other, Layer 1, zero tolerance) ──────
    if (hardcodedInCode) {
      const detail = `Hardcoded ${rule.value} found — replace with var(${cssVar})${layer1Suffix}`;
      results.push({
        rule: rule.name, status: "fail",
        detail,
        suggestion: `var(${cssVar})`, category, foundValue: rule.value, tokenVar: cssVar,
      });
    }
  });

  // ── SUMMARY ───────────────────────────────────────────────────────────────
  const passed = results.filter((r) => r.status === "pass").length;
  const failed = results.filter((r) => r.status === "fail").length;
  const withinLatitude = results.filter((r) => r.status === "within-latitude").length;
  const total = passed + failed; // within-latitude not counted as failures

  const score = total > 0 ? Math.round((passed / total) * 100) : 0;

  const groupedCategories = results.reduce((acc: Record<string, AuditResult[]>, res) => {
    const cat = normaliseCategory(res.category || "Other");
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(res);
    return acc;
  }, {});

  try {
    await AuditLog.create({
      userId,
      projectId,
      ...(urlId ? { urlId } : {}),
      target,
      score,
      passed,
      failed
    });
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
    const histResult = await saveAuditToHistory(userId, projectId, urlId, {
      targetType,
      targetIdentifier,
      complianceScore: score,
      totalViolations: failed,
      violationsByCategory,
      tolerancesAtScan: activeTolerance,
      violations: results
        .filter((r) => r.status === "fail")
        .map((r) => ({
          rule: r.rule,
          category: normaliseCategory(r.category || "Other"),
          severity: "medium" as const,
          message: r.detail,
          suggestion: r.suggestion,
          deviation: r.deviation ?? null,
          foundValue: r.foundValue ?? null,
        })),
      aiSummary: "",
      aiRecommendations: [],
    }, source);
    auditHistoryId = histResult.id;
  } catch (e) {
    console.error("Failed to save audit history", e);
  }

  return {
    score, passed, failed, total, results, categories: groupedCategories, auditHistoryId,
    latitudeInfo: { withinLatitude, activeContext: activeContextName, tolerances: activeTolerance },
  };
}

export async function auditCode(
  code: string,
  projectId: string,
  target: string = "Code Sandbox",
  source?: "watch" | "counsel" | "manual"
): Promise<AuditSummary> {
  const userId = await requireAuth();
  return runAuditInternal(code, projectId, userId, target, undefined, source);
}

function resolveHref(href: string, baseUrl: string): string | null {
  try {
    if (href.startsWith("http://") || href.startsWith("https://")) return href;
    if (href.startsWith("//")) return `https:${href}`;
    return new URL(href, baseUrl).toString();
  } catch {
    return null;
  }
}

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

export async function fetchAndAuditUrl(url: string, projectId: string, userId: string, urlId?: string, source?: "watch" | "counsel" | "manual"): Promise<AuditSummary> {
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

  return runAuditInternal(code, projectId, userId, `URL: ${url}`, urlId, source);
}

export async function auditUrl(url: string, projectId: string, source?: "watch" | "counsel" | "manual"): Promise<AuditSummary> {
  const userId = await requireAuth();
  await connectToDB();

  const trimmed = url.trim();
  let urlId: string | undefined;

  if (source !== "counsel") {
    let urlTarget = await UrlTarget.findOne({ projectId, url: trimmed, removedAt: null });
    if (!urlTarget) {
      urlTarget = await UrlTarget.create({
        userId,
        projectId,
        url: trimmed,
        label: "",
        addedAt: new Date(),
        removedAt: null,
      });
    }
    urlId = urlTarget._id.toString();
  }

  const result = await fetchAndAuditUrl(trimmed, projectId, userId, urlId, source);

  if (urlId) {
    await UrlTarget.updateOne({ _id: urlId }, { $set: { lastScannedAt: new Date() } });
  }

  return result;
}

export async function getDetailedAuditHistory(
  userId: string,
  projectId?: string,
  limit = 50,
  urlId?: string,
  sources?: string[],
  dateRange?: "24h" | "7d" | "30d"
) {
  try {
    await connectToDB();
    const { limits } = await getUserPlan(userId);
    const cutoffDate = limits.auditHistoryDays
      ? new Date(Date.now() - limits.auditHistoryDays * 24 * 60 * 60 * 1000)
      : null;
    const query: any = { userId };
    if (projectId) query.projectId = projectId;
    if (urlId) query.urlId = urlId;

    if (sources && sources.length > 0) {
      const known = sources.filter(s => s !== "unknown");
      const includeUnknown = sources.includes("unknown");
      if (known.length > 0 && includeUnknown) {
        query.$or = [{ source: { $in: known } }, { source: { $exists: false } }];
      } else if (known.length > 0) {
        query.source = { $in: known };
      } else {
        query.source = { $exists: false };
      }
    }

    let effectiveStart = cutoffDate;
    if (dateRange) {
      const ms = dateRange === "24h" ? 86_400_000
               : dateRange === "7d"  ? 604_800_000
               :                       2_592_000_000;
      const rangeStart = new Date(Date.now() - ms);
      effectiveStart = cutoffDate && cutoffDate > rangeStart ? cutoffDate : rangeStart;
    }
    const dateFilter = effectiveStart ? { createdAt: { $gte: effectiveStart } } : {};
    const history = await AuditHistory.find({ ...query, ...dateFilter })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return JSON.parse(JSON.stringify(history));
  } catch (error: any) {
    console.error("Failed to fetch audit history:", error);
    return [];
  }
}

export async function saveAuditToHistory(
  userId: string,
  projectId: string | undefined,
  urlId: string | undefined,
  auditData: {
    targetType: "code" | "url" | "file";
    targetIdentifier: string;
    complianceScore: number;
    totalViolations: number;
    violationsByCategory: Record<string, number>;
    tolerancesAtScan?: Record<string, number>;
    violations: any[];
    aiSummary: string;
    aiRecommendations: string[];
  },
  source?: "watch" | "counsel" | "manual"
): Promise<{ success: boolean; id?: string }> {
  try {
    await connectToDB();
    const doc = await AuditHistory.create({
      userId,
      ...(projectId ? { projectId } : {}),
      ...(urlId ? { urlId } : {}),
      ...auditData,
      ...(source ? { source } : {}),
    });

    // Pass 1: reconcile into the durable Violation collection. Violations are not
    // classified yet (no confidence/fixType) — that arrives in Pass 2. Resolution
    // sweep only for stable URL surfaces. Never break the scan save on failure.
    try {
      await reconcileScanViolations({
        userId,
        projectId,
        urlId,
        targetType: auditData.targetType,
        targetIdentifier: auditData.targetIdentifier,
        scanId: doc._id.toString(),
        scanViolations: auditData.violations,
        runResolutionSweep: Boolean(urlId),
      });
    } catch (e) {
      console.error("Violation reconcile (pass 1) failed:", e);
    }

    return { success: true, id: doc._id.toString() };
  } catch (error: any) {
    console.error("Failed to save audit history:", error);
    return { success: false };
  }
}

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

    // Pass 2: sync the now-classified descriptors (confidence/fixType/severity)
    // into the Violation collection. Same scanId → idempotent (no double-count,
    // no resolution sweep). This is what unlocks auto-suggest eligibility.
    try {
      await reconcileScanViolations({
        userId: doc.userId,
        projectId: doc.projectId?.toString(),
        urlId: doc.urlId?.toString(),
        targetType: doc.targetType,
        targetIdentifier: doc.targetIdentifier,
        scanId: doc._id.toString(),
        scanViolations: doc.violations,
        runResolutionSweep: false,
      });
    } catch (e) {
      console.error("Violation classify-sync (pass 2) failed:", e);
    }
  } catch (e) {
    console.error("Failed to patch audit violation classifications:", e);
  }
}
