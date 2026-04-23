"use client";

import { UserButton as ClerkUserButton } from "@clerk/nextjs";
import { useUser } from "@clerk/nextjs";

export default function UserButton() {
  const { user } = useUser();

  if (!user) return null;

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl
      hover:bg-vira-neutral-50 dark:hover:bg-white/5 transition-colors">
      <ClerkUserButton
        appearance={{
          elements: {
            avatarBox: "w-8 h-8",
          },
        }}
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black text-black dark:text-white truncate">
          {user.firstName || user.username || "User"}
        </p>
        <p className="text-[10px] text-vira-neutral-400 dark:text-zinc-500 truncate">
          {user.primaryEmailAddress?.emailAddress}
        </p>
      </div>
    </div>
  );
}