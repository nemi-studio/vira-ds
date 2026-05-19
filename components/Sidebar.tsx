"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useUser, useClerk } from "@clerk/nextjs";
import { useTheme } from "next-themes";
import { useSearch } from "@/lib/context/SearchContext";
import ProjectSelector from "@/components/ProjectSelector";
import { Icon } from "@/components/Icon";

// ── NavLink ───────────────────────────────────────────────────────────────────

function NavLink({
  href,
  icon,
  label,
  tooltip,
}: {
  href: string;
  icon: string;
  label: string;
  tooltip?: string;
}) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(href + "/");
  const [hovered, setHovered] = useState(false);
  const [tooltipPos, setTooltipPos] = useState<{ top: number; left: number } | null>(null);

  const bg = active
    ? "var(--ui-fill-4)"
    : hovered
    ? "var(--ui-fill-2)"
    : "transparent";

  return (
    <>
      <Link
        href={href}
        onMouseEnter={(e) => {
          setHovered(true);
          if (tooltip) {
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setTooltipPos({ top: rect.top + rect.height / 2, left: rect.right + 10 });
          }
        }}
        onMouseLeave={() => { setHovered(false); setTooltipPos(null); }}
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
      {tooltipPos && tooltip && (
        <div
          role="tooltip"
          style={{
            position: "fixed",
            top: tooltipPos.top,
            left: tooltipPos.left,
            transform: "translateY(-50%)",
            background: "#1a1a1a",
            color: "#fff",
            borderRadius: "6px",
            padding: "6px 10px",
            fontSize: "12px",
            fontFamily: "var(--font-sans)",
            whiteSpace: "nowrap",
            zIndex: 9999,
            pointerEvents: "none",
          }}
        >
          {tooltip}
        </div>
      )}
    </>
  );
}

// ── ProfileMenu ───────────────────────────────────────────────────────────────

function ProfileMenu({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const clerk = useClerk();
  const { theme, setTheme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClick);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleClick);
    };
  }, [onClose]);

  const itemStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    width: "100%",
    padding: "8px 12px",
    background: "none",
    border: "none",
    cursor: "pointer",
    fontFamily: "var(--font-sans)",
    fontSize: "14px",
    color: "var(--ui-text-1)",
    borderRadius: "8px",
    textAlign: "left",
    boxSizing: "border-box",
  };

  return (
    <div
      ref={ref}
      className="vira-dropdown-enter"
      style={{
        position: "absolute",
        bottom: "calc(100% + 8px)",
        left: 0,
        right: 0,
        background: "var(--ui-fill-1)",
        border: "1px solid var(--ui-border)",
        borderRadius: "12px",
        padding: "6px",
        zIndex: 200,
        boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
      }}
    >
      {/* Profile */}
      <button
        style={itemStyle}
        onClick={() => { router.push("/account"); onClose(); }}
        onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "var(--ui-fill-3)")}
        onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "none")}
      >
        <Icon name="person" size={16} />
        Profile
      </button>

      {/* Theme */}
      <div style={{ padding: "4px 0 2px" }}>
        <div style={{ padding: "4px 12px 6px", fontSize: "11px", fontFamily: "var(--font-sans)", color: "var(--ui-text-muted)", fontWeight: 500, letterSpacing: "0.04em" }}>
          Theme
        </div>
        <div style={{ display: "flex", gap: "4px", padding: "0 4px" }}>
          {(["light", "dark", "system"] as const).map((t) => {
            const active = theme === t;
            return (
              <button
                key={t}
                onClick={() => setTheme(t)}
                style={{
                  flex: 1,
                  padding: "5px 0",
                  borderRadius: "6px",
                  border: `1px solid ${active ? "var(--ui-text-1)" : "var(--ui-border)"}`,
                  background: active ? "var(--ui-text-1)" : "transparent",
                  color: active ? "var(--ui-fill-1)" : "var(--ui-text-2)",
                  fontFamily: "var(--font-sans)",
                  fontSize: "12px",
                  fontWeight: active ? 500 : 400,
                  cursor: "pointer",
                  textTransform: "capitalize",
                }}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ borderTop: "1px solid var(--ui-border)", margin: "6px 0" }} />

      {/* Sign out */}
      <button
        style={{ ...itemStyle, color: "var(--ui-text-2)" }}
        onClick={() => { clerk.signOut({ redirectUrl: "/sign-in" }); onClose(); }}
        onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "var(--ui-fill-3)")}
        onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "none")}
      >
        <Icon name="logout" size={16} />
        Sign out
      </button>
    </div>
  );
}

// ── UserRow ───────────────────────────────────────────────────────────────────

function UserRow() {
  const { user } = useUser();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user) return null;

  const email = user.emailAddresses?.[0]?.emailAddress ?? "";
  const displayName = user.fullName ?? email;
  const initials =
    [user.firstName?.[0], user.lastName?.[0]].filter(Boolean).join("").toUpperCase() ||
    user.primaryEmailAddress?.emailAddress?.[0]?.toUpperCase() ||
    "?";
  const avatarUrl = user.imageUrl;

  return (
    <div style={{ position: "relative" }}>
      {menuOpen && <ProfileMenu onClose={() => setMenuOpen(false)} />}

      <div style={{ display: "flex", alignItems: "center", gap: "8px", width: "100%" }}>
        {/* Avatar */}
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            width={40}
            height={40}
            style={{ width: "40px", height: "40px", borderRadius: "50%", objectFit: "cover", flexShrink: 0, display: "block" }}
          />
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

        {/* ··· button */}
        <button
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="User menu"
          style={{
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "28px",
            height: "28px",
            borderRadius: "6px",
            background: menuOpen ? "var(--ui-fill-4)" : "transparent",
            border: "none",
            cursor: "pointer",
            color: "var(--ui-text-2)",
            transition: "background 150ms ease",
          }}
          onMouseEnter={(e) => { if (!menuOpen) (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-2)"; }}
          onMouseLeave={(e) => { if (!menuOpen) (e.currentTarget as HTMLElement).style.background = "transparent"; }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <circle cx="3" cy="8" r="1.5" />
            <circle cx="8" cy="8" r="1.5" />
            <circle cx="13" cy="8" r="1.5" />
          </svg>
        </button>
      </div>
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
          <NavLink href="/dashboard" icon="electric_bolt" label="Pulse"   tooltip="Your brand health overview and audit history" />
          <NavLink href="/memory"    icon="cognition"     label="Memory"  tooltip="Your design tokens and brand rules" />
          <NavLink href="/counsel"   icon="send"          label="Counsel" tooltip="Ask Vira anything about your brand" />
          <NavLink href="/record"    icon="book_4"        label="Record"  tooltip="Suggested fixes from your audits" />
          <NavLink href="/history"   icon="visibility"    label="Watch"   tooltip="Scheduled monitoring of your live URLs" />
        </div>
      </div>

      {/* ZONE 3 — Settings + User row */}
      <div style={{
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        flexShrink: 0,
      }}>
        <NavLink href="/account" icon="settings" label="Settings" />
        <UserRow />
      </div>

    </nav>
  );
}
