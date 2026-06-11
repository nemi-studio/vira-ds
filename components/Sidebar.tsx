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
      { id: "profile",  label: "Profile" },
      { id: "billing",  label: "Billing" },
    ],
  },
  {
    group: "WORKSPACE",
    items: [
      { id: "projects",     label: "Projects" },
      { id: "integrations", label: "Integrations" },
    ],
  },
  {
    group: "SECURITY",
    items: [
      { id: "activity", label: "Activity" },
    ],
  },
];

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

  const bg = active ? "var(--ui-fill-4)" : hovered ? "var(--ui-fill-2)" : "transparent";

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
          fontSize: "var(--text-secondary)",
          fontFamily: "var(--font-jakarta)",
          fontWeight: active ? 500 : 400,
          background: bg,
          transition: "background 150ms ease",
          boxSizing: "border-box",
        }}
      >
        <NavIcon iconName={icon} isActive={active} size={20} />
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
            background: "var(--ui-text-1)",
            color: "var(--ui-fill-1)",
            borderRadius: "6px",
            padding: "6px 10px",
            fontSize: "var(--text-small)",
            fontFamily: "var(--font-jakarta)",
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

// ── NavGroup ──────────────────────────────────────────────────────────────────

type NavGroupChild = { href: string; label: string };

function NavGroup({
  href,
  icon,
  label,
  children,
}: {
  href: string;
  icon: string;
  label: string;
  children: NavGroupChild[];
}) {
  const pathname = usePathname();
  const isParentActive = children.some(
    (c) => pathname === c.href || pathname.startsWith(c.href + "/")
  );

  const storageKey = `vira-nav-${label.toLowerCase()}-expanded`;

  const [expanded, setExpanded] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const stored = localStorage.getItem(storageKey);
    if (stored !== null) return stored === "1";
    return true;
  });

  useEffect(() => {
    if (isParentActive && !expanded) {
      setExpanded(true);
      localStorage.setItem(storageKey, "1");
    }
  }, [isParentActive]);

  function handleChevronClick() {
    const next = !expanded;
    setExpanded(next);
    localStorage.setItem(storageKey, next ? "1" : "0");
  }

  return (
    <div>
      {/* Parent row — outer div holds border/radius, Link + chevron are siblings */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          paddingLeft: "6px",
          borderLeft: isParentActive
            ? "2px solid var(--primary-500)"
            : "2px solid transparent",
          borderRadius: "8px",
          height: "40px",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <Link
          href={href}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "8px",
            flex: 1,
            height: "100%",
            textDecoration: "none",
            color: "var(--ui-text-1)",
            fontSize: "var(--text-secondary)",
            fontFamily: "var(--font-jakarta)",
            fontWeight: isParentActive ? 500 : 400,
          }}
        >
          <NavIcon iconName={icon} isActive={isParentActive} size={20} />
          <span>{label}</span>
        </Link>
        <button
          onClick={handleChevronClick}
          aria-expanded={expanded}
          aria-label={expanded ? `Collapse ${label}` : `Expand ${label}`}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "4px",
            marginRight: "4px",
            display: "flex",
            alignItems: "center",
            color: "var(--ui-text-2)",
          }}
        >
          <span
            style={{
              display: "inline-block",
              transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 120ms ease",
              fontSize: "var(--text-small)",
            }}
            aria-hidden
          >
            ›
          </span>
        </button>
      </div>

      {/* Children — collapsible */}
      {expanded && (
        <div
          role="group"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            paddingLeft: "30px",
            marginTop: "2px",
          }}
        >
          {children.map((child) => {
            const isChildActive = pathname === child.href;
            return (
              <Link
                key={child.href}
                href={child.href}
                style={{
                  display: "block",
                  padding: "6px 10px",
                  borderRadius: "6px",
                  color: isChildActive ? "var(--ui-text-1)" : "var(--ui-text-2)",
                  textDecoration: "none",
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  fontWeight: isChildActive ? 500 : 400,
                  background: isChildActive ? "var(--ui-fill-4)" : "transparent",
                }}
              >
                {child.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── SettingsNavLink ───────────────────────────────────────────────────────────

function SettingsNavLink({
  sectionId,
  label,
  active,
  onNavigate,
}: {
  sectionId: string;
  label: string;
  active: boolean;
  onNavigate: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const bg = active ? "var(--ui-fill-4)" : hovered ? "var(--ui-fill-2)" : "transparent";

  return (
    <a
      href={`/account#${sectionId}`}
      onClick={() => onNavigate(sectionId)}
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
        fontSize: "var(--text-secondary)",
        fontFamily: "var(--font-jakarta)",
        fontWeight: active ? 500 : 400,
        background: bg,
        transition: "background 150ms ease",
        boxSizing: "border-box",
      }}
    >
      {label}
    </a>
  );
}

// ── ProfileMenu ───────────────────────────────────────────────────────────────

function ProfileMenu({ onClose }: { onClose: () => void }) {
  const router = useRouter();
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
    gap: "10px",
    width: "100%",
    padding: "8px 12px",
    background: "none",
    border: "none",
    cursor: "pointer",
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-secondary)",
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
      <button
        style={itemStyle}
        onClick={() => { router.push("/account"); onClose(); }}
        onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "var(--ui-fill-3)")}
        onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "none")}
      >
        <Icon name="person" size={16} />
        Profile
      </button>

      <div style={{ padding: "4px 0 2px" }}>
        <div style={{ padding: "var(--0-25) var(--0-75) var(--0-375)", fontSize: "var(--text-small)", fontFamily: "var(--font-jakarta)", color: "var(--ui-text-2)", fontWeight: 500, letterSpacing: "0.08em" }}>
          Theme
        </div>
        <div style={{ display: "flex", gap: "4px", padding: "0 4px" }}>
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
                  padding: "6px",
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
              borderRadius: "6px",
              padding: "4px 8px",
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

      <div style={{ borderTop: "1px solid var(--ui-border)", margin: "6px 0" }} />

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
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            fontWeight: 500,
            color: "var(--color-vira-primary-500)",
          }}>
            {initials}
          </div>
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: "var(--text-secondary)", fontWeight: 500, fontFamily: "var(--font-jakarta)", color: "var(--ui-text-1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {displayName}
          </p>
          <p style={{ margin: 0, fontSize: "var(--text-small)", fontWeight: 400, fontFamily: "var(--font-jakarta)", color: "var(--ui-text-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {email}
          </p>
        </div>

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
  const [settingsBtnHovered, setSettingsBtnHovered] = useState(false);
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

  const settingsBg = settingsBtnHovered ? "var(--ui-fill-2)" : "transparent";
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
        <button
          type="button"
          onClick={openSearch}
          aria-label="Search"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            background: "var(--ui-fill-2)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-md)",
            /* --icon-button-size absent; 30px matches view-controls icon in Memory header */
            width: 30,
            height: 30,
            cursor: "pointer",
            color: "var(--ui-text-1)",
          }}
        >
          <span
            className="material-symbols-rounded"
            style={{
              fontVariationSettings: "'FILL' 0",
              fontSize: "var(--text-body)",
            }}
          >
            search
          </span>
        </button>
      </div>

      {/* ZONE 2 — Nav content (state-dependent) */}
      {sidebarState === "main" ? (

        /* ── Main nav ── */
        <div style={{ flex: "1 0 0", display: "flex", flexDirection: "column", padding: "8px 24px 0 24px", gap: "24px", overflow: "hidden" }}>
          <ProjectSelector />
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <NavGroup
              href="/pulse/overview"
              icon="electric_bolt"
              label="Pulse"
              children={[
                { href: "/pulse/overview", label: "Overview" },
                { href: "/pulse/watch",    label: "Watch" },
                { href: "/pulse/scans",    label: "Scans" },
                { href: "/pulse/fixes",    label: "Fixes" },
              ]}
            />
            <NavGroup
              href="/memory/tokens"
              icon="cognition"
              label="Memory"
              children={[
                { href: "/memory/tokens",         label: "Tokens" },
                { href: "/memory/composition",    label: "Composition" },
                { href: "/memory/design-profile", label: "Design Profile" },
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
              gap: "8px",
              padding: "8px",
              borderRadius: "8px",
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
              marginBottom: "4px",
            }}
          >
            <Icon name="arrow_back" size={20} />
            Settings
          </button>

          {/* Settings groups */}
          {SETTINGS_GROUPS.map(({ group, items }) => (
            <div key={group}>
              <div style={{ marginTop: "20px", marginBottom: "4px", padding: "0 8px" }}>
                <span style={{
                  fontSize: "var(--text-micro)",
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--ui-text-2)",
                  opacity: 0.6,
                  fontFamily: "var(--font-jakarta)",
                }}>
                  {group}
                </span>
              </div>
              {items.map(({ id, label }) => (
                <SettingsNavLink
                  key={id}
                  sectionId={id}
                  label={label}
                  active={activeSection === id}
                  onNavigate={setActiveSection}
                />
              ))}
            </div>
          ))}
        </div>

      )}

      {/* ZONE 3 — Settings link (main only) + User row */}
      <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "8px", flexShrink: 0 }}>
        {sidebarState === "main" && (
          <button
            onClick={enterSettings}
            onMouseEnter={() => setSettingsBtnHovered(true)}
            onMouseLeave={() => setSettingsBtnHovered(false)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px",
              borderRadius: "8px",
              height: "40px",
              width: "100%",
              background: settingsBg,
              border: "none",
              cursor: "pointer",
              color: "var(--ui-text-1)",
              fontSize: "var(--text-secondary)",
              fontFamily: "var(--font-jakarta)",
              fontWeight: 400,
              transition: "background 150ms ease",
              boxSizing: "border-box",
              textAlign: "left",
            }}
          >
            <Icon name="settings" size={20} />
            Settings
          </button>
        )}
        <UserRow />
      </div>

    </nav>
  );
}
