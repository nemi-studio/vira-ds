import { connectToDB } from "@/lib/mongoose";
import BrandPersonalityProfile from "@/models/BrandPersonalityProfile";

const DEFAULT_DIMENSIONS = [
  {
    axis: "formal ←→ playful",
    leftPole: "formal",
    rightPole: "playful",
    brandPosition: 0.5,
    tolerance: 0.25,
  },
  {
    axis: "minimal ←→ expressive",
    leftPole: "minimal",
    rightPole: "expressive",
    brandPosition: 0.5,
    tolerance: 0.25,
  },
  {
    axis: "warm ←→ cool",
    leftPole: "warm",
    rightPole: "cool",
    brandPosition: 0.5,
    tolerance: 0.25,
  },
  {
    axis: "technical ←→ human",
    leftPole: "technical",
    rightPole: "human",
    brandPosition: 0.5,
    tolerance: 0.25,
  },
  {
    axis: "bold ←→ refined",
    leftPole: "bold",
    rightPole: "refined",
    brandPosition: 0.5,
    tolerance: 0.25,
  },
];

/**
 * Creates a BrandPersonalityProfile with neutral defaults for the given project
 * if one does not already exist. Safe to call on every project creation.
 */
export async function seedDefaultBrandProfile(
  projectId: string,
  userId: string
): Promise<void> {
  try {
    await connectToDB();

    const existing = await BrandPersonalityProfile.findOne({ projectId, userId });
    if (existing) return;

    await BrandPersonalityProfile.create({
      projectId,
      userId,
      dimensions: DEFAULT_DIMENSIONS,
      visualLanguage: {
        descriptors: [],
        antiDescriptors: [],
      },
      channelTones: [
        {
          channel: "general",
          permittedTone: [],
          prohibitedTone: [],
        },
      ],
    });
  } catch (err) {
    // Seed failure must never block project creation
    console.error("[seedBrandProfile] failed to seed profile:", err);
  }
}
