"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

interface Rule {
  _id: string;
  name: string;
  value: string;
  category: string;
  description?: string;
  property?: string;
}

const categories = ["Colors", "Typography", "Spacing", "Layout", "Components", "Accessibility", "Performance", "Other"];

export default function SourcePage() {
  const router = useRouter();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set());
  const [showNewModal, setShowNewModal] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  
  // New rule form
  const [newRule, setNewRule] = useState({
    name: "",
    value: "",
    category: "Other",
    description: "",
    property: "",
  });

  // Bulk import
  const [bulkText, setBulkText] = useState("");

  useEffect(() => {
    fetchRules();
  }, []);

  async function fetchRules() {
    try {
      const projectId = localStorage.getItem("currentProjectId");
      if (!projectId) {
        setRules([]);
        setLoading(false);
        return;
      }

      const res = await fetch(`/api/rules?projectId=${projectId}`);
      const data = await res.json();
      setRules(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to fetch rules:", err);
      setRules([]);
    } finally {
      setLoading(false);
    }
  }

  async function createRule() {
    if (!newRule.name.trim() || !newRule.value.trim()) {
      alert("Name and value are required");
      return;
    }

    try {
      const projectId = localStorage.getItem("currentProjectId");
      if (!projectId) {
        alert("No project selected");
        return;
      }

      const res = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newRule,
          projectId,
        }),
      });

      if (!res.ok) throw new Error("Failed to create rule");

      await fetchRules();
      setShowNewModal(false);
      setNewRule({
        name: "",
        value: "",
        category: "Other",
        description: "",
        property: "",
      });
    } catch (err) {
      console.error("Failed to create rule:", err);
      alert("Failed to create rule");
    }
  }

  async function bulkImport() {
    if (!bulkText.trim()) return;

    try {
      const projectId = localStorage.getItem("currentProjectId");
      if (!projectId) {
        alert("No project selected");
        return;
      }

      const lines = bulkText.trim().split("\n");
      let imported = 0;

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("/*")) continue;

        // Parse CSS: property: value;
        const match = trimmed.match(/([^:]+):\s*([^;]+);?/);
        if (!match) continue;

        const [, property, value] = match;
        const name = property.trim();
        const val = value.trim();

        // Infer category
        let category = "Other";
        if (name.includes("color") || name.includes("background") || name.includes("border-color")) {
          category = "Colors";
        } else if (name.includes("font") || name.includes("text") || name.includes("line-height")) {
          category = "Typography";
        } else if (name.includes("margin") || name.includes("padding") || name.includes("gap")) {
          category = "Spacing";
        }

        await fetch("/api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            value: val,
            category,
            property: name,
            projectId,
          }),
        });

        imported++;
      }

      await fetchRules();
      setShowBulkImport(false);
      setBulkText("");
      alert(`Imported ${imported} rules`);
    } catch (err) {
      console.error("Bulk import failed:", err);
      alert("Bulk import failed");
    }
  }

  async function deleteSelected() {
    if (selectedRules.size === 0) return;
    if (!confirm(`Delete ${selectedRules.size} rule(s)?`)) return;

    try {
      const projectId = localStorage.getItem("currentProjectId");
      if (!projectId) return;

      const res = await fetch(`/api/rules?ids=${Array.from(selectedRules).join(",")}&projectId=${projectId}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Failed to delete rules");

      await fetchRules();
      setSelectedRules(new Set());
    } catch (err) {
      console.error("Failed to delete rules:", err);
      alert("Failed to delete rules");
    }
  }

  const filteredRules = selectedCategory === "All"
    ? rules
    : rules.filter(r => r.category === selectedCategory);

  const groupedRules = filteredRules.reduce((acc, rule) => {
    const cat = rule.category || "Other";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(rule);
    return acc;
  }, {} as Record<string, Rule[]>);

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-h1 text-black dark:text-white mb-2">Rule Vault</h1>
            <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
              {rules.length} design system rules
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selectedRules.size > 0 && (
              <button
                onClick={deleteSelected}
                className="px-4 py-2 rounded-lg text-sm font-semibold
                  border border-red-500 text-red-600 dark:text-red-400
                  hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              >
                Delete ({selectedRules.size})
              </button>
            )}
            <button
              onClick={() => setShowBulkImport(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold
                border border-vira-neutral-200 dark:border-white/10
                text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
            >
              Bulk Import
            </button>
            <button
              onClick={() => setShowNewModal(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold
                bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
            >
              + New Rule
            </button>
          </div>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap gap-2">
          {["All", ...categories].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                selectedCategory === cat
                  ? "bg-vira-primary-500 text-white"
                  : "bg-white dark:bg-zinc-900 text-black dark:text-white border border-vira-neutral-200 dark:border-white/5 hover:bg-vira-neutral-50 dark:hover:bg-zinc-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Rules Grid */}
        {loading ? (
          <div className="text-center py-12 text-vira-neutral-500 dark:text-zinc-500">
            Loading rules...
          </div>
        ) : filteredRules.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-vira-neutral-500 dark:text-zinc-500 mb-2">
              No rules yet
            </p>
            <button
              onClick={() => setShowNewModal(true)}
              className="text-sm text-vira-primary-500 hover:text-vira-primary-600 font-semibold"
            >
              Create your first rule
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {Object.entries(groupedRules).map(([category, categoryRules]) => (
              <div key={category}>
                <h2 className="text-sm font-bold text-vira-neutral-500 dark:text-zinc-500 uppercase tracking-wider mb-3">
                  {category} ({categoryRules.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categoryRules.map((rule) => (
                    <div
                      key={rule._id}
                      className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-4
                        hover:border-vira-primary-500/50 transition-colors"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <input
                          type="checkbox"
                          checked={selectedRules.has(rule._id)}
                          onChange={(e) => {
                            const newSelected = new Set(selectedRules);
                            if (e.target.checked) {
                              newSelected.add(rule._id);
                            } else {
                              newSelected.delete(rule._id);
                            }
                            setSelectedRules(newSelected);
                          }}
                          className="mt-1"
                        />
                        <span className="px-2 py-0.5 rounded text-xs font-semibold
                          bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400">
                          {rule.category}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-black dark:text-white mb-1">
                        {rule.name}
                      </h3>
                      <p className="text-sm font-mono text-vira-primary-600 dark:text-vira-primary-400 mb-2">
                        {rule.value}
                      </p>
                      {rule.description && (
                        <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                          {rule.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Rule Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewModal(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Create New Rule</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Rule Name
                </label>
                <input
                  type="text"
                  value={newRule.name}
                  onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="e.g., Primary Color"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Value
                </label>
                <input
                  type="text"
                  value={newRule.value}
                  onChange={(e) => setNewRule({ ...newRule, value: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="e.g., #74C69D"
                />
              </div>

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
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Property (optional)
                </label>
                <input
                  type="text"
                  value={newRule.property}
                  onChange={(e) => setNewRule({ ...newRule, property: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="e.g., background-color"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Description (optional)
                </label>
                <textarea
                  value={newRule.description}
                  onChange={(e) => setNewRule({ ...newRule, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  rows={3}
                  placeholder="Usage guidelines..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={createRule}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
                >
                  Create Rule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showBulkImport && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowBulkImport(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-2xl w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Bulk Import from CSS</h2>
            <p className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-4">
              Paste CSS variables or properties (one per line)
            </p>
            <textarea
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                bg-white dark:bg-zinc-800 text-black dark:text-white text-sm font-mono
                focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
              rows={12}
              placeholder="--primary-color: #74C69D;&#10;--font-family: Inter, sans-serif;&#10;--spacing-md: 16px;"
            />
            <div className="flex justify-end gap-2 pt-4">
              <button
                onClick={() => setShowBulkImport(false)}
                className="px-4 py-2 rounded-lg text-sm font-semibold
                  text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={bulkImport}
                className="px-4 py-2 rounded-lg text-sm font-semibold
                  bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}