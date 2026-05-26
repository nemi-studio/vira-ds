import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import Rule from "@/models/Rule";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import CounselFix from "@/models/CounselFix";
import SyncMeta from "@/models/SyncMeta";
import { validateProjectAccess } from "@/lib/validateProject";
import { sanitiseText } from "@/lib/sanitise";
import { logAccess, extractIp } from "@/lib/accessLog";

// GET - List all rules for user
export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    await connectToDB();
    const query: Record<string, unknown> = { userId };
    if (projectId) query.projectId = projectId;
    const rules = await Rule.find(query).lean();

    logAccess({ userId, projectId: projectId ?? undefined, action: "token.list", status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
    return NextResponse.json(rules);
  } catch (error: any) {
    console.error("Failed to fetch rules:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Remove rules by comma-separated ids
export async function DELETE(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const ids = searchParams.get("ids")?.split(",").filter(Boolean) ?? [];
    const projectId = searchParams.get("projectId");

    if (ids.length === 0) {
      return NextResponse.json({ error: "No ids provided" }, { status: 400 });
    }

    await connectToDB();

    // Fetch tokens before deletion so cascade has names + projectIds.
    const tokensToDelete = await Rule.find(
      { _id: { $in: ids }, userId, ...(projectId ? { projectId } : {}) },
      { _id: 1, name: 1, projectId: 1 }
    ).lean() as { _id: mongoose.Types.ObjectId; name: string; projectId: mongoose.Types.ObjectId }[];

    const result = await Rule.deleteMany({ _id: { $in: ids }, userId, ...(projectId ? { projectId } : {}) });

    // Cascade cleanup — grouped by projectId.
    if (tokensToDelete.length > 0) {
      const byProject = new Map<string, { objectId: mongoose.Types.ObjectId; tokenIds: mongoose.Types.ObjectId[]; names: string[] }>();
      for (const t of tokensToDelete) {
        if (!t.projectId) continue;
        const key = t.projectId.toString();
        if (!byProject.has(key)) byProject.set(key, { objectId: t.projectId, tokenIds: [], names: [] });
        const entry = byProject.get(key)!;
        entry.tokenIds.push(t._id);
        entry.names.push(t.name);
      }
      await Promise.all(
        Array.from(byProject.values()).map(async ({ objectId, tokenIds, names }) => {
          // Auto-dismiss RelationshipSuggestions referencing removed tokens.
          await RelationshipSuggestion.updateMany(
            {
              projectId: objectId,
              $or: [{ sourceTokenId: { $in: tokenIds } }, { targetTokenId: { $in: tokenIds } }],
              status: { $in: ["pending", "saved"] },
            },
            { $set: { status: "dismissed" } }
          );
          // Mark CounselFix rows whose token was removed.
          await CounselFix.updateMany(
            { projectId: objectId.toString(), tokenFound: { $in: names } },
            { $set: { status: "dismissed", staleness: "token_removed" } }
          );
          // If no actionable suggestions remain, close out SyncMeta.
          const remaining = await RelationshipSuggestion.countDocuments({
            projectId: objectId,
            status: { $in: ["pending", "saved"] },
          });
          if (remaining === 0) {
            await SyncMeta.updateMany(
              { projectId: objectId },
              { $set: { inferenceStatus: "complete" } }
            );
          }
        })
      );
    }

    logAccess({ userId, projectId: projectId ?? undefined, action: "token.delete", resource: ids.join(","), status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
    return NextResponse.json({ deleted: result.deletedCount });
  } catch (error: any) {
    console.error("Failed to delete rules:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

const CSS_VAR_RE = /^--([^:]+):\s*(.+?);?\s*$/;

// POST - Create a single rule
export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    if (body.projectId) {
      const deny = await validateProjectAccess(userId, body.projectId);
      if (deny) return deny;
    }

    // Parse CSS custom property if body arrives as a raw rule string
    if (body.rule && typeof body.rule === "string") {
      const cssMatch = body.rule.match(CSS_VAR_RE);
      if (cssMatch) {
        body.name = cssMatch[1].trim();
        body.value = cssMatch[2].trim();
      } else {
        body.name = body.rule.trim();
        body.value = body.value ?? "";
      }
      delete body.rule;
      delete body.severity;
    }

    if (body.name !== undefined) body.name = sanitiseText(body.name, { maxLength: 200 });
    if (body.value !== undefined) body.value = sanitiseText(body.value, { maxLength: 500 });

    await connectToDB();

    const rule = await Rule.create({ ...body, userId });

    logAccess({ userId, projectId: rule.projectId?.toString(), action: "token.create", resource: String(rule._id), status: "success", ipAddress: extractIp(req.headers), userAgent: req.headers.get("user-agent") ?? undefined });
    return NextResponse.json(rule);
  } catch (error: any) {
    console.error("Failed to create rule:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}