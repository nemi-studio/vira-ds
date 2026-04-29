import { config } from "dotenv";
import { resolve } from "path";

// Load environment variables from .env.local
config({ path: resolve(process.cwd(), ".env.local") });

import { connectToDB } from "@/lib/mongoose";
import Project from "@/models/Project";
import Rule from "@/models/Rule";
import Asset from "@/models/Asset";
import Subscription from "@/models/Subscription";

async function createDefaultProjects() {
  await connectToDB();

  console.log("🔄 Finding users without projects...");

  // Get all unique userIds from Rules
  const ruleUsers = await Rule.distinct("userId");
  const assetUsers = await Asset.distinct("userId");
  const allUsers = [...new Set([...ruleUsers, ...assetUsers])];

  console.log(`📊 Found ${allUsers.length} users`);

  for (const userId of allUsers) {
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
  process.exit(0);
}

createDefaultProjects().catch((error) => {
  console.error("❌ Migration failed:", error);
  process.exit(1);
});