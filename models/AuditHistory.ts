import mongoose from "mongoose";

const AuditHistorySchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", index: true },
  urlId: { type: mongoose.Schema.Types.ObjectId, ref: "UrlTarget", index: true },

  // Audit metadata
  targetType: { 
    type: String, 
    enum: ["code", "url", "file"],
    required: true 
  },
  targetIdentifier: { type: String }, // code snippet, URL, or filename
  
  // Results
  complianceScore: { type: Number, required: true }, // 0-100
  totalViolations: { type: Number, required: true },
  violationsByCategory: { type: Map, of: Number }, // { "Colors": 5, "Typography": 2 }
  tolerancesAtScan: { type: Map, of: Number },     // activeTolerance snapshot at scan time

  // Detailed findings
  violations: [{
    rule: { type: String },
    category: { type: String },
    severity: { type: String, enum: ["high", "medium", "low"] },
    message: { type: String },
    suggestion: { type: String },
    lineNumber: { type: Number },
    confidence: { type: Number },
    fixType: { type: String },
    deviation: { type: Number },
    foundValue: { type: String },
    // reasoning intentionally excluded from persistence —
    // free-text classifier output may contain reflected
    // customer CSS content. Display only, not stored.
  }],
  
  // AI suggestions
  aiSummary: { type: String },
  aiRecommendations: [{ type: String }],

  // Scan provenance
  source: { type: String, enum: ["watch", "counsel", "manual"] },

}, { timestamps: true });

// Indexes for querying
AuditHistorySchema.index({ userId: 1, projectId: 1, createdAt: -1 });
AuditHistorySchema.index({ userId: 1, createdAt: -1 });
AuditHistorySchema.index({ urlId: 1, createdAt: -1 });

// SOC 2 — data retention policy: audit records expire after
// 90 days. Update expireAfterSeconds if retention policy changes.
AuditHistorySchema.index({ createdAt: 1 }, { expireAfterSeconds: 34_128_000 });

export default mongoose.models.AuditHistory || mongoose.model("AuditHistory", AuditHistorySchema);