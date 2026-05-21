import Anthropic from "@anthropic-ai/sdk";
import { connectToDB } from "@/lib/mongoose";
import RuleModel from "@/models/Rule";
import CompositionRuleModel from "@/models/CompositionRule";
import BrandPersonalityProfileModel from "@/models/BrandPersonalityProfile";
import TokenRelationshipModel from "@/models/TokenRelationship";
import { buildImageAuditPrompt } from "@/lib/imageAuditPrompt";
import { moderateImage, type ModerationSource } from "@/lib/imageModeration";
import type {
  ExtendedAuditResult,
  TokenViolation,
  CompositionalViolation,
  GestaltObservation,
} from "@/types/audit";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export interface ImageAuditInput {
  imageData: string; // base64-encoded
  mimeType: string;
  projectId: string;
  userId: string;
  source?: ModerationSource;
  channelContext?: string;
}

// ── Raw response shape returned by the vision model ──────────────────────────

interface RawViolation {
  rule?: string;
  category?: string;
  found?: string;
  expected?: string;
  severity?: string;
  description?: string;
}

interface RawCompViolation {
  ruleName?: string;
  type?: string;
  description?: string;
  severity?: string;
  found?: string;
  expected?: string;
}

interface RawGestaltObs {
  dimension?: string;
  observedPosition?: number;
  brandPosition?: number;
  description?: string;
  severity?: string;
}

interface RawResponse {
  extractedProperties?: {
    colors?: string[];
    fontSizes?: number[];
    fontFamilies?: string[];
    fontWeights?: string[];
    estimatedNegativeSpaceRatio?: number;
    dominantElements?: string[];
  };
  tokenViolations?: RawViolation[];
  compositionalViolations?: RawCompViolation[];
  gestaltObservations?: RawGestaltObs[];
  passedRules?: string[];
  scoreBreakdown?: {
    token?: number;
    compositional?: number;
    gestalt?: number;
  };
  complianceScore?: number;
  summary?: string;
  withinLatitude?: boolean;
}

// ── Lean model shapes ─────────────────────────────────────────────────────────

interface LeanTokenRule {
  name: string;
  value: string;
  category?: string;
  properties?: { key: string; value: string }[];
  tolerance?: number | null;
  usage?: {
    appliesTo?: string[];
    neverUse?: string[];
    dominanceLimit?: number;
  };
}

interface LeanCompositionRule {
  _id: unknown;
  name: string;
  description?: string;
  type: string;
  checkMethod: string;
  severity: "error" | "warning";
  parameters?: {
    threshold?: number;
    element?: string;
    condition?: string;
    minimumClearSpace?: string;
    permittedPairings?: string[][];
    dominanceLimit?: number;
  };
}

interface LeanBrandProfile {
  _id: unknown;
  dimensions: Array<{
    axis: string;
    leftPole: string;
    rightPole: string;
    brandPosition: number;
    tolerance: number;
  }>;
  visualLanguage: {
    descriptors: string[];
    antiDescriptors: string[];
  };
  channelTones: Array<{
    channel: string;
    permittedTone: string[];
    prohibitedTone: string[];
  }>;
}

// ─────────────────────────────────────────────────────────────────────────────

const SUPPORTED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
]);

const USER_BLOCKED_MESSAGE =
  "This image couldn't be processed. If you think this is an error please contact your design team.";

