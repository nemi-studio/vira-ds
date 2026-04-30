// app/api/audit/classify/route.ts

import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs'
import { classifyViolations } from '@/lib/vira/classifier'
import { getTokenLibrary } from '@/lib/vira/tokens'  // your existing token store
import type { Violation } from '@/lib/vira/types'

export async function POST(req: NextRequest) {
  const { userId } = auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const { violations, projectId }: { violations: Violation[], projectId: string } = await req.json()

  if (!violations?.length) {
    return NextResponse.json({ error: 'No violations provided' }, { status: 400 })
  }

  // Cap batch size — Claude handles ~50 violations cleanly in one call
  // For larger audits, chunk and run in parallel
  if (violations.length > 50) {
    const chunks = chunkArray(violations, 50)
    const tokenLibrary = await getTokenLibrary(projectId)
    const results = await Promise.all(chunks.map(c => classifyViolations(c, tokenLibrary)))
    return NextResponse.json({ classified: results.flat() })
  }

  const tokenLibrary = await getTokenLibrary(projectId)
  const classified = await classifyViolations(violations, tokenLibrary)

  return NextResponse.json({ classified })
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  )
}