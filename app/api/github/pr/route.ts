import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import GitHubConnection from "@/models/GitHubConnection";
import Project from "@/models/Project";
import SuggestedFix from "@/models/SuggestedFix";
import { createFixPR } from "@/lib/vira/github";
import { decrypt } from "@/lib/crypto";

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const {
    fixes,
    fixedCode,
    filePath,
    repoUrl,
    projectId,
    suggestedFixId,
  }: {
    fixes: Array<{ violation: string; linesChanged: number }>;
    fixedCode: string;
    filePath: string;
    repoUrl: string;
    projectId: string;
    suggestedFixId?: string;
  } = await req.json();

  if (!fixes?.length || !fixedCode || !filePath || !repoUrl) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // Parse owner/repo from URL (supports https://github.com/owner/repo and owner/repo shorthand)
  const repoMatch = repoUrl
    .replace(/\.git$/, "")
    .match(/(?:github\.com\/)?([^/]+)\/([^/]+)$/);
  if (!repoMatch) {
    return NextResponse.json({ error: "Invalid repo URL — expected github.com/owner/repo" }, { status: 400 });
  }
  const [, repoOwner, repoName] = repoMatch;
  console.log("[github-pr] owner:", repoOwner, "repo:", repoName);

  await connectToDB();

  const [connection, project] = await Promise.all([
    GitHubConnection.findOne({ userId }),
    Project.findById(projectId),
  ]);

  if (!connection) {
    return NextResponse.json({ error: "GitHub not connected" }, { status: 403 });
  }
  const accessToken = decrypt(connection.accessToken);
  console.log("[github-pr] token preview:", accessToken.slice(0, 10));

  try {
    const scopeCheck = await fetch("https://api.github.com/rate_limit", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    console.log("[github-pr] token scopes:", scopeCheck.headers.get("x-oauth-scopes"));

    const result = await createFixPR({
      repoOwner,
      repoName,
      filePath,
      fixedCode,
      fixes,
      projectName: project?.name ?? "Vira Project",
      accessToken,
    });

    // Mark the SuggestedFix as applied
    if (suggestedFixId) {
      await SuggestedFix.findOneAndUpdate(
        { _id: suggestedFixId, userId },
        { status: "applied", prUrl: result.prUrl, prBranch: result.branchName }
      );
    }

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("[github/pr] error:", err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
