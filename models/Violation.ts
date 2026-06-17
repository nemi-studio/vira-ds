import mongoose from "mongoose";
import { VIOLATION_STATES, KEY_STRATEGIES } from "@/lib/vira/lifecycle";

const ViolationSchema = new mongoose.Schema({
  userId:    { type: String, required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },

  // Opaque to MCP. = sha256(projectId:surfaceId:rule:normalize(foundValue)) for the
  // found_value strategy; see lib/vira/violationIdentity.ts for null-foundValue fallbacks.
  violationKey: { type: String, required: true },
  keyStrategy:  { type: String, enum: [...KEY_STRATEGIES], required: true },

  // Surface the violation lives on: urlId (string) for URL scans, else the code/file identifier.
  surfaceId:  { type: String, required: true },
  targetType: { type: String, enum: ["code", "url", "file"], required: true },
  urlId:      { type: mongoose.Schema.Types.ObjectId, ref: "UrlTarget", index: true },

  // Latest observed descriptor (refreshed each scan)
  rule:       { type: String, required: true },
  category:   { type: String },
  severity:   { type: String, enum: ["high", "medium", "low"] },
  message:    { type: String },
  suggestion: { type: String },
  foundValue: { type: String },
  lineNumber: { type: Number },
  confidence: { type: Number },
  // Canonical "unclassified" signal: fixType IS NULL means classification has not run
  // yet (e.g. Watch/cron scans never classify). There is intentionally no separate
  // `classified` boolean — derive it from fixType. Auto-suggest eligibility (Phase 2)
  // gates on fixType being present.
  fixType:    { type: String },
  deviation:  { type: Number },

  status: { type: String, enum: [...VIOLATION_STATES], default: "open", index: true },

  firstSeenScanId: { type: mongoose.Schema.Types.ObjectId, ref: "AuditHistory" },
  lastSeenScanId:  { type: mongoose.Schema.Types.ObjectId, ref: "AuditHistory" },
  firstSeenAt:     { type: Date },
  lastSeenAt:      { type: Date },
  occurrenceCount: { type: Number, default: 1 },

  resolvedAt:   { type: Date },
  resolvedVia:  { type: String, enum: ["scan", "manual_ui"] }, // resolve_violation cut → no mcp_external
  appliedFixId: { type: mongoose.Schema.Types.ObjectId, ref: "SuggestedFix" },

  ignoredAt:    { type: Date },
  ignoredBy:    { type: String },
  ignoreReason: { type: String },
}, { timestamps: true });

ViolationSchema.index({ projectId: 1, violationKey: 1 }, { unique: true });
ViolationSchema.index({ projectId: 1, status: 1, lastSeenAt: -1 });
ViolationSchema.index({ userId: 1, projectId: 1, status: 1 });
// No TTL — this is the durable cross-scan entity (mcp-violation-contract / scan-fix-workflow).

export default mongoose.models.Violation || mongoose.model("Violation", ViolationSchema);
