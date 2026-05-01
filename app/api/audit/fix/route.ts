import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { generateFix } from "@/lib/vira/fix-engine";
import type { ClassifiedViolation } from "@/lib/vira/types";

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { violations, sourceCode, projectId }: {
    violations: ClassifiedViolation[];
    sourceCode: string;
    projectId: string;
  } = await req.json();

  if (!sourceCode) return NextResponse.json({ error: "sourceCode is required" }, { status: 400 });
  if (!violations?.length) return NextResponse.json({ error: "No violations provided" }, { status: 400 });

  const eligible = violations.filter((v) => v.fixType === "auto" && v.confidence >= 0.85);

  const fixes: Array<{ violation: string } & ReturnType<typeof generateFix>> = [];
  let currentCode = sourceCode;

  for (const violation of eligible) {
    const result = generateFix(violation, currentCode);
    if (result.linesChanged > 0) {
      fixes.push({ violation: violation.name, ...result });
      currentCode = result.fixed;
    }
  }

  return NextResponse.json({
    fixes,
    fixedCode: currentCode,
    summary: {
      total: violations.length,
      applied: fixes.length,
      skipped: eligible.length - fixes.length,
    },
  });
}
