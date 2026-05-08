"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useProject } from "@/lib/context/ProjectContext";

// TODO: Replace with real Figma community plugin ID before launch
const FIGMA_PLUGIN_URL = "https://www.figma.com/community/plugin/vira-design-system";

interface Rule {
  _id: string;
  name: string;
  value: string;
  category: string;
  description?: string;
  updatedAt?: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  Colors: "bg-vira-primary-50 text-vira-primary-700 dark:bg-vira-primary-500/10 dark:text-vira-primary-400",
  Typography: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400",
  Spacing: "bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-400",
  Layout: "bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400",
};

function getCategoryColor(cat: string) {
  return CATEGORY_COLORS[cat] ?? "bg-vira-neutral-100 text-vira-neutral-600 dark:bg-white/5 dark:text-zinc-400";
}

function relativeTime(date: Date): string {
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function MemoryPage() {
  const { projectId } = useProject();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showImportMenu, setShowImportMenu] = useState(false);
  const importMenuRef = useRef<HTMLDivElement>(null);

  // Figma banner
  const [bannerCollapsed, setBannerCollapsed] = useState(false);
  const bannerRef = useRef<HTMLDivElement>(null);

  // Sync from Figma notice
  const [showSyncNotice, setShowSyncNotice] = useState(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modals
  const [showNewModal, setShowNewModal] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  // New rule form
  const [newRule, setNewRule] = useState({
    category: "colors",
    rule: "",
    severity: "error",
  });

  // Bulk import
  const [bulkText, setBulkText] = useState("");

  // Filter state
  const [filterText, setFilterText] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");

  const FILTER_CATEGORIES = ["All", "Colors", "Typography", "Spacing", "Layout", "Other"];

  // Load banner collapse state from localStorage
  useEffect(() => {
    setBannerCollapsed(localStorage.getItem("vira-figma-banner-collapsed") === "1");
  }, []);

  useEffect(() => {
    if (projectId) fetchRules();
    else setLoading(false);
  }, [projectId]);

  useEffect(() => {
    setFilterText("");
    setFilterCategory("All");
  }, [projectId]);

  // Close import menu and sync notice on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (importMenuRef.current && !importMenuRef.current.contains(e.target as Node)) {
        setShowImportMenu(false);
        setShowSyncNotice(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Cleanup sync notice timer on unmount
  useEffect(() => {
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, []);

  async function fetchRules() {
    try {
      if (!projectId) { setLoading(false); return; }
      const res = await fetch(`/api/rules?projectId=${projectId}`, { credentials: "include" });
      const data = await res.json();
      setRules(data);
    } catch (err) {
      console.error("Failed to fetch rules:", err);
    } finally {
      setLoading(false);
    }
  }

  async function createRule() {
    if (!newRule.rule.trim()) return;
    try {
      if (!projectId) { alert("Please select a project first"); return; }
      const res = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...newRule, projectId }),
      });
      if (!res.ok) throw new Error("Failed to create rule");
      await fetchRules();
      setShowNewModal(false);
      setNewRule({ category: "colors", rule: "", severity: "error" });
    } catch (err) {
      console.error("Failed to create rule:", err);
    }
  }

  const CSS_VAR_RE = /^--([^:]+):\s*(.+?);?\s*$/;

  function normalizeCssVarName(raw: string): string {
    return raw
      .replace(/Primitives[–-]Colours[–-]Color[–-]/gi, "color-")
      .replace(/Primitives[–-]Colours[–-]Opacity[–-]/gi, "color-opacity-")
      .replace(/Primitives[–-]Colours[–-]/gi, "color-")
      .toLowerCase()
      .replace(/[\s–]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function inferCategory(name: string): Rule["category"] {
    const n = name.toLowerCase();
    if (n.includes("color") || n.includes("colour") || n.includes("bg") || n.includes("background") || n.includes("fill") || n.includes("text") || n.includes("brand") || n.includes("primary") || n.includes("secondary") || n.includes("neutral") || n.includes("danger") || n.includes("success") || n.includes("warning")) return "Colors";
    if (n.includes("font") || n.includes("type") || n.includes("size")) return "Typography";
    if (n.includes("space") || n.includes("gap") || n.includes("padding") || n.includes("margin")) return "Spacing";
    if (n.includes("radius") || n.includes("border") || n.includes("shadow")) return "Layout";
    return "Other";
  }

  async function bulkImportRules() {
    if (!bulkText.trim()) return;
    try {
      if (!projectId) { alert("Please select a project first"); return; }
      const lines = bulkText.split("\n").filter((line) => line.trim());
      const newRules = lines.map((line) => {
        const trimmed = line.trim();
        const cssMatch = trimmed.match(CSS_VAR_RE);
        if (cssMatch) {
          const name = normalizeCssVarName(cssMatch[1].trim());
          const value = cssMatch[2].trim();
          return { name, value, category: inferCategory(name), projectId };
        }
        return { name: trimmed, value: "", category: "Other" as const, projectId };
      });
      for (const rule of newRules) {
        await fetch("/api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(rule),
        });
      }
      await fetchRules();
      setShowBulkImport(false);
      setBulkText("");
    } catch (err) {
      console.error("Failed to bulk import:", err);
    }
  }

  async function deleteSelected() {
    if (selectedRules.size === 0) return;
    if (!confirm(`Delete ${selectedRules.size} rules?`)) return;
    try {
      const ids = Array.from(selectedRules).join(",");
      await fetch(`/api/rules?ids=${ids}&projectId=${projectId}`, {
        method: "DELETE",
        credentials: "include",
      });
      await fetchRules();
      setSelectedRules(new Set());
    } catch (err) {
      console.error("Failed to delete rules:", err);
    }
  }

  async function deleteAll() {
    if (rules.length === 0) return;
    if (!confirm(`Delete all ${rules.length} rules? This cannot be undone.`)) return;
    const ids = rules.map((r) => r._id).join(",");
    try {
      await fetch(`/api/rules?ids=${ids}&projectId=${projectId}`, {
        method: "DELETE",
        credentials: "include",
      });
      await fetchRules();
      setSelectedRules(new Set());
    } catch (err) {
      console.error("Failed to delete all rules:", err);
    }
  }

  function toggleRule(id: string) {
    const newSet = new Set(selectedRules);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedRules(newSet);
  }

  function handleCopyRule(value: string, id: string) {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  function toggleBanner() {
    const next = !bannerCollapsed;
    setBannerCollapsed(next);
    localStorage.setItem("vira-figma-banner-collapsed", next ? "1" : "0");
  }

  function handleSyncFromFigma() {
    setShowImportMenu(false);
    setShowSyncNotice(true);
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => setShowSyncNotice(false), 6000);
  }

  function scrollToBanner() {
    setBannerCollapsed(false);
    localStorage.setItem("vira-figma-banner-collapsed", "0");
    setTimeout(() => {
      bannerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  const isHexColor = (v: string) => /^#[0-9A-Fa-f]{3,8}$/.test(v);

  const filteredRules = rules.filter((rule) => {
    const matchesCategory = filterCategory === "All" || rule.category === filterCategory;
    const q = filterText.toLowerCase().trim();
    const matchesText =
      !q ||
      rule.name.toLowerCase().includes(q) ||
      rule.value.toLowerCase().includes(q) ||
      rule.category.toLowerCase().includes(q);
    return matchesCategory && matchesText;
  });

  const isFiltering = filterText.trim() !== "" || filterCategory !== "All";

  // Last synced: max updatedAt across all rules
  const lastSynced: string | null = (() => {
    if (rules.length === 0) return null;
    const timestamps = rules
      .map((r) => r.updatedAt ? new Date(r.updatedAt).getTime() : 0)
      .filter((t) => t > 0);
    if (timestamps.length === 0) return null;
    return relativeTime(new Date(Math.max(...timestamps)));
  })();

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* ── Header ─────────────────────────────────────────────── */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-h1 mb-1" style={{ color: "var(--ui-text-1)" }}>Memory</h1>
            <div className="flex items-center gap-3">
              <p className="text-sm" style={{ color: "var(--ui-text-muted)" }}>
                {rules.length} design system {rules.length === 1 ? "rule" : "rules"}
              </p>
              {lastSynced && (
                <p
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "12px",
                    color: "var(--ui-text-muted)",
                  }}
                >
                  · Last synced {lastSynced}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedRules.size > 0 ? (
              <button
                onClick={deleteSelected}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              >
                Delete {selectedRules.size}
              </button>
            ) : rules.length > 0 && (
              <button
                onClick={deleteAll}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              >
                Clear all
              </button>
            )}

            {/* Import dropdown */}
            <div className="relative" ref={importMenuRef}>
              <button
                onClick={() => setShowImportMenu(!showImportMenu)}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-vira-neutral-200 dark:border-white/10 text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1.5"
              >
                Import
                <span className="material-icons text-[14px] leading-none">expand_more</span>
              </button>
              {showImportMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border z-20 overflow-hidden py-1"
                  style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                  <button
                    onClick={handleSyncFromFigma}
                    className="w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors"
                    style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--ui-bg-2)")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                  >
                    Sync from Figma
                  </button>
                  <button
                    onClick={() => { setShowBulkImport(true); setShowImportMenu(false); }}
                    className="w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors"
                    style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--ui-bg-2)")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                  >
                    Bulk import
                  </button>
                </div>
              )}

              {/* Sync from Figma notice */}
              {showSyncNotice && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border z-20 p-3"
                  style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p
                      style={{
                        fontFamily: "var(--font-sans)",
                        fontSize: "13px",
                        color: "var(--ui-text-1)",
                        lineHeight: 1.5,
                      }}
                    >
                      Open the Figma plugin and click Sync — tokens will appear here automatically.
                    </p>
                    <button
                      onClick={() => setShowSyncNotice(false)}
                      style={{ color: "var(--ui-text-muted)", fontSize: "16px", lineHeight: 1, flexShrink: 0 }}
                    >
                      ×
                    </button>
                  </div>
                  <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-muted)" }}>
                    Need an API key?{" "}
                    <Link
                      href="/account"
                      style={{ color: "var(--color-vira-primary-500)", fontWeight: 500 }}
                    >
                      Get one in Account →
                    </Link>
                  </p>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowNewModal(true)}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-neutral-700 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-vira-neutral-900 dark:hover:bg-white transition-colors"
            >
              + New rule
            </button>
          </div>
        </div>

        {/* ── Figma connect banner ────────────────────────────────── */}
        <div
          ref={bannerRef}
          className="rounded-xl border overflow-hidden"
          style={{ backgroundColor: "var(--ui-bg-2)", borderColor: "var(--color-border)" }}
        >
          {/* Collapsed state */}
          {bannerCollapsed ? (
            <div
              className="flex items-center justify-between px-5"
              style={{ height: "48px" }}
            >
              <div className="flex items-center gap-3">
                <span
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "11px",
                    fontWeight: 500,
                    color: "var(--ui-text-muted)",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  Figma Plugin
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "13px",
                    color: "var(--ui-text-muted)",
                  }}
                >
                  Sync tokens from Figma →
                </span>
              </div>
              <button
                onClick={toggleBanner}
                style={{ color: "var(--ui-text-muted)", padding: "4px" }}
                aria-label="Expand"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          ) : (
            /* Expanded state */
            <div className="flex gap-6 p-5">
              {/* Left: text + steps */}
              <div className="flex-1 min-w-0 space-y-3">
                <div className="space-y-1">
                  <p
                    style={{
                      fontFamily: "var(--font-sans)",
                      fontSize: "11px",
                      fontWeight: 500,
                      color: "var(--ui-text-muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                    }}
                  >
                    Figma Plugin
                  </p>
                  <p
                    style={{
                      fontFamily: "var(--font-sans)",
                      fontSize: "15px",
                      fontWeight: 500,
                      color: "var(--ui-text-1)",
                    }}
                  >
                    Sync your design tokens to Memory
                  </p>
                  <p
                    style={{
                      fontFamily: "var(--font-serif)",
                      fontSize: "13px",
                      color: "var(--ui-text-muted)",
                      lineHeight: 1.6,
                    }}
                  >
                    Install the Vira Figma plugin, add your API key, and sync your variables and styles directly into Memory.
                  </p>
                </div>

                <ol className="space-y-1.5 list-none">
                  {[
                    "Install the plugin from Figma Community",
                    "Go to Account → API Keys and generate a key for this project",
                    "Paste the key into the plugin and click Sync",
                  ].map((step, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2"
                      style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-muted)" }}
                    >
                      <span
                        className="shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-semibold"
                        style={{
                          backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 12%, transparent)",
                          color: "var(--color-vira-primary-500)",
                          marginTop: "1px",
                        }}
                      >
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              {/* Right: CTAs + collapse toggle */}
              <div className="flex flex-col items-end gap-2 shrink-0 w-44">
                <button
                  onClick={toggleBanner}
                  style={{ color: "var(--ui-text-muted)", padding: "2px", alignSelf: "flex-end" }}
                  aria-label="Collapse"
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M3 9l4-4 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>

                <a
                  href={FIGMA_PLUGIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full text-center px-4 py-2 rounded-lg transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--color-vira-primary-500)",
                    color: "#fff",
                    fontFamily: "var(--font-sans)",
                    fontSize: "13px",
                    fontWeight: 500,
                    textDecoration: "none",
                  }}
                >
                  Install Figma plugin →
                </a>

                <Link
                  href="/account"
                  className="w-full text-center px-4 py-2 rounded-lg border transition-colors hover:opacity-90"
                  style={{
                    backgroundColor: "var(--ui-bg-2)",
                    borderColor: "var(--color-border)",
                    color: "var(--ui-text-1)",
                    fontFamily: "var(--font-sans)",
                    fontSize: "13px",
                    fontWeight: 500,
                    textDecoration: "none",
                  }}
                >
                  Get API key →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* ── Filter bar — always visible ─────────────────────────── */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="relative flex-1 max-w-sm">
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter tokens..."
              className="w-full pl-3 pr-8 py-2 rounded-xl border text-sm outline-none transition-colors"
              style={{
                backgroundColor: "var(--ui-bg-1)",
                borderColor: filterText ? "rgba(16, 185, 129, 0.4)" : "var(--color-border)",
                color: "var(--ui-text-1)",
                fontFamily: "var(--font-sans)",
              }}
            />
            {filterText && (
              <button
                onClick={() => setFilterText("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-base leading-none transition-opacity hover:opacity-70"
                style={{ color: "var(--ui-text-muted)" }}
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {FILTER_CATEGORIES.map((cat) => {
              const active = filterCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setFilterCategory(cat)}
                  className="px-3 py-1.5 rounded-lg border transition-colors"
                  style={{
                    fontSize: "13px",
                    fontFamily: "var(--font-sans)",
                    color: active ? "var(--color-vira-primary-500)" : "var(--ui-text-muted)",
                    backgroundColor: active ? "rgba(16, 185, 129, 0.1)" : "var(--ui-bg-2)",
                    borderColor: active ? "rgba(16, 185, 129, 0.3)" : "var(--color-border)",
                  }}
                >
                  {cat}
                </button>
              );
            })}
            {isFiltering && (
              <button
                onClick={() => { setFilterText(""); setFilterCategory("All"); }}
                className="px-2 py-1.5 rounded-lg text-xs transition-opacity hover:opacity-70"
                style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
                aria-label="Clear filters"
              >
                × Clear
              </button>
            )}
          </div>
        </div>

        {/* ── Rules grid / states ─────────────────────────────────── */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
          </div>
        ) : rules.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            {/* 2×2 grid SVG */}
            <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
              <rect x="1" y="1" width="16" height="16" rx="2" stroke="var(--color-border)" strokeWidth="1.5" />
              <rect x="25" y="1" width="16" height="16" rx="2" stroke="var(--color-border)" strokeWidth="1.5" />
              <rect x="1" y="25" width="16" height="16" rx="2" stroke="var(--color-border)" strokeWidth="1.5" />
              <rect x="25" y="25" width="16" height="16" rx="2" stroke="var(--color-border)" strokeWidth="1.5" />
            </svg>
            <div className="text-center space-y-2">
              <p
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "15px",
                  fontWeight: 500,
                  color: "var(--ui-text-1)",
                }}
              >
                Memory is empty
              </p>
              <p
                style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "14px",
                  color: "var(--ui-text-muted)",
                  maxWidth: "320px",
                  lineHeight: 1.6,
                }}
              >
                Your design tokens will appear here once you sync from Figma or add rules manually.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={scrollToBanner}
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "14px",
                  fontWeight: 500,
                  color: "var(--color-vira-primary-500)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                Sync from Figma →
              </button>
              <span style={{ color: "var(--color-border)" }}>·</span>
              <button
                onClick={() => setShowNewModal(true)}
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "14px",
                  fontWeight: 500,
                  color: "var(--color-vira-primary-500)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                Add a rule manually →
              </button>
            </div>
          </div>
        ) : filteredRules.length === 0 ? (
          <div className="py-12 text-center">
            <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-muted)" }}>
              No tokens match this filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRules.map((rule) => (
              <div
                key={rule._id}
                onClick={() => toggleRule(rule._id)}
                className={`group relative bg-white dark:bg-zinc-900 rounded-2xl border p-5 cursor-pointer transition-all ${
                  selectedRules.has(rule._id)
                    ? "border-vira-primary-500/50 ring-2 ring-vira-primary-500/20"
                    : "border-vira-neutral-100 dark:border-white/5 hover:border-vira-neutral-200 dark:hover:border-white/10"
                }`}
              >
                {/* Top row: category pill + copy button */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${getCategoryColor(rule.category)}`}>
                    {rule.category}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleCopyRule(rule.value, rule._id); }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity px-2 py-1 rounded-lg text-xs font-semibold bg-vira-neutral-50 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400 hover:bg-vira-neutral-100 dark:hover:bg-zinc-700 whitespace-nowrap"
                  >
                    {copiedId === rule._id ? "Copied!" : "Copy"}
                  </button>
                </div>

                {/* Rule name */}
                <p className="text-sm font-semibold text-black dark:text-white mb-2 leading-snug">
                  {rule.name}
                </p>

                {/* Value row */}
                <div className="flex items-center gap-2">
                  {isHexColor(rule.value) && (
                    <span
                      className="w-4 h-4 rounded-full border border-black/10 dark:border-white/10 flex-shrink-0"
                      style={{ backgroundColor: rule.value }}
                    />
                  )}
                  <span className="text-xs font-mono text-vira-neutral-400 dark:text-zinc-500 truncate">
                    {rule.value || "—"}
                  </span>
                </div>

                {/* Description */}
                {rule.description && (
                  <p className="text-xs text-vira-neutral-400 dark:text-zinc-600 mt-2 truncate">
                    {rule.description}
                  </p>
                )}

                {/* Selected indicator */}
                {selectedRules.has(rule._id) && (
                  <div className="absolute top-3 left-3 w-4 h-4 rounded-full bg-vira-primary-500 flex items-center justify-center">
                    <span className="material-icons text-white text-[10px]">check</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── New Rule Modal ──────────────────────────────────────────── */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewModal(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">New rule</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Category</label>
                <select value={newRule.category} onChange={(e) => setNewRule({ ...newRule, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none">
                  <option value="colors">Colors</option>
                  <option value="typography">Typography</option>
                  <option value="spacing">Spacing</option>
                  <option value="layout">Layout</option>
                  <option value="components">Components</option>
                  <option value="general">General</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Rule</label>
                <textarea autoFocus value={newRule.rule} onChange={(e) => setNewRule({ ...newRule, rule: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none" rows={3} placeholder="e.g., Only use colors from the approved palette" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Severity</label>
                <select value={newRule.severity} onChange={(e) => setNewRule({ ...newRule, severity: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none">
                  <option value="error">Error</option>
                  <option value="warning">Warning</option>
                  <option value="info">Info</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNewModal(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors">Cancel</button>
                <button onClick={createRule} disabled={!newRule.rule.trim()} className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Create rule</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Bulk Import Modal ───────────────────────────────────────── */}
      {showBulkImport && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowBulkImport(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Bulk import rules</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Paste rules (one per line)</label>
                <textarea autoFocus value={bulkText} onChange={(e) => setBulkText(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm font-mono focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none" rows={10} placeholder="Use approved color palette only&#10;Maintain 16px minimum spacing&#10;--color-primary: #10b981;" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBulkImport(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors">Cancel</button>
                <button onClick={bulkImportRules} disabled={!bulkText.trim()} className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Import rules</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
