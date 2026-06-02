import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import ChatSession from "@/models/ChatSession";

const ADMIN_USER_IDS = [
  "user_3D8rLs5cBTwkzwQQCW0ERWhBO5G", // Calvin
];

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!ADMIN_USER_IDS.includes(userId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({})) as { confirm?: string };
  if (body.confirm !== "BACKFILL_SESSION_TITLES_RUN") {
    return NextResponse.json(
      {
        error: "Confirmation required",
        hint: "POST { confirm: 'BACKFILL_SESSION_TITLES_RUN' }",
      },
      { status: 400 }
    );
  }

  try {
    await connectToDB();

    const sessions = await ChatSession.find({
      title: null,
      archived: { $ne: true },
    });

    let migrated = 0;
    const samples: Array<{ id: string; title: string }> = [];

    for (const session of sessions) {
      const firstUserMessage = (session.messages as any[])?.find(
        (m: { role: string; content: string }) => m.role === "user"
      );
      const rawContent: string = firstUserMessage?.content ?? "";
      const title = rawContent
        ? rawContent.slice(0, 50).trim() + (rawContent.length > 50 ? "…" : "")
        : "Untitled chat";

      session.title = title;
      await session.save();
      migrated++;

      if (samples.length < 5) {
        samples.push({ id: String(session._id), title });
      }
    }

    return NextResponse.json({ ok: true, migrated, samples });
  } catch (err) {
    console.error("[backfill-session-titles] Failed:", err);
    return NextResponse.json(
      { error: "Backfill failed", details: String(err) },
      { status: 500 }
    );
  }
}
