"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import ThemeToggle from "@/components/ThemeToggle";

const links = [
  { href: "/dashboard", label: "Pulse",    icon: "bolt" },
  { href: "/counsel",   label: "Counsel",  icon: "play_arrow" },
  { href: "/memory",    label: "Memory",   icon: "memory" },
  { href: "/history",   label: "Watch",    icon: "visibility" },
  { href: "/account",   label: "Settings", icon: "settings" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { user } = useUser();

  const displayName = user?.fullName ?? user?.emailAddresses?.[0]?.emailAddress ?? "";
  const email = user?.emailAddresses?.[0]?.emailAddress ?? "";
  const initials = (user?.firstName?.charAt(0) ?? email.charAt(0) ?? "?").toUpperCase();

  return (
    <div className="flex flex-col h-full">
      {/* Nav links */}
      <ul className="flex-1 space-y-0.5">
        {links.map(({ href, label, icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <li key={href}>
              <Link
                href={href}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-colors
                  ${active
                    ? "bg-vira-primary-50 dark:bg-vira-primary-500/10 text-vira-primary-600 dark:text-vira-primary-400"
                    : "text-vira-neutral-500 dark:text-zinc-400 hover:bg-vira-neutral-50 dark:hover:bg-white/5 hover:text-black dark:hover:text-white"
                  }`}
              >
                <span className="material-icons text-[18px] leading-none">{icon}</span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Theme toggle */}
      <div className="flex items-center justify-between px-3 py-2 mt-2">
        <span className="text-xs font-semibold text-vira-neutral-400 dark:text-zinc-600">Theme</span>
        <ThemeToggle />
      </div>

      {/* User footer */}
      {user && (
        <div className="border-t border-vira-neutral-100 dark:border-white/5 pt-3 mt-1">
          <div className="flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-vira-neutral-50 dark:hover:bg-white/5 transition-colors cursor-pointer">
            <div className="w-7 h-7 rounded-full bg-vira-primary-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-black dark:text-white truncate leading-tight">
                {displayName}
              </p>
              <p className="text-xs text-vira-neutral-400 dark:text-zinc-500 truncate leading-tight">
                {email}
              </p>
            </div>
            <span className="material-icons text-[18px] text-vira-neutral-400 dark:text-zinc-600 flex-shrink-0">
              more_horiz
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
