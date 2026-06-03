// Load environment variables FIRST, before any imports
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env.local") });

import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error("ERROR: MONGODB_URI is not set in .env.local");
  process.exit(1);
}

// ── Inline model registration (mirrors production schemas) ────────────────────

const RuleSchema = new mongoose.Schema(
  {
    userId:    { type: String, required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    name:      { type: String, required: true },
    value:     { type: String },
    category:  { type: String },
  },
  { timestamps: true }
);

const AssetSchema = new mongoose.Schema(
  {
    userId:    { type: String, required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    name:      { type: String, required: true },
    category:  { type: String },
  },
  { timestamps: true }
);

const Rule  = mongoose.models.Rule  ?? mongoose.model("Rule",  RuleSchema);
const Asset = mongoose.models.Asset ?? mongoose.model("Asset", AssetSchema);

// ── Aggregation ───────────────────────────────────────────────────────────────

async function findDuplicates(model: mongoose.Model<any>, label: string) {
  // Group by {userId, projectId, name}, find clusters where count > 1
  const clusters = await model.aggregate([
    {
      $group: {
        _id:      { userId: "$userId", projectId: "$projectId", name: "$name" },
        count:    { $sum: 1 },
        docs:     { $push: { _id: "$_id", value: "$value", createdAt: "$createdAt" } },
      },
    },
    { $match: { count: { $gt: 1 } } },
    { $sort:  { count: -1 } },
  ]);

  // Sort the docs within each cluster by createdAt ascending
  const formatted = clusters.map((c: any) => ({
    userId:    c._id.userId,
    projectId: String(c._id.projectId),
    name:      c._id.name,
    count:     c.count,
    docs:      [...c.docs].sort(
      (a: any, b: any) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    ),
  }));

  const totalDocs       = await model.countDocuments();
  const duplicateDocs   = clusters.reduce((sum: number, c: any) => sum + (c.count - 1), 0);

  return {
    collection:          label,
    totalDocuments:      totalDocs,
    duplicateClusters:   clusters.length,
    totalDuplicateDocs:  duplicateDocs,
    clusters:            formatted,
  };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  await mongoose.connect(MONGODB_URI!, { bufferCommands: false });

  const [rules, assets] = await Promise.all([
    findDuplicates(Rule,  "Rule"),
    findDuplicates(Asset, "Asset"),
  ]);

  const report = {
    summary: {
      Rule: {
        totalDocuments:     rules.totalDocuments,
        duplicateClusters:  rules.duplicateClusters,
        totalDuplicateDocs: rules.totalDuplicateDocs,
      },
      Asset: {
        totalDocuments:     assets.totalDocuments,
        duplicateClusters:  assets.duplicateClusters,
        totalDuplicateDocs: assets.totalDuplicateDocs,
      },
    },
    Rule:  rules.clusters,
    Asset: assets.clusters,
  };

  console.log(JSON.stringify(report, null, 2));

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("Script failed:", err);
  process.exit(1);
});
