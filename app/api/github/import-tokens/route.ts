import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import GitHubConnection from "@/models/GitHubConnection";
import { decrypt } from "@/lib/crypto";
import { inferCategory } from "@/lib/inferCategory";

const GH = "https://api.github.com";

function ghHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function resolveToken(userId: string): Promise<string> {
  await connectToDB();
  const conn = await GitHubConnection.findOne({ userId }).lean() as any;
  if (!conn) throw new Error("not_connected");
  return decrypt(conn.accessToken);
}

// ── GET — selector data ────────────────────────────────────────────────────────
// ?action=orgs
// ?action=repos&owner=xxx&type=user|org
// ?action=branches&owner=xxx&repo=yyy
// ?action=tree&owner=xxx&repo=yyy&branch=zzz

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = req.nextUrl;
  const action = searchParams.get("action");

  let token: string;
  try {
    token = await resolveToken(userId);
  } catch {
    return NextResponse.json({ error: "GitHub not connected" }, { status: 403 });
  }

  const headers = ghHeaders(token);

  try {
    if (action === "orgs") {
      const [uRes, oRes] = await Promise.all([
        fetch(`${GH}/user`, { headers }),
        fetch(`${GH}/user/orgs?per_page=100`, { headers }),
      ]);
      const [user, orgs] = await Promise.all([uRes.json(), oRes.json()]);
      return NextResponse.json({
        user: { login: user.login, avatarUrl: user.avatar_url },
        orgs: Array.isArray(orgs)
          ? orgs.map((o: any) => ({ login: o.login, avatarUrl: o.avatar_url }))
          : [],
      });
    }

    if (action === "repos") {
      const owner = searchParams.get("owner");
      const type = searchParams.get("type");
      if (!owner) return NextResponse.json({ error: "Missing owner" }, { status: 400 });

      const url =
        type === "org"
          ? `${GH}/orgs/${owner}/repos?per_page=100&sort=updated&type=all`
          : `${GH}/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator`;

      const res = await fetch(url, { headers });
      if (!res.ok) return NextResponse.json({ error: "Failed to fetch repos" }, { status: res.status });
      const repos = await res.json();
      return NextResponse.json(
        (repos as any[]).map((r: any) => ({ name: r.name, defaultBranch: r.default_branch }))
      );
    }

    if (action === "branches") {
      const owner = searchParams.get("owner");
      const repo = searchParams.get("repo");
      if (!owner || !repo) return NextResponse.json({ error: "Missing owner or repo" }, { status: 400 });

      const res = await fetch(`${GH}/repos/${owner}/${repo}/branches?per_page=100`, { headers });
      if (!res.ok) return NextResponse.json({ error: "Failed to fetch branches" }, { status: res.status });
      const branches = await res.json();
      return NextResponse.json((branches as any[]).map((b: any) => b.name));
    }

    if (action === "tree") {
      const owner = searchParams.get("owner");
      const repo = searchParams.get("repo");
      const branch = searchParams.get("branch") ?? "main";
      if (!owner || !repo) return NextResponse.json({ error: "Missing owner or repo" }, { status: 400 });

      const res = await fetch(
        `${GH}/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`,
        { headers }
      );
      if (!res.ok) return NextResponse.json({ error: "Failed to fetch file tree" }, { status: res.status });
      const data = await res.json();

      if (data.truncated) {
        return NextResponse.json({ files: [], truncated: true });
      }

      const files = (data.tree as any[])
        .filter((item: any) => item.type === "blob" && item.path.endsWith(".json"))
        .map((item: any) => item.path);

      return NextResponse.json({ files, truncated: false });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// ── Token parser ───────────────────────────────────────────────────────────────

export interface ParsedToken {
  name: string;
  value: string;
  category: string;
  properties: Array<{ key: string; value: string }>;
}

function toKebab(str: string): string {
  return str
    .replace(/([A-Z])/g, "-$1")
    .toLowerCase()
    .replace(/[_\s./]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function isLeaf(obj: unknown): boolean {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return false;
  const o = obj as Record<string, unknown>;
  return "value" in o || "$value" in o;
}

function leafValue(obj: Record<string, unknown>): string | null {
  const raw = obj["value"] ?? obj["$value"];
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "object") return JSON.stringify(raw);
  return String(raw);
}

function leafType(obj: Record<string, unknown>): string | undefined {
  const t = obj["type"] ?? obj["$type"];
  return typeof t === "string" ? t.toUpperCase() : undefined;
}

function walk(obj: Record<string, unknown>, path: string[], out: ParsedToken[]): void {
  if (isLeaf(obj)) {
    const name = path.join("-");
    if (!name) return;
    const value = leafValue(obj);
    if (!value) return;
    const category = inferCategory(name, leafType(obj) === "COLOR" ? "COLOR" : undefined);
    out.push({ name, value, category, properties: [] });
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith("$") || typeof v !== "object" || v === null || Array.isArray(v)) continue;
    walk(v as Record<string, unknown>, [...path, toKebab(k)], out);
  }
}

function parseTokenFile(content: string): ParsedToken[] {
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch {
    return [];
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) return [];

  const obj = json as Record<string, unknown>;
  const out: ParsedToken[] = [];

  // Detect flat format: first top-level value is a primitive
  const firstVal = Object.values(obj)[0];
  if (typeof firstVal === "string" || typeof firstVal === "number") {
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v !== "string" && typeof v !== "number") continue;
      const name = toKebab(k);
      out.push({ name, value: String(v), category: inferCategory(name), properties: [] });
    }
    return out;
  }

  // Style Dictionary v3 or DTCG — recursive walk
  walk(obj, [], out);
  return out;
}

// ── POST — fetch file from GitHub, parse, and return token preview ─────────────

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { repoOwner, repoName, branch, filePath } = body;

  if (!repoOwner || !repoName || !branch || !filePath) {
    return NextResponse.json(
      { error: "repoOwner, repoName, branch, and filePath are required" },
      { status: 400 }
    );
  }

  let token: string;
  try {
    token = await resolveToken(userId);
  } catch {
    return NextResponse.json({ error: "GitHub not connected" }, { status: 403 });
  }

  const headers = ghHeaders(token);
  const res = await fetch(
    `${GH}/repos/${repoOwner}/${repoName}/contents/${filePath}?ref=${branch}`,
    { headers }
  );

  if (!res.ok) {
    const msg = await res.text();
    return NextResponse.json(
      { error: `GitHub API error (${res.status}): ${msg}` },
      { status: res.status }
    );
  }

  const data = await res.json();
  if (!data.content) {
    return NextResponse.json({ error: "File is empty or too large to fetch via contents API" }, { status: 422 });
  }

  const raw = Buffer.from(data.content, "base64").toString("utf-8");
  const tokens = parseTokenFile(raw);

  return NextResponse.json({ tokens });
}
