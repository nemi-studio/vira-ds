import mongoose, { Schema } from "mongoose";

const UrlTargetSchema = new Schema(
  {
    userId:        { type: String, required: true, index: true },
    projectId:     { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    url:           { type: String, required: true },
    label:         { type: String, default: "" },
    addedAt:       { type: Date, default: Date.now },
    lastScannedAt: { type: Date },
    removedAt:     { type: Date, default: null },
  },
  { timestamps: true }
);

// Partial unique — enforce only on active records, allows multiple
// soft-deleted records with same (projectId, url) for fresh re-adds
UrlTargetSchema.index(
  { projectId: 1, url: 1 },
  { unique: true, partialFilterExpression: { removedAt: null } }
);
// Query pattern: list URLs for a user/project
UrlTargetSchema.index({ userId: 1, projectId: 1 });

const UrlTarget =
  mongoose.models.UrlTarget ||
  mongoose.model("UrlTarget", UrlTargetSchema);

export default UrlTarget;
