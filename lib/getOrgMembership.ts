import { connectToDB } from "@/lib/mongoose";
import Membership from "@/models/Membership";

export async function getOrgMembership(userId: string, orgId: string) {
  await connectToDB();
  return Membership.findOne({ userId, orgId, status: "active" }).lean();
}