async function callVision(
  prompt: string,
  imageData: string,
  mimeType: string
): Promise<string> {
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 3000,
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
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

function buildFallback(summary?: string): ExtendedAuditResult {
  return {
    violations: [],
    complianceScore: 0,
    passedRules: [],
    compositionalViolations: [],
    gestaltObservations: [],
    scoreBreakdown: { token: 0, compositional: 100, gestalt: 100 },
    summary: summary ?? "Brand audit could not be completed. Please try again.",
    withinLatitude: false,
  };
}

function mapTokenViolation(v: RawViolation): TokenViolation {
  return {
    rule: v.rule ?? "Unknown rule",
    status: v.severity === "error" ? "fail" : "within-latitude",
    detail: v.description ?? v.found ?? "",
    foundValue: v.found,
    category: v.category,
  };
}

function mapCompViolation(v: RawCompViolation): CompositionalViolation {
  const validTypes = new Set([
    "hierarchy",
    "spacing",
    "density",
    "element_usage",
    "typography_pairing",
  ]);
  const type = validTypes.has(v.type ?? "")
    ? (v.type as CompositionalViolation["type"])
    : "hierarchy";
  return {
    ruleName: v.ruleName ?? "Unknown rule",
    type,
    description: v.description ?? v.found ?? "",
    severity: v.severity === "error" ? "error" : "warning",
    found: v.found,
    expected: v.expected,
  };
}

function mapGestaltObs(o: RawGestaltObs): GestaltObservation {
  return {
    dimension: o.dimension,
    observedPosition: o.observedPosition,
    brandPosition: o.brandPosition,
    description: o.description ?? "",
    severity: "observation",
  };
}

export async function auditImage({
  imageData,
  mimeType,
  projectId,
  userId,
  source = "upload",
  channelContext = "general",
}: ImageAuditInput): Promise<ExtendedAuditResult> {
  if (!SUPPORTED_MIME_TYPES.has(mimeType)) return buildFallback();

  // ── Step 1: Content moderation — always runs before brand audit ──────────
  const moderation = await moderateImage({ imageData, mimeType, source, userId });

  if (!moderation.approved) {
    return {
      ...buildFallback(),
      blocked: true,
      blockReason: USER_BLOCKED_MESSAGE,
    };
  }

  // ── Step 2: Load all three layers of brand data ───────────────────────────
  await connectToDB();

  const [tokenRules, compositionRules, brandProfile, tokenRelationships] = await Promise.all([
    RuleModel.find({ userId, projectId }).lean() as Promise<LeanTokenRule[]>,
    CompositionRuleModel.find({ projectId, active: true }).lean() as Promise<LeanCompositionRule[]>,
    BrandPersonalityProfileModel.findOne({ projectId }).lean() as Promise<LeanBrandProfile | null>,
    TokenRelationshipModel.find({ userId, projectId })
      .populate("sourceTokenId", "name")
      .populate("targetTokenId", "name")
      .lean() as Promise<Array<{ sourceTokenId: { name: string } | null; targetTokenId: { name: string } | null; relationshipType: string }>>,
  ]);

  if (tokenRules.length === 0 && compositionRules.length === 0 && !brandProfile) {
    return {
      ...buildFallback("No brand rules configured for this project."),
      ...(moderation.flagged ? { flagged: true } : {}),
      complianceScore: 100,
      withinLatitude: true,
    };
  }

  // ── Step 3: Build prompt and call vision model ────────────────────────────
  let basePrompt = buildImageAuditPrompt(
    tokenRules,
    compositionRules,
    brandProfile,
    channelContext
  );

  if (tokenRelationships.length > 0) {
    const relLines = tokenRelationships
      .filter((r) => r.sourceTokenId && r.targetTokenId)
      .map((r) => {
        const src = (r.sourceTokenId as { name: string }).name;
        const tgt = (r.targetTokenId as { name: string }).name;
        const typeLabel =
          r.relationshipType === "works_well_with"
            ? "works well with"
            : r.relationshipType === "doesnt_work_with"
            ? "does NOT work well with"
            : "is derived from";
        return `  - "${src}" ${typeLabel} "${tgt}"`;
      });
    if (relLines.length > 0) {
      basePrompt +=
        `\n\n## Token relationships\nThe following relationships between brand tokens have been defined:\n` +
        relLines.join("\n") +
        `\nConsider these pairings when evaluating typography and colour combinations in the image.`;
    }
  }

  const prompt = basePrompt;

  let raw: RawResponse;
  try {
    raw = parseRaw(await callVision(prompt, imageData, mimeType));
  } catch {
    try {
      const retryPrompt =
        prompt +
        "\n\nCRITICAL: Return ONLY the raw JSON object. No markdown, no code fences, no explanation.";
      raw = parseRaw(await callVision(retryPrompt, imageData, mimeType));
    } catch {
      console.error("[imageAudit] parse failed on both attempts — returning fallback");
      return {
        ...buildFallback(),
        ...(moderation.flagged ? { flagged: true } : {}),
      };
    }
  }

  // ── Step 4: Map raw response to ExtendedAuditResult ───────────────────────
  const violations: TokenViolation[] = (raw.tokenViolations ?? []).map(mapTokenViolation);
  const compositionalViolations: CompositionalViolation[] = (
    raw.compositionalViolations ?? []
  ).map(mapCompViolation);
  const gestaltObservations: GestaltObservation[] = (raw.gestaltObservations ?? []).map(
    mapGestaltObs
  );

  const passedRules: string[] = Array.isArray(raw.passedRules)
    ? raw.passedRules.filter((r) => typeof r === "string")
    : [];

  const scoreBreakdown = {
    token: typeof raw.scoreBreakdown?.token === "number" ? raw.scoreBreakdown.token : 100,
    compositional:
      typeof raw.scoreBreakdown?.compositional === "number"
        ? raw.scoreBreakdown.compositional
        : 100,
    gestalt:
      typeof raw.scoreBreakdown?.gestalt === "number" ? raw.scoreBreakdown.gestalt : 100,
  };

  const complianceScore =
    typeof raw.complianceScore === "number"
      ? raw.complianceScore
      : Math.round(
          scoreBreakdown.token * 0.5 +
            scoreBreakdown.compositional * 0.3 +
            scoreBreakdown.gestalt * 0.2
        );

  const withinLatitude =
    typeof raw.withinLatitude === "boolean" ? raw.withinLatitude : complianceScore >= 70;

  return {
    violations,
    complianceScore,
    passedRules,
    compositionalViolations,
    gestaltObservations,
    scoreBreakdown,
    summary: raw.summary,
    extractedProperties: raw.extractedProperties,
    withinLatitude,
    ...(moderation.flagged ? { flagged: true } : {}),
  };
}
