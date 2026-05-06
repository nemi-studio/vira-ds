import mongoose from "mongoose";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

const OrganisationSchema = new mongoose.Schema({
  name: { type: String, required: true },
  slug: { type: String, unique: true },
  ownerId: { type: String, required: true, index: true },
  stripeCustomerId: { type: String },
  stripeSubscriptionId: { type: String },
  plan: { type: String, enum: ["free", "pro", "enterprise"], default: "free" },
  createdAt: { type: Date, default: Date.now },
});


export { slugify };
export default mongoose.models.Organisation || mongoose.model("Organisation", OrganisationSchema);
