"use client";

import { useState, useEffect } from "react";
import { createRule, createManyRules, deleteRule } from "@/app/actions/rules";

// Define the Rule type locally since it's not exported from the model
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

  // Form state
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
      const rulesToCreate = lines.map((line) => {
        const [name, description, category] = line.split(",").map((s) => s.trim());
        return {
          name: name || "Untitled Rule",
          description: description || "",
          category: category || "Other",
          severity: "warning" as const,
          pattern: "",
          message: `Ensure ${name || "rule"} compliance`,
        };
      });
      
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
    } catch (err) {
      console.error("Failed to delete rule:", err);
    }
  }

  const filteredRules = activeCategory === "All" 
    ? rules 
    : rules.filter((r) => r.category === activeCategory);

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
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredRules.map((rule) => (
            <div
              key={rule._id}
              className="bg-white dark:bg-zinc-900 p-5 rounded-xl border border-vira-neutral-200 dark:border-white/5
                hover:border-vira-neutral-300 dark:hover:border-white/10 transition-all group"
            >
              <div className="flex items-start justify-between gap-4">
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

      {/* Modals remain the same... */}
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
                  placeholder="e.g., Primary color usage"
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
                  Pattern (optional)
                </label>
                <input
                  type="text"
                  value={newRule.pattern}
                  onChange={(e) => setNewRule({ ...newRule, pattern: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm font-mono
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="#[0-9A-Fa-f]{6}"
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
                  placeholder="Message shown when rule is violated"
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
              Enter one rule per line in the format: name, description, category
            </p>
            <form onSubmit={handleBulkImport} className="space-y-4">
              <textarea
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
                className="w-full h-48 px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                  bg-white dark:bg-zinc-800 text-black dark:text-white text-sm font-mono
                  focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                placeholder="Primary green, Use #10b981 for primary actions, Colors&#10;Heading font, Use Inter for all headings, Typography"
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