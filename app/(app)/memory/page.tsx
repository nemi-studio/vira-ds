"use client";

import { useState, useEffect, useRef } from "react";
import { useProject } from "@/lib/context/ProjectContext";

interface Rule {
  _id: string;
  name: string;
  value: string;
  category: string;
  description?: string;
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

export default function MemoryPage() {
  const { projectId } = useProject();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showImportMenu, setShowImportMenu] = useState(false);
  const importMenuRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (projectId) fetchRules();
    else setLoading(false);
  }, [projectId]);

  useEffect(() => {
    setFilterText("");
    setFilterCategory("All");
  }, [projectId]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (importMenuRef.current && !importMenuRef.current.contains(e.target as Node)) {
        setShowImportMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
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

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-h1 mb-1" style={{ color: "var(--ui-text-1)" }}>Memory</h1>
            <p className="text-sm" style={{ color: "var(--ui-text-muted)" }}>
              {rules.length} design system {rules.length === 1 ? "rule" : "rules"}
            </p>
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
                <div className="absolute right-0 top-full mt-1.5 w-44 bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-100 dark:border-white/10 z-20 overflow-hidden py-1">
                  <button
                    onClick={() => { setShowBulkImport(true); setShowImportMenu(false); }}
                    className="w-full text-left px-4 py-2.5 text-sm font-semibold text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
                  >
                    Bulk import
                  </button>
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

        {/* Filter bar — only when there are rules to filter */}
        {!loading && rules.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            {/* Text search */}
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

            {/* Category filter buttons */}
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
        )}

        {/* Rules grid */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
          </div>
        ) : rules.length === 0 ? (
          <div className="rounded-2xl border p-16 text-center" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
            <p className="text-sm mb-6" style={{ color: "var(--ui-text-muted)" }}>
              No rules yet. Import via CSV or add manually.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setShowBulkImport(true)}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
              >
                Bulk import
              </button>
              <button
                onClick={() => setShowNewModal(true)}
                className="px-4 py-2 rounded-xl text-sm font-semibold border transition-colors"
                style={{ borderColor: "var(--color-border)", color: "var(--ui-text-1)", backgroundColor: "transparent" }}
              >
                Add first rule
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

      {/* New Rule Modal */}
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

      {/* Bulk Import Modal */}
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
