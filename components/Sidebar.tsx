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
import { IconButton, NavIcon } from "@/components/ui";
import { TierPill } from "@/components/TierPill";
import type { Tier } from "@/lib/getTier";

type SidebarState = "main" | "settings";

const SETTINGS_GROUPS = [
  {
    group: "ACCOUNT",
    items: [
      { id: "profile",  label: "Profile", icon: "person" },
      { id: "billing",  label: "Billing", icon: "credit_card" },
    ],
  },
  {
    group: "WORKSPACE",
    items: [
      { id: "projects",     label: "Projects",     icon: "folder" },
      { id: "integrations", label: "Integrations", icon: "extension" },
    ],
  },
  {
    group: "SECURITY",
    items: [
      { id: "activity", label: "Activity", icon: "history" },
    ],
  },
];

// ── NavItem ───────────────────────────────────────────────────────────────────

function NavItem({
  icon,
  label,
  isActive,
  href,
  hashHref,
  onClick,
}: {
  icon: string;
  label: string;
  isActive: boolean;
  href?: string;       // route → next/link <Link> (SPA)
  hashHref?: string;   // hash anchor → native <a> (drives /account section switch)
  onClick?: () => void;
}) {
  const style: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "var(--0-5)",
    padding: "var(--0-375) var(--0-5)",
    borderRadius: "var(--radius-sm)",
    color: isActive ? "var(--ui-text-1)" : "var(--ui-text-2)",
    textDecoration: "none",
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-small)",
    fontWeight: isActive ? 500 : 400,
    background: isActive ? "var(--ui-fill-4)" : "transparent",
    transition: "background 120ms ease",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
    width: "100%",
    boxSizing: "border-box",
  };
  const hoverIn = (e: React.MouseEvent<HTMLElement>) => {
    if (!isActive) (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-2)";
  };
  const hoverOut = (e: React.MouseEvent<HTMLElement>) => {
    if (!isActive) (e.currentTarget as HTMLElement).style.background = "transparent";
  };
  const content = (
    <>
      <NavIcon iconName={icon} isActive={isActive} size={18} />
      <span>{label}</span>
    </>
  );

  if (href) {
    return (
      <Link href={href} aria-current={isActive ? "page" : undefined} style={style} onMouseEnter={hoverIn} onMouseLeave={hoverOut}>
        {content}
      </Link>
    );
  }
  if (hashHref) {
    return (
      <a href={hashHref} onClick={onClick} aria-current={isActive ? "page" : undefined} style={style} onMouseEnter={hoverIn} onMouseLeave={hoverOut}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-current={isActive ? "page" : undefined} style={style} onMouseEnter={hoverIn} onMouseLeave={hoverOut}>
      {content}
    </button>
  );
}

// ── NavGroup ──────────────────────────────────────────────────────────────────

type NavGroupChild = { href: string; label: string; icon: string };

function NavGroup({
  label,
  children,
}: {
  label: string;
  children: NavGroupChild[];
}) {
  const pathname = usePathname();

  return (
    <div>
      <div style={{ padding: "0 var(--0-5)", marginBottom: "var(--0-25)" }}>
        <span
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-micro)",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--ui-text-2)",
            opacity: 0.6,
          }}
        >
          {label}
        </span>
      </div>
      {children.map((child) => {
        const isActive =
          pathname === child.href || pathname.startsWith(child.href + "/");
        return (
          <NavItem
            key={child.href}
            icon={child.icon}
            label={child.label}
            href={child.href}
            isActive={isActive}
          />
        );
      })}
    </div>
  );
}

// ── ProfileMenu ───────────────────────────────────────────────────────────────

