import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import BrandPersonalityProfile from "@/models/BrandPersonalityProfile";
import { validateProjectAccess } from "@/lib/validateProject";
import { sanitiseText } from "@/lib/sanitise";

// GET /api/brand-profile?projectId=
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const projectId = req.nextUrl.searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });

  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();
  const profile = await BrandPersonalityProfile.findOne({ projectId, userId }).lean();

  return NextResponse.json(profile ?? null);
}

// POST /api/brand-profile
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { projectId, dimensions, visualLanguage, channelTones } = body;

  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });

  const deny = await validateProjectAccess(userId, projectId);
  if (deny) return deny;

  await connectToDB();

  // Upsert — each project has at most one profile
  const existing = await BrandPersonalityProfile.findOne({ projectId, userId });
  if (existing) {
    return NextResponse.json(
      { error: "A brand profile already exists for this project. Use PUT to update it." },
      { status: 409 }
    );
  }

  const sanitisedDimensions = (dimensions ?? []).map((d: any) => ({
    axis: sanitiseText(d.axis, { maxLength: 200 }),
    leftPole: sanitiseText(d.leftPole, { maxLength: 100 }),
    rightPole: sanitiseText(d.rightPole, { maxLength: 100 }),
    brandPosition: Number(d.brandPosition ?? 0.5),
    tolerance: Number(d.tolerance ?? 0.25),
  }));

  const sanitisedVisualLanguage = {
    descriptors: (visualLanguage?.descriptors ?? []).map((s: string) =>
      sanitiseText(s, { maxLength: 100 })
    ),
    antiDescriptors: (visualLanguage?.antiDescriptors ?? []).map((s: string) =>
      sanitiseText(s, { maxLength: 100 })
    ),
  };

  const sanitisedChannelTones = (channelTones ?? []).map((ct: any) => ({
    channel: sanitiseText(ct.channel, { maxLength: 100 }),
    permittedTone: (ct.permittedTone ?? []).map((s: string) =>
      sanitiseText(s, { maxLength: 100 })
    ),
    prohibitedTone: (ct.prohibitedTone ?? []).map((s: string) =>
      sanitiseText(s, { maxLength: 100 })
    ),
  }));

  const profile = await BrandPersonalityProfile.create({
    userId,
    projectId,
    dimensions: sanitisedDimensions,
    visualLanguage: sanitisedVisualLanguage,
    channelTones: sanitisedChannelTones,
  });

  return NextResponse.json(profile, { status: 201 });
}
