import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import CompositionRule from "@/models/CompositionRule";
import { validateProjectAccess } from "@/lib/validateProject";
import { sanitiseText } from "@/lib/sanitise";

const VALID_TYPES = new Set([
  "hierarchy",
  "spacing",
  "density",
  "element_usage",
  "typography_pairing",
]);

const VALID_SEVERITIES = new Set(["error", "warning"]);

// GET /api/composition-rules?projectId=
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const projectId = req.nextUrl.searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });

  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();
  const rules = await CompositionRule.find({ userId, projectId })
    .sort({ createdAt: -1 })
    .lean();

  return NextResponse.json(rules);
}

// POST /api/composition-rules
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { projectId, name, description, type, checkMethod, parameters, severity, active } = body;

  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });
  if (!type || !VALID_TYPES.has(type))
    return NextResponse.json({ error: "Valid type is required" }, { status: 400 });
  if (!checkMethod)
    return NextResponse.json({ error: "checkMethod is required" }, { status: 400 });

  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  const rule = await CompositionRule.create({
    userId,
    projectId,
    name: sanitiseText(name, { maxLength: 200 }),
    description: sanitiseText(description ?? "", { maxLength: 500 }),
    type,
    checkMethod: sanitiseText(checkMethod, { maxLength: 200 }),
    parameters: {
      threshold: parameters?.threshold != null ? Number(parameters.threshold) : undefined,
      element: parameters?.element ? sanitiseText(parameters.element, { maxLength: 200 }) : undefined,
      condition: parameters?.condition ? sanitiseText(parameters.condition, { maxLength: 500 }) : undefined,
      minimumClearSpace: parameters?.minimumClearSpace
        ? sanitiseText(parameters.minimumClearSpace, { maxLength: 50 })
        : undefined,
      permittedPairings: parameters?.permittedPairings ?? undefined,
      dominanceLimit: parameters?.dominanceLimit != null
        ? Number(parameters.dominanceLimit)
        : undefined,
    },
    severity: VALID_SEVERITIES.has(severity) ? severity : "warning",
    active: active !== false,
  });

  return NextResponse.json(rule, { status: 201 });
}
