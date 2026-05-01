import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { classifyViolations } from "@/lib/vira/classifier";
import type { Violation } from "@/lib/vira/types";

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { violations }: { violations: Violation[] } = await req.json();

  if (!violations?.length) {
    return NextResponse.json({ error: "No violations provided" }, { status: 400 });
  }

  function chunkArray<T>(arr: T[], size: number): T[][] {
    return Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
      arr.slice(i * size, i * size + size)
    );
  }

  if (violations.length > 50) {
    const chunks = chunkArray(violations, 50);
    const results = await Promise.all(chunks.map((c) => classifyViolations(c)));
    return NextResponse.json({ classified: results.flat() });
  }

  const classified = await classifyViolations(violations);
  return NextResponse.json({ classified });
}
