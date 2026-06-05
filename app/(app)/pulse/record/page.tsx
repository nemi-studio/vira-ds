"use client";

import { useUser } from "@clerk/nextjs";
import RecordDashboard from "@/components/RecordDashboard";

export default function RecordPage() {
  const { user } = useUser();
  if (!user) return null;
  return <RecordDashboard userId={user.id} />;
}
