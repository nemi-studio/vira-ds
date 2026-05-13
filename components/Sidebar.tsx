"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { useSearch } from "@/lib/context/SearchContext";
import ProjectSelector from "@/components/ProjectSelector";
import { Icon } from "@/components/Icon";

// ── NavLink ───────────────────────────────────────────────────────────────────

function NavLink({
  href,
  icon,
  label,
}: {
  href: string;
  icon: string;
  label: string;
}) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(href + "/");
  const [hovered, setHovered] = useState(false);

  const bg = active
    ? "var(--ui-fill-4)"
    : hovered
    ? "var(--ui-fill-2)"
    : "transparent";

  return (
    <Link
      href={href}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "8px",
        borderRadius: "8px",
        height: "40px",
        width: "100%",
        textDecoration: "none",
        cursor: "pointer",
        color: "var(--ui-text-1)",
        fontSize: "14px",
        fontFamily: "var(--font-sans)",
        fontWeight: active ? 500 : 400,
        background: bg,
        transition: "background 150ms ease",
        boxSizing: "border-box",
      }}
    >
      <Icon name={icon} size={20} />
      {label}
    </Link>
  );
}

// ── UserProfile ───────────────────────────────────────────────────────────────

function UserProfile() {
  const { user } = useUser();
  if (!user) return null;

  const email = user.emailAddresses?.[0]?.emailAddress ?? "";
  const displayName = user.fullName ?? email;
  const initials =
    [user.firstName?.[0], user.lastName?.[0]].filter(Boolean).join("").toUpperCase() ||
    user.primaryEmailAddress?.emailAddress?.[0]?.toUpperCase() ||
    "?";
  const avatarUrl = user.imageUrl;
  const hasPhoto = !!avatarUrl && !avatarUrl.includes("gravatar");

  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: "8px",
      width: "100%",
    }}>
      {/* Avatar */}
      {hasPhoto ? (
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", flexShrink: 0, overflow: "hidden" }}>
          <Image src={avatarUrl} alt={displayName} width={40} height={40} style={{ objectFit: "cover" }} />
        </div>
      ) : (
        <div style={{
          width: "40px",
          height: "40px",
          borderRadius: "50%",
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "color-mix(in srgb, var(--color-vira-primary-500) 20%, transparent)",
          border: "1px solid color-mix(in srgb, var(--color-vira-primary-500) 40%, transparent)",
          fontFamily: "var(--font-sans)",
          fontSize: "14px",
          fontWeight: 500,
          color: "var(--color-vira-primary-500)",
        }}>
          {initials}
        </div>
      )}

      {/* Name + email */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{
          margin: 0,
          fontSize: "14px",
          fontWeight: 500,
          fontFamily: "var(--font-sans)",
          color: "var(--ui-text-1)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          {displayName}
        </p>
        <p style={{
          margin: 0,
          fontSize: "12px",
          fontWeight: 400,
          fontFamily: "var(--font-sans)",
          color: "var(--ui-text-2)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          {email}
        </p>
      </div>

      {/* More */}
      <Icon name="more_horiz" size={20} className="" />
    </div>
  );
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

export default function Sidebar() {
  const { open: openSearch } = useSearch();

  return (
    <nav style={{
      display: "flex",
      flexDirection: "column",
      height: "100vh",
      background: "var(--ui-fill-3)",
    }}>

      {/* ZONE 1 — Logo + Search */}
      <div style={{
        padding: "24px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexShrink: 0,
      }}>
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
          onClick={openSearch}
          aria-label="Search"
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "4px",
            color: "var(--ui-text-2)",
            display: "flex",
            alignItems: "center",
          }}
        >
          <Icon name="search" size={20} />
        </button>
      </div>

      {/* ZONE 2 — Project selector + Nav links */}
      <div style={{
        flex: "1 0 0",
        display: "flex",
        flexDirection: "column",
        padding: "8px 24px 0 24px",
        gap: "24px",
        overflow: "hidden",
      }}>
        <ProjectSelector />

        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: "4px",
        }}>
          <NavLink href="/dashboard" icon="electric_bolt" label="Pulse" />
          <NavLink href="/memory"    icon="cognition"     label="Memory" />
          <NavLink href="/counsel"   icon="send"          label="Counsel" />
          <NavLink href="/record"    icon="book_4"        label="Record" />
          {/* Record tab — stub page, replaces Fixes in the nav */}
          <NavLink href="/history"   icon="visibility"    label="Watch" />
        </div>
      </div>

      {/* ZONE 3 — Settings + User profile */}
      <div style={{
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        flexShrink: 0,
      }}>
        <NavLink href="/account" icon="settings" label="Settings" />
        <UserProfile />
      </div>

    </nav>
  );
}
