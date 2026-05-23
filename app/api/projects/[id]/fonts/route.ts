import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { validateProjectAccess } from "@/lib/validateProject";
import { uploadFont, getFontsByProject } from "@/lib/fontStorage";
import { sanitiseText } from "@/lib/sanitise";
import { checkRateLimit, rateLimitExceeded } from "@/lib/rateLimit";
import { LIMITS } from "@/lib/getTier";

// MIME types browsers send for woff/woff2 vary; accept all known variants.
const WOFF2_TYPES = new Set(["font/woff2", "application/font-woff2"]);
const WOFF_TYPES = new Set([
  "font/woff",
  "application/font-woff",
  "application/x-font-woff",
]);

const FONT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

// wOF2 / wOFF magic bytes
const WOFF2_MAGIC = [0x77, 0x4f, 0x46, 0x32];
const WOFF_MAGIC = [0x77, 0x4f, 0x46, 0x46];

function detectFormat(
  buffer: Buffer,
  mimeType: string
): "woff2" | "woff" | null {
  const b = (i: number) => buffer[i];
  if (b(0) === WOFF2_MAGIC[0] && b(1) === WOFF2_MAGIC[1] && b(2) === WOFF2_MAGIC[2] && b(3) === WOFF2_MAGIC[3]) return "woff2";
  if (b(0) === WOFF_MAGIC[0] && b(1) === WOFF_MAGIC[1] && b(2) === WOFF_MAGIC[2] && b(3) === WOFF_MAGIC[3]) return "woff";
  // Fall back to MIME if magic bytes are ambiguous (some encoders omit the signature)
  if (WOFF2_TYPES.has(mimeType)) return "woff2";
  if (WOFF_TYPES.has(mimeType)) return "woff";
  return null;
}

const VALID_WEIGHTS = new Set([100, 200, 300, 400, 500, 600, 700, 800, 900]);
const VALID_STYLES = new Set(["normal", "italic"]);

// GET /api/projects/[id]/fonts
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const fonts = await getFontsByProject(projectId, userId);
  return NextResponse.json(fonts);
}

// POST /api/projects/[id]/fonts
// Accepts multipart/form-data: file, family, weight, style
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`fonts:${userId}`, LIMITS.assets.free);
  if (!rl.allowed) return rateLimitExceeded(rl.resetAt);

  const { id: projectId } = await params;
  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  const rawFamily = formData.get("family") as string | null;
  const rawWeight = formData.get("weight") as string | null;
  const rawStyle = formData.get("style") as string | null;

  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  if (!rawFamily?.trim()) return NextResponse.json({ error: "family is required" }, { status: 400 });

  const family = sanitiseText(rawFamily, { maxLength: 100 });
  const weight = parseInt(rawWeight ?? "400", 10);
  const style = rawStyle === "italic" ? "italic" : "normal";

  if (!VALID_WEIGHTS.has(weight)) {
    return NextResponse.json({ error: "weight must be one of 100–900 in steps of 100" }, { status: 400 });
  }
  if (!VALID_STYLES.has(style)) {
    return NextResponse.json({ error: "style must be normal or italic" }, { status: 400 });
  }

  if (file.size > FONT_MAX_BYTES) {
    return NextResponse.json({ error: "File exceeds 5 MB limit" }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const format = detectFormat(buffer, file.type);
  if (!format) {
    return NextResponse.json(
      { error: "Invalid font file — only woff2 and woff are accepted" },
      { status: 400 }
    );
  }

  const font = await uploadFont({
    userId,
    projectId,
    buffer,
    fileName: sanitiseText(file.name, { maxLength: 200 }),
    family,
    weight,
    style,
    format,
  });

  return NextResponse.json({ font }, { status: 201 });
}
