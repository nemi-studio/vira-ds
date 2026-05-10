"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";

const links = [
  { href: "/dashboard", label: "Pulse",    icon: "bolt" },
  { href: "/counsel",   label: "Counsel",  icon: "play_arrow" },
  { href: "/fixes",     label: "Fixes",    icon: "auto_fix_high" },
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
                className="flex items-center gap-3 px-3 py-2 transition-colors"
                style={
                  active
                    ? {
                        background: "var(--ui-bg-3)",
                        color: "var(--ui-text-1)",
                        borderRadius: "var(--radius-xs)",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-body-3)",
                        fontWeight: 500,
                      }
                    : {
                        color: "var(--ui-text-muted)",
                        borderRadius: "var(--radius-xs)",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-body-3)",
                        fontWeight: 500,
                      }
                }
              >
                <span className="material-icons text-[18px] leading-none">{icon}</span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>

      {/* User footer */}
      {user && (
        <div className="border-t pt-3 mt-1" style={{ borderColor: "var(--color-border)" }}>
          <div
            className="flex items-center gap-2.5 px-2 py-2 rounded-md cursor-pointer transition-colors hover:bg-[var(--ui-bg-3)]"
          >
            <div className="w-7 h-7 rounded-full bg-vira-primary-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p
                className="text-xs font-semibold truncate leading-tight"
                style={{ color: "var(--ui-text-1)" }}
              >
                {displayName}
              </p>
              <p
                className="text-xs truncate leading-tight"
                style={{ color: "var(--ui-text-muted)" }}
              >
                {email}
              </p>
            </div>
            <span
              className="material-icons text-[18px] flex-shrink-0"
              style={{ color: "var(--ui-text-muted)" }}
            >
              more_horiz
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
