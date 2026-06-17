import mongoose from "mongoose";
import { FIX_STATES, APPLIED_VIA } from "@/lib/vira/lifecycle";

const SuggestedFixSchema = new mongoose.Schema({
  userId:         { type: String, required: true, index: true },
  projectId:      { type: mongoose.Schema.Types.ObjectId, ref: "Project", index: true },
  auditHistoryId: { type: mongoose.Schema.Types.ObjectId, ref: "AuditHistory" },

  source: {
    type: String,
    enum: ["code", "url", "file"],
    required: true,
  },
  targetUrl: { type: String },

  fixes: [{
    violation:    { type: String, required: true },
    violationId:  { type: mongoose.Schema.Types.ObjectId, ref: "Violation" },
    diff:         { type: String },
    linesChanged: { type: Number, default: 0 },
    filePath:     { type: String },
    lineRange:    {
      start: { type: Number },
      end:   { type: Number },
    },
  }],
  fixedCode: { type: String, required: true },
  summary: {
    total:   { type: Number, required: true },
    applied: { type: Number, required: true },
    skipped: { type: Number, required: true },
  },

  // Shared lifecycle vocabulary (mcp-violation-contract v0.2) — co-owned with the Workflow track.
  status: {
    type: String,
    enum: [...FIX_STATES],
    default: "suggested",
    index: true,
  },
  prUrl:    { type: String },
  prBranch: { type: String },

  // Apply provenance
  appliedVia:  { type: String, enum: [...APPLIED_VIA] }, // vira_pr | mcp_external | manual_ui
  appliedBy:   { type: String },                          // userId (manual_ui path)
  appliedAt:   { type: Date },
  externalRef: { type: String },                          // MCP path — agent commit/PR/file ref (≤500 chars)

}, { timestamps: true });

SuggestedFixSchema.index({ userId: 1, projectId: 1, createdAt: -1 });
SuggestedFixSchema.index({ userId: 1, status: 1, createdAt: -1 });

// SOC 2 data retention — must be >= AuditHistory's retention (395 days /
// 34_128_000s) so an applied fix (and its prUrl provenance) is never garbage-
// collected while its parent scan still exists. Previously 90 days, which
// orphaned scans and lost PR links.
//
// NOTE: changing expireAfterSeconds on an existing TTL index does NOT take
// effect from this schema change alone. After deploy, run once against Mongo:
//   db.runCommand({ collMod: "suggestedfixes",
//     index: { keyPattern: { createdAt: 1 }, expireAfterSeconds: 34128000 } })
SuggestedFixSchema.index({ createdAt: 1 }, { expireAfterSeconds: 34_128_000 });

export default mongoose.models.SuggestedFix || mongoose.model("SuggestedFix", SuggestedFixSchema);
