"use client";

import { useUser } from "@clerk/nextjs";
import PulseFixesDashboard from "@/components/PulseFixesDashboard";
import PageHeader from "@/components/PageHeader";

export default function FixesPage() {
  const { user } = useUser();
  if (!user) return null;
  return (
    <>
      <PageHeader primary="Pulse" secondary="Fixes" />
      <PulseFixesDashboard userId={user.id} />
    </>
  );
}
