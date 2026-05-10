import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { classifyViolations } from "@/lib/vira/classifier";
import { getActiveTolerance } from "@/lib/getActiveTolerance";
import type { Violation } from "@/lib/vira/types";

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { violations, projectId }: { violations: Violation[]; projectId?: string } = await req.json();

  if (!violations?.length) {
    return NextResponse.json({ error: "No violations provided" }, { status: 400 });
  }

  // Resolve active tolerance for classifier context (best-effort — don't block on failure)
  let tolerances: Record<string, number> | null = null;
  if (projectId) {
    try {
      const result = await getActiveTolerance(projectId, userId);
      tolerances = result.tolerances;
    } catch {
      // non-fatal
    }
  }

  function chunkArray<T>(arr: T[], size: number): T[][] {
    return Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
      arr.slice(i * size, i * size + size)
    );
  }

  if (violations.length > 50) {
    const chunks = chunkArray(violations, 50);
    const results = await Promise.all(chunks.map((c) => classifyViolations(c, tolerances)));
    return NextResponse.json({ classified: results.flat() });
  }

  const classified = await classifyViolations(violations, tolerances);
  return NextResponse.json({ classified });
}
