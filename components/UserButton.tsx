"use client";

import { UserButton as ClerkUserButton, useUser } from "@clerk/nextjs";

export default function UserButton() {
  const { user, isLoaded } = useUser();

  if (!isLoaded) {
    return (
      <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl">
        <div className="w-8 h-8 rounded-full bg-vira-neutral-200 dark:bg-zinc-700 animate-pulse" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="h-3 w-16 bg-vira-neutral-200 dark:bg-zinc-700 rounded animate-pulse" />
          <div className="h-2 w-24 bg-vira-neutral-200 dark:bg-zinc-700 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl
      hover:bg-vira-neutral-50 dark:hover:bg-white/5 transition-colors cursor-pointer">
      <ClerkUserButton
        appearance={{
          elements: {
            avatarBox: "w-8 h-8",
          },
        }}
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-black dark:text-white truncate">
          {user.firstName || user.username || "User"}
        </p>
        <p className="text-[10px] text-vira-neutral-500 dark:text-zinc-500 truncate">
          {user.primaryEmailAddress?.emailAddress}
        </p>
      </div>
    </div>
  );
}