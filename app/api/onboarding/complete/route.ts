import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import mongoose from "mongoose";
import { connectToDB } from "@/lib/mongoose";
import User from "@/models/User";
import Organisation, { slugify } from "@/models/Organisation";
import Membership from "@/models/Membership";
import Project from "@/models/Project";
import { seedDefaultBrandProfile } from "@/lib/seedBrandProfile";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

const ERR = {
  unauthorized:   (msg = "Unauthorized")                     => NextResponse.json({ code: "UNAUTHORIZED",      message: msg }, { status: 401 }),
  invalidInput:   (field: string, message: string)           => NextResponse.json({ code: "INVALID_INPUT",     field, message }, { status: 400 }),
  orgNameTaken:   ()                                         => NextResponse.json({ code: "ORG_NAME_TAKEN",    field: "orgName", message: "This organisation name is already taken. Try another." }, { status: 409 }),
  failed:         ()                                         => NextResponse.json({ code: "ONBOARDING_FAILED", message: "Something went wrong. Please try again." }, { status: 500 }),
};

export async function POST(req: NextRequest) {
  let mongoSession: mongoose.ClientSession | null = null;

  try {
    const { userId } = await auth();
    const clerkUser = await currentUser();
    if (!userId || !clerkUser) return ERR.unauthorized();

    const body = await req.json();
    const orgName: string = (body.orgName ?? "").trim();
    const projectName: string = (body.projectName ?? "").trim();
    const inviteEmails: string[] = (body.inviteEmails ?? []).filter((e: string) => e.trim());

    if (!orgName)     return ERR.invalidInput("orgName",     "Organisation name is required.");
    if (!projectName) return ERR.invalidInput("projectName", "Project name is required.");
    for (const email of inviteEmails) {
      if (!isValidEmail(email)) return ERR.invalidInput("inviteEmails", `Invalid email address: ${email}`);
    }

    await connectToDB();

    mongoSession = await mongoose.connection.startSession();
    mongoSession.startTransaction();

    // Slug availability check — abort cleanly before any writes if taken.
    const slug = slugify(orgName);
    const slugConflict = await Organisation.findOne({ slug }).session(mongoSession);
    if (slugConflict) {
      await mongoSession.abortTransaction();
      return ERR.orgNameTaken();
    }

    // Upsert User, marking onboarding complete in the same operation.
    await User.findOneAndUpdate(
      { clerkId: userId },
      { $setOnInsert: { clerkId: userId }, $set: { onboardingComplete: true } },
      { upsert: true, new: true, session: mongoSession }
    );

    // Organisation
    const [org] = await Organisation.create(
      [{ name: orgName, slug, ownerId: userId }],
      { session: mongoSession }
    );

    // Owner membership
    const ownerEmail = (clerkUser.emailAddresses[0]?.emailAddress ?? "").toLowerCase();
    await Membership.create(
      [{ orgId: org._id, userId, email: ownerEmail, role: "owner", status: "active" }],
      { session: mongoSession }
    );

    // Project (first project is always default)
    const [project] = await Project.create(
      [{ userId, name: projectName, orgId: org._id, isDefault: true }],
      { session: mongoSession }
    );

    // Invite memberships — deduplicate and skip owner's own email.
    const seen = new Set<string>([ownerEmail]);
    for (const raw of inviteEmails) {
      const email = raw.trim().toLowerCase();
      if (seen.has(email)) continue;
      seen.add(email);
      await Membership.create(
        [{ orgId: org._id, userId: null, email, role: "member", status: "invited" }],
        { session: mongoSession }
      );
    }

    await mongoSession.commitTransaction();

    // Brand profile seed is idempotent and non-critical; run after commit.
    await seedDefaultBrandProfile(String(project._id), userId).catch((err) => {
      console.error("[onboarding-complete] brand profile seed failed (non-fatal):", err);
    });

    return NextResponse.json(
      { orgId: String(org._id), projectId: String(project._id) },
      { status: 200 }
    );
  } catch (err: any) {
    console.error("[onboarding-complete]", err);
    if (mongoSession) {
      try { await mongoSession.abortTransaction(); } catch { /* ignore abort errors */ }
    }
    // E11000 = Mongo duplicate key — most likely slug collision on concurrent submit.
    if (err.code === 11000) return ERR.orgNameTaken();
    return ERR.failed();
  } finally {
    if (mongoSession) mongoSession.endSession();
  }
}
