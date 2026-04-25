"use client";

import { useState, useEffect } from "react";
import { createRule, createManyRules, deleteRule } from "@/app/actions/rules";

interface Rule {
  _id: string;
  name: string;
  description: string;
  category: string;
  severity: "error" | "warning" | "info";
  pattern?: string;
  message: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

const CATEGORIES = [
  "Colors",
  "Typography",
  "Spacing",
  "Layout",
  "Components",
  "Accessibility",
  "Performance",
  "Other"
];

export default function SourceClient() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  const [newRule, setNewRule] = useState({
    name: "",
    description: "",
    category: "Colors",
    severity: "error" as "error" | "warning" | "info",
    pattern: "",
    message: "",
  });

  const [bulkInput, setBulkInput] = useState("");

  useEffect(() => {
    fetchRules();
  }, []);

  async function fetchRules() {
    try {
      const res = await fetch("/api/rules");
      const data = await res.json();
      setRules(data);
    } catch (err) {
      console.error("Failed to fetch rules:", err);
    } finally {
      setLoading(false);
    }
  }

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createRule({
        name: newRule.name,
        description: newRule.description,
        category: newRule.category,
        severity: newRule.severity,
        pattern: newRule.pattern,
        message: newRule.message,
      });
      await fetchRules();
      setShowAddModal(false);
      setNewRule({
        name: "",
        description: "",
        category: "Colors",
        severity: "error",
        pattern: "",
        message: "",
      });
    } catch (err) {
      console.error("Failed to create rule:", err);
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    try {
      const lines = bulkInput.trim().split("\n").filter(Boolean);
      const rulesToCreate: any[] = [];

      lines.forEach((line) => {
        // Parse CSS variable format: --color-primary-500: #443460;
        const cssVarMatch = line.match(/--([a-zA-Z0-9-_]+)\s*:\s*([^;]+);?/);
        
        if (cssVarMatch) {
          const [, varName, varValue] = cssVarMatch;
          
          // Infer category from variable name
          let category = "Other";
          const lowerName = varName.toLowerCase();
          
          if (lowerName.includes("color") || lowerName.includes("bg") || lowerName.includes("border")) {
            category = "Colors";
          } else if (lowerName.includes("font") || lowerName.includes("text") || lowerName.includes("letter") || lowerName.includes("line")) {
            category = "Typography";
          } else if (lowerName.includes("spacing") || lowerName.includes("margin") || lowerName.includes("padding") || lowerName.includes("gap")) {
            category = "Spacing";
          } else if (lowerName.includes("width") || lowerName.includes("height") || lowerName.includes("size") || lowerName.includes("radius")) {
            category = "Layout";
          }
          
          rulesToCreate.push({
            name: varName,
            description: `Use ${varValue.trim()} for ${varName}`,
            category,
            severity: "warning" as const,
            pattern: varValue.trim(),
            message: `Use CSS variable var(--${varName}) instead of hardcoded value`,
          });
        } else {
          // Fallback to comma-separated format: name, description, category
          const parts = line.split(",").map((s) => s.trim());
          if (parts.length >= 1 && parts[0]) {
            rulesToCreate.push({
              name: parts[0],
              description: parts[1] || `Enforce ${parts[0]} compliance`,
              category: parts[2] || "Other",
              severity: "warning" as const,
              pattern: "",
              message: `Ensure ${parts[0]} compliance`,
            });
          }
        }
      });
      
      if (rulesToCreate.length === 0) {
        alert("No valid rules found. Use CSS variables (--var: value;) or CSV format (name, description, category)");
        return;
      }

      await createManyRules(rulesToCreate);
      await fetchRules();
      setShowBulkModal(false);
      setBulkInput("");
    } catch (err) {
      console.error("Failed to bulk import:", err);
    }
  }

  async function handleDeleteRule(id: string) {
    if (!confirm("Delete this rule? This action cannot be undone.")) return;
    try {
      await deleteRule(id);
      await fetchRules();
      setSelectedRules(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } catch (err) {
      console.error("Failed to delete rule:", err);
    }
  }

  async function handleBulkDelete() {
    if (selectedRules.size === 0) return;
    
    if (!confirm(`Delete ${selectedRules.size} selected rules? This action cannot be undone.`)) return;
    
    try {
      await Promise.all(
        Array.from(selectedRules).map(id => deleteRule(id))
      );
      await fetchRules();
      setSelectedRules(new Set());
    } catch (err) {
      console.error("Failed to bulk delete:", err);
    }
  }

  function toggleRuleSelection(id: string) {
    setSelectedRules(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedRules.size === filteredRules.length && filteredRules.length > 0) {
      setSelectedRules(new Set());
    } else {
      setSelectedRules(new Set(filteredRules.map(r => r._id)));
    }
  }

  const filteredRules = activeCategory === "All" 
    ? rules 
    : rules.filter((r) => r.category === activeCategory);

  const allSelected = filteredRules.length > 0 && selectedRules.size === filteredRules.length;
  const someSelected = selectedRules.size > 0 && selectedRules.size < filteredRules.length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-vira-neutral-400 dark:text-zinc-500">
          <div className="w-5 h-5 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
          <span className="text-sm">Loading vault...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      
      {/* Actions bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setActiveCategory("All")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeCategory === "All"
                ? "bg-vira-primary-500 text-white"
                : "bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400 hover:bg-vira-neutral-200 dark:hover:bg-zinc-700"
            }`}
          >
            All ({rules.length})
          </button>
          {CATEGORIES.map((cat) => {
            const count = rules.filter((r) => r.category === cat).length;
            if (count === 0) return null;
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeCategory === cat
                    ? "bg-vira-primary-500 text-white"
                    : "bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400 hover:bg-vira-neutral-200 dark:hover:bg-zinc-700"
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center gap-1 bg-vira-neutral-100 dark:bg-zinc-800 rounded-lg p-1">
            <button
              onClick={() => setViewMode("cards")}
              className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                viewMode === "cards"
                  ? "bg-white dark:bg-zinc-700 text-black dark:text-white shadow-sm"
                  : "text-vira-neutral-600 dark:text-zinc-400"
              }`}
            >
              Cards
            </button>
            <button
              onClick={() => setViewMode("table")}
              className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                viewMode === "table"
                  ? "bg-white dark:bg-zinc-700 text-black dark:text-white shadow-sm"
                  : "text-vira-neutral-600 dark:text-zinc-400"
              }`}
            >
              Table
            </button>
          </div>

          <button
            onClick={() => setShowBulkModal(true)}
            className="px-4 py-2 rounded-lg text-sm font-semibold
              bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-700 dark:text-zinc-300
              hover:bg-vira-neutral-200 dark:hover:bg-zinc-700 transition-colors"
          >
            Bulk import
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 rounded-lg text-sm font-semibold
              bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
          >
            Add rule
          </button>
        </div>
      </div>

      {/* Bulk action bar */}
      {selectedRules.size > 0 && (
        <div className="flex items-center justify-between px-4 py-3 bg-vira-primary-50 dark:bg-vira-primary-500/10 border border-vira-primary-200 dark:border-vira-primary-500/20 rounded-xl">
          <span className="text-sm font-semibold text-vira-primary-700 dark:text-vira-primary-400">
            {selectedRules.size} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedRules(new Set())}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold
                text-vira-neutral-700 dark:text-zinc-300 hover:bg-white/50 dark:hover:bg-white/5 transition-colors"
            >
              Clear selection
            </button>
            <button
              onClick={handleBulkDelete}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold
                bg-red-500 text-white hover:bg-red-600 transition-colors"
            >
              Delete {selectedRules.size} rule{selectedRules.size > 1 ? 's' : ''}
            </button>
          </div>
        </div>
      )}

      {/* Rules list */}
      {filteredRules.length === 0 ? (
        <div className="text-center py-20 bg-vira-neutral-50 dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5">
          <p className="text-5xl mb-4 opacity-10">⬡</p>
          <h3 className="text-lg font-semibold text-black dark:text-white mb-2">
            No rules yet
          </h3>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-6">
            {activeCategory === "All" 
              ? "Get started by adding your first governance rule" 
              : `No rules in ${activeCategory} category`}
          </p>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold
              bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
          >
            Add your first rule
          </button>
        </div>
      ) : viewMode === "table" ? (
        /* Table view */
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 overflow-hidden">
          <table className="w-full">
            <thead className="bg-vira-neutral-50 dark:bg-zinc-800 border-b border-vira-neutral-200 dark:border-white/5">
              <tr>
                <th className="px-4 py-3 text-left w-12">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected;
                    }}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-vira-neutral-300 dark:border-zinc-600 text-vira-primary-500 focus:ring-2 focus:ring-vira-primary-500/20"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300">Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300">Value</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300">Category</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300 w-20">Severity</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300 w-20">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-vira-neutral-100 dark:divide-white/5">
              {filteredRules.map((rule) => (
                <tr key={rule._id} className="hover:bg-vira-neutral-50 dark:hover:bg-zinc-800/50 transition-colors">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedRules.has(rule._id)}
                      onChange={() => toggleRuleSelection(rule._id)}
                      className="w-4 h-4 rounded border-vira-neutral-300 dark:border-zinc-600 text-vira-primary-500 focus:ring-2 focus:ring-vira-primary-500/20"
                    />
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold text-black dark:text-white">
                    {rule.name}
                  </td>
                  <td className="px-4 py-3">
                    {rule.pattern ? (
                      <code className="text-xs font-mono bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-700 dark:text-zinc-300 px-2 py-1 rounded">
                        {rule.pattern}
                      </code>
                    ) : (
                      <span className="text-xs text-vira-neutral-400 dark:text-zinc-600">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400">
                      {rule.category}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      rule.severity === "error" 
                        ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                        : rule.severity === "warning"
                        ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
                        : "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
                    }`}>
                      {rule.severity}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleDeleteRule(rule._id)}
                      className="text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* Card view */
        <div className="grid grid-cols-1 gap-3">
          {filteredRules.map((rule) => (
            <div
              key={rule._id}
              className="bg-white dark:bg-zinc-900 p-5 rounded-xl border border-vira-neutral-200 dark:border-white/5
                hover:border-vira-neutral-300 dark:hover:border-white/10 transition-all group"
            >
              <div className="flex items-start gap-4">
                <input
                  type="checkbox"
                  checked={selectedRules.has(rule._id)}
                  onChange={() => toggleRuleSelection(rule._id)}
                  className="mt-1 w-4 h-4 rounded border-vira-neutral-300 dark:border-zinc-600 text-vira-primary-500 focus:ring-2 focus:ring-vira-primary-500/20"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-semibold text-black dark:text-white">
                      {rule.name}
                    </h3>
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      rule.severity === "error" 
                        ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                        : rule.severity === "warning"
                        ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
                        : "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
                    }`}>
                      {rule.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400">
                      {rule.category}
                    </span>
                  </div>
                  <p className="text-sm text-vira-neutral-600 dark:text-zinc-400 mb-2">
                    {rule.description}
                  </p>
                  {rule.pattern && (
                    <code className="text-xs font-mono bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-700 dark:text-zinc-300 px-2 py-1 rounded">
                      {rule.pattern}
                    </code>
                  )}
                </div>
                <button
                  onClick={() => handleDeleteRule(rule._id)}
                  className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold
                    bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400
                    hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors opacity-0 group-hover:opacity-100"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowAddModal(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Add new rule</h2>
            <form onSubmit={handleAddRule} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Rule name
                </label>
                <input
                  type="text"
                  required
                  value={newRule.name}
                  onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="e.g., color-primary-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Description
                </label>
                <textarea
                  required
                  value={newRule.description}
                  onChange={(e) => setNewRule({ ...newRule, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  rows={3}
                  placeholder="Describe what this rule enforces..."
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                    Category
                  </label>
                  <select
                    value={newRule.category}
                    onChange={(e) => setNewRule({ ...newRule, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                      bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                      focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                    Severity
                  </label>
                  <select
                    value={newRule.severity}
                    onChange={(e) => setNewRule({ ...newRule, severity: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                      bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                      focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  >
                    <option value="error">Error</option>
                    <option value="warning">Warning</option>
                    <option value="info">Info</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Pattern (value)
                </label>
                <input
                  type="text"
                  value={newRule.pattern}
                  onChange={(e) => setNewRule({ ...newRule, pattern: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm font-mono
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="#443460"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Violation message
                </label>
                <input
                  type="text"
                  required
                  value={newRule.message}
                  onChange={(e) => setNewRule({ ...newRule, message: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="Use CSS variable var(--color-primary-500) instead"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
                >
                  Add rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk import modal */}
      {showBulkModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowBulkModal(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-2">Bulk import rules</h2>
            <p className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-4">
              Paste CSS variables or use CSV format (name, description, category)
            </p>
            <form onSubmit={handleBulkImport} className="space-y-4">
              <textarea
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
                className="w-full h-64 px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                  bg-white dark:bg-zinc-800 text-black dark:text-white text-sm font-mono
                  focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                placeholder="--color-primary-500: #443460;&#10;--color-primary-600: #3A2C52;&#10;&#10;or&#10;&#10;Primary color, Use #443460, Colors"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
                >
                  Import rules
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}