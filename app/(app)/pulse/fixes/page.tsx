"use client";

import { useUser } from "@clerk/nextjs";
import PulseFixesDashboard from "@/components/PulseFixesDashboard";

export default function FixesPage() {
  const { user } = useUser();
  if (!user) return null;
  return <PulseFixesDashboard userId={user.id} />;
}
