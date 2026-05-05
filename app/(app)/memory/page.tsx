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

const FigmaIcon = () => (
  <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 38 57" fill="none">
    <path d="M19 28.5C19 23.2533 23.2533 19 28.5 19C33.7467 19 38 23.2533 38 28.5C38 33.7467 33.7467 38 28.5 38C23.2533 38 19 33.7467 19 28.5Z" fill="#1ABCFE" />
    <path d="M0 47.5C0 42.2533 4.25329 38 9.5 38H19V47.5C19 52.7467 14.7467 57 9.5 57C4.25329 57 0 52.7467 0 47.5Z" fill="#0ACF83" />
    <path d="M19 0V19H28.5C33.7467 19 38 14.7467 38 9.5C38 4.25329 33.7467 0 28.5 0H19Z" fill="#FF7262" />
    <path d="M0 9.5C0 14.7467 4.25329 19 9.5 19H19V0H9.5C4.25329 0 0 4.25329 0 9.5Z" fill="#F24E1E" />
    <path d="M0 28.5C0 33.7467 4.25329 38 9.5 38H19V19H9.5C4.25329 19 0 23.2533 0 28.5Z" fill="#A259FF" />
  </svg>
);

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
  const [showFigmaImport, setShowFigmaImport] = useState(false);

  // New rule form
  const [newRule, setNewRule] = useState({
    category: "colors",
    rule: "",
    severity: "error",
  });

  // Bulk import
  const [bulkText, setBulkText] = useState("");

  // Figma state
  const [figmaStatus, setFigmaStatus] = useState<{
    connected: boolean;
    email?: string;
  }>({ connected: false });
  const [loadingFigma, setLoadingFigma] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [fileKey, setFileKey] = useState("");
  const [syncResult, setSyncResult] = useState<{
    fileName: string;
    imported: number;
    updated: number;
    total: number;
  } | null>(null);

  useEffect(() => {
    if (projectId) fetchRules();
    else setLoading(false);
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

  async function checkFigmaStatus() {
    setLoadingFigma(true);
    try {
      const res = await fetch("/api/figma/status", { credentials: "include" });
      const data = await res.json();
      setFigmaStatus(data);
    } catch (err) {
      console.error("Failed to check Figma status:", err);
    } finally {
      setLoadingFigma(false);
    }
  }

  function extractFileKey(input: string): string {
    if (!input.includes("/")) return input.trim();
    const match = input.match(/figma\.com\/(?:design|file)\/([a-zA-Z0-9]+)/);
    return match ? match[1] : input.trim();
  }

  async function syncFromFigma() {
    const extractedKey = extractFileKey(fileKey);
    if (!extractedKey) { alert("Please enter a valid Figma file URL or key"); return; }
    if (!projectId) { alert("Please select a project first"); return; }

    setSyncing(true);
    setSyncResult(null);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5 * 60 * 1000);

    try {
      const res = await fetch("/api/figma/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({ fileKey: extractedKey, projectId }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Sync failed");
      }

      const result = await res.json();
      setSyncResult(result);
      await fetchRules();

      setTimeout(() => {
        setShowFigmaImport(false);
        setSyncResult(null);
        setFileKey("");
      }, 3000);
    } catch (err: any) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      clearTimeout(timeout);
      setSyncing(false);
    }
  }

  function openFigmaImport() {
    setShowFigmaImport(true);
    checkFigmaStatus();
  }

  function handleCopyRule(value: string, id: string) {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const isHexColor = (v: string) => /^#[0-9A-Fa-f]{3,8}$/.test(v);

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-h1 text-black dark:text-white mb-1">Memory</h1>
            <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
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
                <div className="absolute right-0 top-full mt-1.5 w-48 bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-100 dark:border-white/10 shadow-xl z-20 overflow-hidden py-1">
                  <button
                    onClick={() => { openFigmaImport(); setShowImportMenu(false); }}
                    className="w-full text-left px-4 py-2.5 text-sm font-semibold text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-2.5"
                  >
                    <FigmaIcon />
                    Import from Figma
                  </button>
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

        {/* Rules grid */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
          </div>
        ) : rules.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5 p-16 text-center">
            <p className="text-vira-neutral-500 dark:text-zinc-500 mb-6">
              No rules yet. Import from Figma or add manually.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={openFigmaImport}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
              >
                Import from Figma
              </button>
              <button
                onClick={() => setShowNewModal(true)}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-vira-neutral-200 dark:border-white/10 text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
              >
                Add first rule
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rules.map((rule) => (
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
            <h2 className="text-h2 text-black dark:text-white mb-4">New Rule</h2>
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
            <h2 className="text-h2 text-black dark:text-white mb-4">Bulk Import Rules</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Paste rules (one per line)</label>
                <textarea autoFocus value={bulkText} onChange={(e) => setBulkText(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm font-mono focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none" rows={10} placeholder="Use approved color palette only&#10;Maintain 16px minimum spacing&#10;Follow 8px grid system" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBulkImport(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors">Cancel</button>
                <button onClick={bulkImportRules} disabled={!bulkText.trim()} className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Import rules</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Figma Import Modal */}
      {showFigmaImport && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowFigmaImport(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Import from Figma</h2>

            {loadingFigma ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
              </div>
            ) : !figmaStatus.connected ? (
              <div className="space-y-4">
                <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                  Connect your Figma account to import design tokens automatically.
                </p>
                <button onClick={() => { window.location.href = "/api/figma/auth"; }} className="w-full px-4 py-3 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors">
                  Connect Figma
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {syncResult && (
                  <div className="bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                        <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                      <span className="text-sm font-semibold text-green-700 dark:text-green-400">
                        Successfully imported {syncResult.total} design tokens!
                      </span>
                    </div>
                    <p className="text-xs text-green-600 dark:text-green-300 ml-7">
                      {syncResult.imported} new, {syncResult.updated} updated from &ldquo;{syncResult.fileName}&rdquo;
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-500/10 rounded-xl">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <span className="text-sm text-green-700 dark:text-green-400">
                    Connected to {figmaStatus.email}
                  </span>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-black dark:text-white mb-1">Figma File URL</label>
                  <input
                    type="text"
                    value={fileKey}
                    onChange={(e) => setFileKey(e.target.value)}
                    placeholder="https://www.figma.com/file/abc123/My-Design-System"
                    className="w-full px-3 py-2 rounded-xl border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  />
                  <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mt-1">
                    Open your file in Figma → copy the URL → paste it here
                  </p>
                </div>

                {syncing && (
                  <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 rounded-xl p-4 flex items-center gap-3">
                    <div className="w-5 h-5 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin shrink-0" />
                    <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">Syncing design tokens…</p>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowFigmaImport(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors">
                    Cancel
                  </button>
                  <button
                    onClick={syncFromFigma}
                    disabled={syncing || !fileKey.trim()}
                    className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {syncing ? "Syncing…" : "Import tokens"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
