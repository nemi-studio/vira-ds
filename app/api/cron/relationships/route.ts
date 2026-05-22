import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import SyncMeta from "@/models/SyncMeta";
import Rule from "@/models/Rule";
import RelationshipSuggestion from "@/models/RelationshipSuggestion";
import {
  buildRelationshipInferencePrompt,
  type SuggestedRelationship,
} from "@/lib/relationshipInferencePrompt";
import { sanitiseText } from "@/lib/sanitise";
import Anthropic from "@anthropic-ai/sdk";

export const maxDuration = 300;

const MAX_TOKENS_PER_PROMPT = 300;
const BATCH_SIZE = 5;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectToDB();

  const pending = await SyncMeta.find({ inferenceStatus: "pending" })
    .sort({ createdAt: 1 })
    .limit(BATCH_SIZE)
    .lean() as Array<{
      _id: mongoose.Types.ObjectId;
      userId: string;
      projectId: mongoose.Types.ObjectId;
      syncId: string;
      tokenCount: number;
    }>;

  if (pending.length === 0) {
    return NextResponse.json({ processed: 0 });
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  let processed = 0;
  let failed = 0;

  for (const meta of pending) {
    const { _id, userId, projectId, syncId } = meta;

    // Mark as processing to prevent double-pickup.
    await SyncMeta.updateOne({ _id }, { $set: { inferenceStatus: "processing" } });

    try {
      const rules = await Rule.find(
        { userId, projectId: projectId.toString() },
        { _id: 1, name: 1, value: 1, category: 1, properties: 1 }
      )
        .limit(MAX_TOKENS_PER_PROMPT)
        .lean() as Array<{
          _id: mongoose.Types.ObjectId;
          name: string;
          value: string;
          category: string;
          properties?: Array<{ key: string; value: string }>;
        }>;

      if (rules.length < 2) {
        await SyncMeta.updateOne(
          { _id },
          { $set: { inferenceStatus: "complete", completedAt: new Date() } }
        );
        processed++;
        continue;
      }

      const tokenInputs = rules.map((r) => ({
        id: r._id.toString(),
        name: sanitiseText(r.name),
        value: sanitiseText(r.value),
        category: sanitiseText(r.category),
        properties: r.properties?.map((p) => ({
          key: sanitiseText(p.key),
          value: sanitiseText(p.value),
        })),
      }));

      const prompt = buildRelationshipInferencePrompt(tokenInputs);

      const message = await anthropic.messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 4096,
        messages: [{ role: "user", content: prompt }],
      });

      const rawText =
        message.content[0]?.type === "text" ? message.content[0].text.trim() : "";

      let suggestions: SuggestedRelationship[] = [];
      try {
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed)) suggestions = parsed;
      } catch {
        // Claude occasionally wraps JSON in a code fence; strip it.
        const match = rawText.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) {
          try {
            const parsed = JSON.parse(match[1].trim());
            if (Array.isArray(parsed)) suggestions = parsed;
          } catch {
            // Give up — mark failed below.
          }
        }
      }

      // Build a set of valid rule ids for validation.
      const validIds = new Set(rules.map((r) => r._id.toString()));
      const pid = new mongoose.Types.ObjectId(projectId.toString());

      const validSuggestions = suggestions
        .filter(
          (s) =>
            validIds.has(s.sourceToken) &&
            validIds.has(s.targetToken) &&
            s.sourceToken !== s.targetToken &&
            ["works_well_with", "doesnt_work_with", "derived_from"].includes(
              s.relationshipType
            ) &&
            ["high", "medium", "low"].includes(s.confidence) &&
            typeof s.rationale === "string" &&
            s.rationale.length > 0
        )
        .slice(0, 100)
        .map((s) => ({
          userId,
          projectId: pid,
          sourceTokenId: new mongoose.Types.ObjectId(s.sourceToken),
          targetTokenId: new mongoose.Types.ObjectId(s.targetToken),
          relationshipType: s.relationshipType,
          confidence: s.confidence,
          rationale: s.rationale.slice(0, 500),
          accessibilityNote: s.accessibilityNote?.slice(0, 300),
          styleNote: s.styleNote?.slice(0, 300),
          syncId,
          status: "pending",
        }));

      // Remove stale pending suggestions for this project, then insert fresh ones.
      await RelationshipSuggestion.deleteMany({
        userId,
        projectId: pid,
        status: "pending",
      });

      if (validSuggestions.length > 0) {
        await RelationshipSuggestion.insertMany(validSuggestions);
      }

      await SyncMeta.updateOne(
        { _id },
        { $set: { inferenceStatus: "complete", completedAt: new Date() } }
      );
      processed++;
    } catch (err) {
      console.error("[cron/relationships] inference error for syncId", syncId, err);
      await SyncMeta.updateOne({ _id }, { $set: { inferenceStatus: "failed" } });
      failed++;
    }
  }

  return NextResponse.json({ processed, failed });
}
