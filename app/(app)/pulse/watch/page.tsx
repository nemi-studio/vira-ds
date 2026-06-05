"use client";

import { useUser } from "@clerk/nextjs";
import { WatchDashboard } from "@/components/WatchDashboard";

export default function WatchPage() {
  const { user } = useUser();
  if (!user) return null;
  return <WatchDashboard userId={user.id} />;
}
