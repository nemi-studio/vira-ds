/**
 * One-time migration: backfill null/missing titles for existing ChatSessions.
 *
 * Run ONCE against Atlas after deploy:
 *   npx tsx scripts/backfill-session-titles.ts
 *
 * Do NOT run in development against production data.
 * Safe to re-run — sessions with existing non-null titles are untouched.
 */

import { connectToDB } from "@/lib/mongoose";
import ChatSession from "@/models/ChatSession";

async function backfillSessionTitles() {
  await connectToDB();

  const sessions = await ChatSession.find({
    title: null,
    archived: { $ne: true },
  });

  let migrated = 0;
  for (const session of sessions) {
    const firstUserMessage = (session.messages as any[])?.find((m: any) => m.role === "user");
    const rawContent = firstUserMessage?.content ?? "";
    const title = rawContent
      ? rawContent.slice(0, 50).trim() + (rawContent.length > 50 ? "…" : "")
      : "Untitled chat";

    session.title = title;
    // titleManuallySet stays false — auto-generated, eligible for Haiku
    // regeneration on next message if desired.
    await session.save();
    migrated++;
  }

  console.log(`Backfilled ${migrated} session titles.`);
  process.exit(0);
}

backfillSessionTitles().catch(err => {
  console.error(err);
  process.exit(1);
});
