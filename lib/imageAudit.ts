import Anthropic from "@anthropic-ai/sdk";
import { connectToDB } from "@/lib/mongoose";
import RuleModel from "@/models/Rule";
import { buildImageAuditPrompt } from "@/lib/imageAuditPrompt";
import { moderateImage, type ModerationSource } from "@/lib/imageModeration";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Mirror AuditResult / AuditSummary from app/actions/audit.ts so callers are format-agnostic
export interface ImageAuditResult {
  rule: string;
  status: "pass" | "fail" | "within-latitude";
  detail: string;
  suggestion?: string;
  category?: string;
  foundValue?: string;
  deviation?: number;
}

export interface ImageAuditSummary {
  score: number;
  passed: number;
  failed: number;
  total: number;
  results: ImageAuditResult[];
  categories: Record<string, ImageAuditResult[]>;
  latitudeInfo: {
    withinLatitude: number;
    activeContext: null;
    tolerances: Record<string, never>;
  };
  extractedProperties?: {
    colors?: string[];
    fonts?: string[];
    spacing?: string[];
    other?: string[];
  };
  // Set when content moderation blocks the image — caller must not surface `blockReason` to users
  blocked?: boolean;
  blockReason?: string;
  // Set when moderation allows the image but flags it for downstream attention
  flagged?: boolean;
}

export interface ImageAuditInput {
  imageData: string; // base64-encoded
  mimeType: string;
  projectId: string;
  userId: string;
  source?: ModerationSource;
}

interface RawResponse {
  extractedProperties?: {
    colors?: string[];
    fonts?: string[];
    spacing?: string[];
    other?: string[];
  };
  violations?: Array<{
    rule: string;
    category?: string;
    detail: string;
    foundValue?: string;
    suggestion?: string;
    deviation?: number;
  }>;
  passedRules?: Array<{ rule: string; category?: string; detail: string }>;
  withinLatitude?: Array<{ rule: string; category?: string; detail: string }>;
  complianceScore?: number;
}

const SUPPORTED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
]);

const USER_BLOCKED_MESSAGE =
  "This image couldn't be processed. If you think this is an error please contact your design team.";

async function callVision(prompt: string, imageData: string, mimeType: string): Promise<string> {
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1500,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mimeType as "image/png" | "image/jpeg" | "image/gif" | "image/webp",
              data: imageData,
            },
          },
          { type: "text", text: prompt },
        ],
      },
    ],
  });
  const block = response.content.find((b) => b.type === "text");
  return block?.type === "text" ? block.text : "";
}

function parseRaw(text: string): RawResponse {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  return JSON.parse(cleaned);
}

function buildFallback(): ImageAuditSummary {
  return {
    score: 0,
    passed: 0,
    failed: 0,
    total: 0,
    results: [],
    categories: {},
    latitudeInfo: { withinLatitude: 0, activeContext: null, tolerances: {} },
  };
}

export async function auditImage({
  imageData,
  mimeType,
  projectId,
  userId,
  source = "upload",
}: ImageAuditInput): Promise<ImageAuditSummary> {
  if (!SUPPORTED_MIME_TYPES.has(mimeType)) return buildFallback();

  // ── Step 1: Content moderation — always runs before brand audit ──────────────
  const moderation = await moderateImage({ imageData, mimeType, source, userId });

  if (!moderation.approved) {
    return {
      ...buildFallback(),
      blocked: true,
      blockReason: USER_BLOCKED_MESSAGE,
    };
  }

  // ── Step 2: Brand audit ───────────────────────────────────────────────────────
  await connectToDB();
  const rules = await RuleModel.find({ userId, projectId }).lean();

  if (rules.length === 0) {
    return { ...buildFallback(), flagged: moderation.flagged };
  }

  const prompt = buildImageAuditPrompt(rules);

  let raw: RawResponse;
  try {
    raw = parseRaw(await callVision(prompt, imageData, mimeType));
  } catch {
    try {
      const retryPrompt =
        prompt +
        "\n\nCRITICAL: Return ONLY the raw JSON object. No markdown, no code fences, no explanation whatsoever.";
      raw = parseRaw(await callVision(retryPrompt, imageData, mimeType));
    } catch {
      console.error("[imageAudit] parse failed on both attempts — returning fallback");
      return { ...buildFallback(), flagged: moderation.flagged };
    }
  }

  const results: ImageAuditResult[] = [
    ...(raw.violations ?? []).map((v) => ({
      rule: v.rule,
      status: "fail" as const,
      detail: v.detail,
      suggestion: v.suggestion,
      category: v.category,
      foundValue: v.foundValue,
      deviation: v.deviation,
    })),
    ...(raw.passedRules ?? []).map((p) => ({
      rule: p.rule,
      status: "pass" as const,
      detail: p.detail,
      category: p.category,
    })),
    ...(raw.withinLatitude ?? []).map((w) => ({
      rule: w.rule,
      status: "within-latitude" as const,
      detail: w.detail,
      category: w.category,
    })),
  ];

  const failed = results.filter((r) => r.status === "fail").length;
  const passed = results.filter((r) => r.status === "pass").length;
  const latitude = results.filter((r) => r.status === "within-latitude").length;
  const total = results.length;
  const score =
    raw.complianceScore ?? (total > 0 ? Math.round(((passed + latitude) / total) * 100) : 100);

  const categories: Record<string, ImageAuditResult[]> = {};
  for (const r of results) {
    const cat = r.category ?? "Other";
    (categories[cat] ??= []).push(r);
  }

  return {
    score,
    passed,
    failed,
    total,
    results,
    categories,
    latitudeInfo: { withinLatitude: latitude, activeContext: null, tolerances: {} },
    extractedProperties: raw.extractedProperties,
    ...(moderation.flagged ? { flagged: true } : {}),
  };
}