function ProfileMenu({ onClose }: { onClose: () => void }) {
  const clerk = useClerk();
  const { theme, setTheme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const [themeTooltip, setThemeTooltip] = useState<{ label: string; top: number; left: number } | null>(null);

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
    gap: "var(--0-5)",
    width: "100%",
    padding: "var(--0-375) var(--0-5)",
    background: "none",
    border: "none",
    cursor: "pointer",
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-small)",
    color: "var(--ui-text-2)",
    borderRadius: "var(--radius-sm)",
    textDecoration: "none",
    transition: "background 120ms ease",
    textAlign: "left",
    boxSizing: "border-box",
  };

  return (
    <div
      ref={ref}
      className="vira-dropdown-enter"
      style={{
        position: "absolute",
        bottom: "calc(100% + var(--0-5))",
        left: 0,
        right: 0,
        background: "var(--ui-fill-1)",
        border: "1px solid var(--ui-border)",
        borderRadius: "var(--radius-md)",
        padding: "var(--0-5)",
        zIndex: 200,
        boxShadow: "var(--shadow-popover)",
      }}
    >
      <Link
        href="/account#profile"
        onClick={onClose}
        style={itemStyle}
        onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "var(--ui-fill-2)")}
        onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "none")}
      >
        <NavIcon iconName="person" isActive={false} size={18} />
        Profile
      </Link>

      <div style={{ padding: "var(--0-25) 0 var(--0-125)" }}>
        <div style={{ padding: "var(--0-25) var(--0-5) var(--0-375)", fontSize: "var(--text-small)", fontFamily: "var(--font-jakarta)", color: "var(--ui-text-2)", fontWeight: 500, letterSpacing: "0.08em" }}>
          Theme
        </div>
        <div style={{ display: "flex", gap: "var(--0-25)", padding: "0 var(--0-25)" }}>
          {([
            { t: "light", icon: "light_mode", label: "Light" },
            { t: "dark", icon: "dark_mode", label: "Dark" },
            { t: "system", icon: "contrast", label: "System" },
          ] as const).map(({ t, icon, label }) => {
            const active = theme === t;
            return (
              <button
                key={t}
                onClick={() => setTheme(t)}
                onMouseEnter={(e) => {
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  setThemeTooltip({ label, top: rect.top - 8, left: rect.left + rect.width / 2 });
                }}
                onMouseLeave={() => setThemeTooltip(null)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "var(--0-375)",
                  borderRadius: "var(--chip-radius)",
                  border: active ? "none" : "var(--chip-border-width) solid var(--ui-border)",
                  background: active ? "var(--ui-text-1)" : "var(--ui-fill-3)",
                  color: active ? "var(--ui-fill-1)" : "var(--ui-text-2)",
                  cursor: "pointer",
                  lineHeight: 1,
                }}
              >
                <span className="material-symbols-rounded" style={{ fontSize: "16px" }}>{icon}</span>
              </button>
            );
          })}
        </div>
        {themeTooltip && (
          <div
            role="tooltip"
            style={{
              position: "fixed",
              top: themeTooltip.top,
              left: themeTooltip.left,
              transform: "translate(-50%, -100%)",
              background: "var(--ui-text-1)",
              color: "var(--ui-fill-1)",
              borderRadius: "var(--radius-sm)",
              padding: "var(--0-25) var(--0-5)",
              fontSize: "var(--text-small)",
              fontFamily: "var(--font-jakarta)",
              whiteSpace: "nowrap",
              zIndex: 9999,
              pointerEvents: "none",
            }}
          >
            {themeTooltip.label}
          </div>
        )}
      </div>

      <div style={{ borderTop: "1px solid var(--ui-border)", margin: "var(--0-375) 0" }} />

      <button
        style={itemStyle}
        onClick={() => { clerk.signOut({ redirectUrl: "/sign-in" }); onClose(); }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.background = "var(--color-destructive-subtle)";
          (e.currentTarget as HTMLElement).style.color = "var(--color-destructive)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = "none";
          (e.currentTarget as HTMLElement).style.color = "var(--ui-text-2)";
        }}
      >
        <Icon name="logout" size={18} />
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
  const firstName = user.firstName ?? displayName.split(" ")[0] ?? email;
  const initials =
    [user.firstName?.[0], user.lastName?.[0]].filter(Boolean).join("").toUpperCase() ||
    user.primaryEmailAddress?.emailAddress?.[0]?.toUpperCase() ||
    "?";
  const avatarUrl = user.imageUrl;

  return (
    <div style={{ position: "relative" }}>
      {menuOpen && <ProfileMenu onClose={() => setMenuOpen(false)} />}
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--0-5)",
        width: "100%",
      }}>
      <Link
        href="/account#profile"
        aria-label="Open account settings"
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = "0 0 0 2px var(--ui-fill-4)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = "none"; }}
        style={{
          display: "block",
          width: 40,
          height: 40,
          borderRadius: "50%",
          flexShrink: 0,
          transition: "box-shadow 120ms ease",
        }}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            width={40}
            height={40}
            style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", display: "block" }}
          />
        ) : (
          <div style={{
            width: 40,
            height: 40,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "color-mix(in srgb, var(--primary-500) 20%, transparent)",
            border: "1px solid color-mix(in srgb, var(--primary-500) 40%, transparent)",
            color: "var(--primary-500)",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            fontWeight: 500,
          }}>
            {initials}
          </div>
        )}
      </Link>
      <span style={{
        flex: 1,
        minWidth: 0,
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-secondary)",
        fontWeight: 500,
        color: "var(--ui-text-1)",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}>
        {firstName}
      </span>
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
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarState, setSidebarState] = useState<SidebarState>("main");
  const [activeSection, setActiveSection] = useState<string>("profile");
  const [backBtnHovered, setBackBtnHovered] = useState(false);

  const [tier, setTier] = useState<Tier | null>(null);

  useEffect(() => {
    fetch("/api/subscription")
      .then(async (res) => {
        if (!res.ok) { setTier("free"); return; }
        const data = await res.json();
        const plan = data?.plan;
        if (plan === "pro" || plan === "enterprise") {
          setTier(plan);
        } else {
          setTier("free");
        }
      })
      .catch(() => {
        // Network/server error — leave tier null, render no pill.
      });
  }, []);

  const prevPathname = useRef(pathname);

  // On mount: enter settings panel if page loaded directly at /account.
  useEffect(() => {
    if (window.location.pathname !== "/account") return;
    setSidebarState("settings");
  }, []);

  // On navigation: enter settings panel when arriving at /account from another page.
  // Also reads the hash on entry to cover cross-page nav with a hash already in the URL
  // (e.g. /memory → /account#projects). Effect C's listeners handle subsequent same-page
  // hash changes but don't fire on initial route entry.
  // prevPathname guards against re-triggering when the back button stays on /account.
  useEffect(() => {
    if (pathname === "/account" && prevPathname.current !== "/account") {
      setSidebarState("settings");
      const hash = window.location.hash.slice(1);
      const validIds = SETTINGS_GROUPS.flatMap((g) => g.items).map((i) => i.id);
      if (validIds.includes(hash)) setActiveSection(hash);
    }
    prevPathname.current = pathname;
  }, [pathname]);

  // Sync activeSection from URL hash — single source of truth, no query param reading.
  useEffect(() => {
    const validIds = SETTINGS_GROUPS.flatMap((g) => g.items).map((i) => i.id);
    function readHash() {
      const hash = window.location.hash.slice(1);
      if (validIds.includes(hash)) setActiveSection(hash);
    }
    readHash();
    window.addEventListener("hashchange", readHash);
    window.addEventListener("popstate", readHash);
    return () => {
      window.removeEventListener("hashchange", readHash);
      window.removeEventListener("popstate", readHash);
    };
  }, []);

  function enterSettings() {
    setSidebarState("settings");
    router.push("/account");
  }

  const backBg = backBtnHovered ? "var(--ui-fill-2)" : "transparent";

  return (
    <nav style={{ display: "flex", flexDirection: "column", height: "100vh", background: "var(--ui-fill-3)" }}>

      {/* ZONE 1 — Logo + Search (always visible) */}
      <div style={{ padding: "24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-75)" }}>
          <Image src="/vira-logo-dark.svg" alt="Vira" width={80} height={32} className="dark:hidden" />
          <Image src="/vira-logo-light.svg" alt="Vira" width={80} height={32} className="hidden dark:block" />
          {tier && <TierPill tier={tier} />}
        </div>
        <IconButton icon="search" variant="boxed" onClick={openSearch} title="Search" />
      </div>

      {/* ZONE 2 — Nav content (state-dependent) */}
      {sidebarState === "main" ? (

        /* ── Main nav ── */
        <div style={{ flex: "1 0 0", display: "flex", flexDirection: "column", padding: "8px 24px 0 24px", gap: "24px", overflow: "hidden" }}>
          <ProjectSelector />
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--1)" }}>
            <NavGroup
              label="Pulse"
              children={[
                { href: "/pulse/overview", label: "Overview", icon: "dashboard" },
                { href: "/pulse/watch",    label: "Watch",    icon: "visibility" },
                { href: "/pulse/scans",    label: "Scans",    icon: "radar" },
                { href: "/pulse/fixes",    label: "Fixes",    icon: "build" },
              ]}
            />
            <NavGroup
              label="Memory"
              children={[
                { href: "/memory/tokens",         label: "Tokens",         icon: "tag" },
                { href: "/memory/composition",    label: "Composition",    icon: "view_module" },
                { href: "/memory/design-profile", label: "Design Profile", icon: "fingerprint" },
              ]}
            />
          </div>
        </div>

      ) : (

        /* ── Settings nav ── */
        <div style={{ flex: "1 0 0", display: "flex", flexDirection: "column", padding: "8px 24px 0 24px", overflowY: "auto" }}>

          {/* Back arrow row */}
          <button
            onClick={() => setSidebarState("main")}
            onMouseEnter={() => setBackBtnHovered(true)}
            onMouseLeave={() => setBackBtnHovered(false)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--0-5)",
              padding: "var(--0-5)",
              borderRadius: "var(--radius-sm)",
              height: "40px",
              width: "100%",
              background: backBg,
              border: "none",
              cursor: "pointer",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              fontWeight: 600,
              color: "var(--ui-text-1)",
              transition: "background 150ms ease",
              boxSizing: "border-box",
              marginBottom: "var(--0-25)",
            }}
          >
            <Icon name="arrow_back" size={20} />
            Settings
          </button>

          {/* Settings groups */}
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--1)" }}>
            {SETTINGS_GROUPS.map(({ group, items }) => (
              <div key={group}>
                <div style={{ padding: "0 var(--0-5)", marginBottom: "var(--0-25)" }}>
                  <span style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-micro)",
                    fontWeight: 600,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "var(--ui-text-2)",
                    opacity: 0.6,
                  }}>
                    {group}
                  </span>
                </div>
                {items.map(({ id, label, icon }) => (
                  <NavItem
                    key={id}
                    icon={icon}
                    label={label}
                    isActive={activeSection === id}
                    hashHref={`/account#${id}`}
                    onClick={() => setActiveSection(id)}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

      )}

      {/* ZONE 3 — Settings link (main only) + User row */}
      <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "var(--0-5)", flexShrink: 0 }}>
        {sidebarState === "main" && (
          <NavItem
            icon="settings"
            label="Settings"
            onClick={enterSettings}
            isActive={pathname === "/account"}
          />
        )}
        <UserRow />
      </div>

    </nav>
  );
}
