"use client";

import Image from "next/image";
import { useSearch } from "@/lib/context/SearchContext";

export default function SidebarLogo() {
  const { open } = useSearch();

  return (
    <div className="flex items-center justify-between p-6 pb-4">
      <div>
        <Image
          src="/vira-logo-dark.svg"
          alt="Vira"
          width={80}
          height={32}
          className="dark:hidden"
        />
        <Image
          src="/vira-logo-light.svg"
          alt="Vira"
          width={80}
          height={32}
          className="hidden dark:block"
        />
      </div>
      <button
        onClick={open}
        title="Search (⌘K)"
        aria-label="Open search"
        className="w-7 h-7 flex items-center justify-center rounded-md transition-colors hover:opacity-70"
        style={{ color: "var(--ui-text-muted)" }}
      >
        <svg
          width="15"
          height="15"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <circle cx="11" cy="11" r="8" />
          <path strokeLinecap="round" d="M21 21l-4.35-4.35" />
        </svg>
      </button>
    </div>
  );
}
