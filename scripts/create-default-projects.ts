// Load environment variables FIRST, before any imports
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env.local") });

// NOW import everything else
import mongoose from "mongoose";

// Define schemas inline to avoid import issues
const ProjectSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String },
  isDefault: { type: Boolean, default: false },
}, { timestamps: true });

const RuleSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", index: true },
  name: { type: String, required: true },
  value: { type: String, required: true },
  category: { type: String },
  description: { type: String },
  property: { type: String },
}, { timestamps: true });

const AssetSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", index: true },
  name: { type: String, required: true },
  category: { type: String },
  fileUrl: { type: String, required: true },
  fileHash: { type: String, required: true },
  fileSize: { type: Number, required: true },
  mimeType: { type: String, required: true },
  width: { type: Number },
  height: { type: Number },
  dominantColors: [{ type: String }],
  usageGuidelines: { type: String },
  tags: [{ type: String }],
}, { timestamps: true });

const SubscriptionSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  stripeCustomerId: { type: String, required: true },
  stripeSubscriptionId: { type: String },
  stripePriceId: { type: String },
  plan: { type: String, enum: ["free", "pro", "enterprise"], default: "free" },
  status: { type: String, enum: ["active", "canceled", "past_due", "trialing"], default: "active" },
  currentPeriodEnd: { type: Date },
  projectLimit: { type: Number, default: 1 },
}, { timestamps: true });

const Project = mongoose.models.Project || mongoose.model("Project", ProjectSchema);
const Rule = mongoose.models.Rule || mongoose.model("Rule", RuleSchema);
const Asset = mongoose.models.Asset || mongoose.model("Asset", AssetSchema);
const Subscription = mongoose.models.Subscription || mongoose.model("Subscription", SubscriptionSchema);

async function createDefaultProjects() {
  try {
    // Connect to MongoDB
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI not found in environment variables");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log("✅ Connected to MongoDB");

    console.log("🔄 Finding users without projects...");

    // Get all unique userIds from Rules and Assets (filter out null/undefined/empty)
    const ruleUsers = await Rule.distinct("userId");
    const assetUsers = await Asset.distinct("userId");
    const allUsers = [...new Set([...ruleUsers, ...assetUsers])].filter(
      id => id != null && id !== ""
    );

    console.log(`📊 Found ${allUsers.length} users`);

    if (allUsers.length === 0) {
      console.log("ℹ️  No users found with rules or assets");
      await mongoose.disconnect();
      process.exit(0);
    }

    for (const userId of allUsers) {
      // Double check userId is valid
      if (!userId || userId === "") {
        console.log(`⚠️  Skipping invalid userId: ${userId}`);
        continue;
      }

      // Check if user already has a project
      const existingProject = await Project.findOne({ userId });

      if (existingProject) {
        console.log(`✅ User ${userId} already has project: ${existingProject.name}`);
        continue;
      }

      // Create default project
      const defaultProject = await Project.create({
        userId,
        name: "Default Project",
        description: "Your default workspace",
        isDefault: true,
      });

      console.log(`✨ Created default project for user ${userId}`);

      // Update all rules to use this project
      const ruleUpdateResult = await Rule.updateMany(
        { userId, projectId: { $exists: false } },
        { $set: { projectId: defaultProject._id } }
      );

      // Update all assets to use this project
      const assetUpdateResult = await Asset.updateMany(
        { userId, projectId: { $exists: false } },
        { $set: { projectId: defaultProject._id } }
      );

      console.log(`  📝 Updated ${ruleUpdateResult.modifiedCount} rules`);
      console.log(`  🎨 Updated ${assetUpdateResult.modifiedCount} assets`);

      // Create free subscription if doesn't exist
      const existingSubscription = await Subscription.findOne({ userId });
      if (!existingSubscription) {
        await Subscription.create({
          userId,
          stripeCustomerId: `temp_${userId}`,
          plan: "free",
          status: "active",
          projectLimit: 1,
        });
        console.log(`  💳 Created free subscription`);
      }
    }

    console.log("✅ Migration complete!");
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error("❌ Migration failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

createDefaultProjects();