// Setup: GitHub repo → Settings → Webhooks → Add webhook
//   Payload URL:  https://your-domain.com/api/webhooks/github
//   Content type: application/json
//   Secret:       value of GITHUB_WEBHOOK_SECRET env var
//   Events:       Pull requests

import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { connectToDB } from "@/lib/mongoose";
import GitHubConnection from "@/models/GitHubConnection";
import Project from "@/models/Project";
import { decrypt } from "@/lib/crypto";
import { runAuditInternal } from "@/app/actions/audit";

export const maxDuration = 60;

const AUDIT_EXTENSIONS = new Set([".css", ".scss", ".jsx", ".tsx", ".ts"]);

function verifySignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  try {
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    return sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

async function ghFetch(url: string, token: string, options: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers as Record<string, string> ?? {}),
    },
  });
}

interface FailedResult {
  rule: string;
  detail: string;
  suggestion?: string;
  foundValue?: string;
}

function buildComment(score: number, failures: FailedResult[]): string {
  if (failures.length === 0) {
    return "✅ **Vira**: No brand violations detected in the changed files.";
  }

  const tokenViolations = failures.filter(f => f.foundValue && f.suggestion);
  const otherViolations = failures.filter(f => !f.foundValue);

  const parts: string[] = [
    "## Vira Brand Audit",
    `**Compliance: ${score}%** — ${failures.length} violation${failures.length !== 1 ? "s" : ""} detected`,
  ];

  if (tokenViolations.length > 0) {
    parts.push(
      "",
      "| Token | Found | Replace with |",
      "|-------|-------|--------------|",
      ...tokenViolations.map(
        f => `| \`${f.rule}\` | \`${f.foundValue}\` | \`${f.suggestion}\` |`
      ),
    );
  }

  if (otherViolations.length > 0) {
    parts.push(
      "",
      ...otherViolations.map(f => `- **${f.rule}**: ${f.detail}`),
    );
  }

  parts.push("", "> Powered by [Vira](https://vira.tools)");
  return parts.join("\n");
}

export async function POST(req: NextRequest) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[webhook/github] GITHUB_WEBHOOK_SECRET not set");
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256") ?? "";

  if (!verifySignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = req.headers.get("x-github-event");
  if (event !== "pull_request") {
    return NextResponse.json({ skipped: true, reason: `event=${event}` });
  }

  const body = JSON.parse(rawBody);
  const { action, pull_request: pr, repository } = body;

  if (action !== "opened" && action !== "synchronize") {
    return NextResponse.json({ skipped: true, reason: `action=${action}` });
  }

  const repoOwner: string = repository.owner.login;
  const repoName: string = repository.name;
  const prNumber: number = pr.number;
  const headSha: string = pr.head.sha;

  console.log(`[webhook/github] PR #${prNumber} ${action} — ${repoOwner}/${repoName} @ ${headSha}`);

  await connectToDB();

  // Match by GitHub username (personal repos); org repos fall through gracefully
  const connection = await GitHubConnection.findOne({ githubUsername: repoOwner });
  if (!connection) {
    console.log(`[webhook/github] No Vira connection for owner=${repoOwner}`);
    return NextResponse.json({ skipped: true, reason: "no matching connection" });
  }

  const userId = connection.userId as string;
  const accessToken = decrypt(connection.accessToken);

  // Use the user's default project, falling back to their first project
  const project =
    (await Project.findOne({ userId, isDefault: true })) ??
    (await Project.findOne({ userId }));

  if (!project) {
    console.log(`[webhook/github] No project for userId=${userId}`);
    return NextResponse.json({ skipped: true, reason: "no project found" });
  }

  const projectId = (project._id as any).toString();

  // Get the list of files changed in this PR
  const filesRes = await ghFetch(
    `https://api.github.com/repos/${repoOwner}/${repoName}/pulls/${prNumber}/files`,
    accessToken
  );
  if (!filesRes.ok) {
    console.error(`[webhook/github] PR files fetch failed: ${filesRes.status}`);
    return NextResponse.json({ error: "Failed to fetch PR files" }, { status: 502 });
  }

  const allFiles: Array<{ filename: string; status: string }> = await filesRes.json();
  const relevantFiles = allFiles.filter(
    (f) =>
      f.status !== "removed" &&
      AUDIT_EXTENSIONS.has(`.${f.filename.split(".").pop() ?? ""}`)
  );

  console.log(`[webhook/github] ${allFiles.length} changed files, ${relevantFiles.length} auditable`);

  if (relevantFiles.length === 0) {
    return NextResponse.json({ skipped: true, reason: "no auditable files changed" });
  }

  // Fetch file contents at the PR head commit
  const codeChunks = await Promise.all(
    relevantFiles.map(async (file) => {
      try {
        const res = await ghFetch(
          `https://api.github.com/repos/${repoOwner}/${repoName}/contents/${file.filename}?ref=${headSha}`,
          accessToken
        );
        if (!res.ok) return "";
        const data = await res.json();
        // GitHub base64-encodes content with embedded newlines — strip before decoding
        return Buffer.from((data.content as string).replace(/\n/g, ""), "base64").toString("utf-8");
      } catch {
        return "";
      }
    })
  );

  const combinedCode = codeChunks.filter(Boolean).join("\n\n");
  if (!combinedCode.trim()) {
    return NextResponse.json({ skipped: true, reason: "could not fetch file content" });
  }

  // Run the brand audit
  const summary = await runAuditInternal(
    combinedCode,
    projectId,
    userId,
    `PR #${prNumber}: ${repoOwner}/${repoName}`
  );
  console.log(`[webhook/github] score=${summary.score} violations=${summary.failed}`);

  const failures = summary.results.filter((r) => r.status === "fail");
  const commentBody = buildComment(summary.score, failures);

  // Post the review comment on the PR
  const commentRes = await ghFetch(
    `https://api.github.com/repos/${repoOwner}/${repoName}/issues/${prNumber}/comments`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: commentBody }),
    }
  );

  if (!commentRes.ok) {
    const errBody = await commentRes.text();
    console.error(`[webhook/github] Failed to post comment: ${commentRes.status}`, errBody);
    return NextResponse.json({ error: "Failed to post PR comment" }, { status: 502 });
  }

  const commentData = await commentRes.json();
  console.log(`[webhook/github] comment posted: ${commentData.html_url}`);

  return NextResponse.json({
    success: true,
    score: summary.score,
    violations: summary.failed,
    commentUrl: commentData.html_url,
  });
}
