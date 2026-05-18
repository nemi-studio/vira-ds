import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import BrandPersonalityProfile from "@/models/BrandPersonalityProfile";
import { sanitiseText } from "@/lib/sanitise";

// PUT /api/brand-profile/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { dimensions, visualLanguage, channelTones } = body;

  await connectToDB();

  const existing = await BrandPersonalityProfile.findOne({ _id: id, userId });
  if (!existing) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const update: Record<string, unknown> = {};

  if (dimensions !== undefined) {
    update.dimensions = dimensions.map((d: any) => ({
      axis: sanitiseText(d.axis, { maxLength: 200 }),
      leftPole: sanitiseText(d.leftPole, { maxLength: 100 }),
      rightPole: sanitiseText(d.rightPole, { maxLength: 100 }),
      brandPosition: Number(d.brandPosition ?? 0.5),
      tolerance: Number(d.tolerance ?? 0.25),
    }));
  }

  if (visualLanguage !== undefined) {
    update.visualLanguage = {
      descriptors: (visualLanguage.descriptors ?? []).map((s: string) =>
        sanitiseText(s, { maxLength: 100 })
      ),
      antiDescriptors: (visualLanguage.antiDescriptors ?? []).map((s: string) =>
        sanitiseText(s, { maxLength: 100 })
      ),
    };
  }

  if (channelTones !== undefined) {
    update.channelTones = channelTones.map((ct: any) => ({
      channel: sanitiseText(ct.channel, { maxLength: 100 }),
      permittedTone: (ct.permittedTone ?? []).map((s: string) =>
        sanitiseText(s, { maxLength: 100 })
      ),
      prohibitedTone: (ct.prohibitedTone ?? []).map((s: string) =>
        sanitiseText(s, { maxLength: 100 })
      ),
    }));
  }

  const updated = await BrandPersonalityProfile.findOneAndUpdate(
    { _id: id, userId },
    { $set: update },
    { new: true }
  ).lean();

  return NextResponse.json(updated);
}
