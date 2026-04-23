"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Dashboard",    icon: "▣" },
  { href: "/sandbox",   label: "Vira Console", icon: "◈" },
  { href: "/source",    label: "Source",       icon: "⬡" },
  { href: "/account",   label: "Account",      icon: "⚙" },
];

export default function Sidebar() {
  const pathname = usePathname();
  return (
    <ul className="space-y-0.5">
      {links.map(({ href, label, icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <li key={href}>
            <Link
              href={href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider transition-colors
                ${active
                  ? "bg-vira-primary-50 dark:bg-vira-primary-500/10 text-vira-primary-600 dark:text-vira-primary-400"
                  : "text-vira-neutral-500 dark:text-zinc-400 hover:bg-vira-neutral-50 dark:hover:bg-white/5 hover:text-black dark:hover:text-white"
                }`}
            >
              <span className="text-base leading-none">{icon}</span>
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}