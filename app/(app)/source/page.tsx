"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

interface Rule {
  _id: string;
  category: string;
  rule: string;
  severity: string;
  source: string;
}

export default function SourcePage() {
  const router = useRouter();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set());
  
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
  const [showFileBrowser, setShowFileBrowser] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [figmaFiles, setFigmaFiles] = useState<any[]>([]);
  const [syncResult, setSyncResult] = useState<{
    fileName: string;
    imported: number;
    updated: number;
    total: number;
  } | null>(null);

  useEffect(() => {
    fetchRules();
  }, []);

  async function fetchRules() {
    try {
      const projectId = localStorage.getItem("currentProjectId");
      if (!projectId) {
        setLoading(false);
        return;
      }

      const res = await fetch(`/api/rules?projectId=${projectId}`);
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
      const projectId = localStorage.getItem("currentProjectId");
      if (!projectId) {
        alert("Please select a project first");
        return;
      }

      const res = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

  async function bulkImportRules() {
    if (!bulkText.trim()) return;

    try {
      const projectId = localStorage.getItem("currentProjectId");
      if (!projectId) {
        alert("Please select a project first");
        return;
      }

      const lines = bulkText.split("\n").filter(line => line.trim());
      const newRules = lines.map(line => ({
        category: "general",
        rule: line.trim(),
        severity: "error",
        projectId,
      }));

      for (const rule of newRules) {
        await fetch("/api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
      const projectId = localStorage.getItem("currentProjectId");
      const ids = Array.from(selectedRules).join(",");
      await fetch(`/api/rules?ids=${ids}&projectId=${projectId}`, {
        method: "DELETE",
      });

      await fetchRules();
      setSelectedRules(new Set());
    } catch (err) {
      console.error("Failed to delete rules:", err);
    }
  }

  function toggleRule(id: string) {
    const newSet = new Set(selectedRules);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedRules(newSet);
  }

  // Figma functions
  async function checkFigmaStatus() {
    setLoadingFigma(true);
    try {
      const res = await fetch("/api/figma/status");
      const data = await res.json();
      setFigmaStatus(data);
    } catch (err) {
      console.error("Failed to check Figma status:", err);
    } finally {
      setLoadingFigma(false);
    }
  }

  async function connectFigma() {
    window.location.href = "/api/figma/auth";
  }

  async function browseFiles() {
    setLoadingFiles(true);
    setShowFileBrowser(true);

    try {
      const res = await fetch("/api/figma/files");
      if (!res.ok) throw new Error("Failed to fetch files");
      
      const data = await res.json();
      setFigmaFiles(data.files || []);
    } catch (err: any) {
      alert(`Failed to load files: ${err.message}`);
      setShowFileBrowser(false);
    } finally {
      setLoadingFiles(false);
    }
  }

  function selectFile(key: string) {
    setFileKey(key);
    setShowFileBrowser(false);
  }

  function extractFileKey(input: string): string {
    if (!input.includes('/')) return input.trim();
    const match = input.match(/figma\.com\/(?:design|file)\/([a-zA-Z0-9]+)/);
    return match ? match[1] : input.trim();
  }

  async function syncFromFigma() {
    const extractedKey = extractFileKey(fileKey);
    
    if (!extractedKey) {
      alert("Please enter a valid Figma file URL or key");
      return;
    }

    setSyncing(true);
    setSyncResult(null);

    try {
      const res = await fetch("/api/figma/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileKey: extractedKey }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Sync failed");
      }

      const result = await res.json();
      setSyncResult(result);
      await fetchRules(); // Refresh rules list
      
      // Auto-close modal after 3 seconds
      setTimeout(() => {
        setShowFigmaImport(false);
        setSyncResult(null);
        setFileKey("");
      }, 3000);
    } catch (err: any) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  }

  // Open Figma import and check status
  function openFigmaImport() {
    setShowFigmaImport(true);
    checkFigmaStatus();
  }

  const rulesByCategory = rules.reduce((acc, rule) => {
    if (!acc[rule.category]) acc[rule.category] = [];
    acc[rule.category].push(rule);
    return acc;
  }, {} as Record<string, Rule[]>);

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-h1 text-black dark:text-white mb-1">Rule Vault</h1>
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
              onClick={openFigmaImport}
              className="px-4 py-2 rounded-lg text-sm font-semibold
                border border-vira-neutral-200 dark:border-white/10
                text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors
                flex items-center gap-2"
            >
              <svg className="w-4 h-4" viewBox="0 0 38 57" fill="none">
                <path d="M19 28.5C19 23.2533 23.2533 19 28.5 19C33.7467 19 38 23.2533 38 28.5C38 33.7467 33.7467 38 28.5 38C23.2533 38 19 33.7467 19 28.5Z" fill="#1ABCFE"/>
                <path d="M0 47.5C0 42.2533 4.25329 38 9.5 38H19V47.5C19 52.7467 14.7467 57 9.5 57C4.25329 57 0 52.7467 0 47.5Z" fill="#0ACF83"/>
                <path d="M19 0V19H28.5C33.7467 19 38 14.7467 38 9.5C38 4.25329 33.7467 0 28.5 0H19Z" fill="#FF7262"/>
                <path d="M0 9.5C0 14.7467 4.25329 19 9.5 19H19V0H9.5C4.25329 0 0 4.25329 0 9.5Z" fill="#F24E1E"/>
                <path d="M0 28.5C0 33.7467 4.25329 38 9.5 38H19V19H9.5C4.25329 19 0 23.2533 0 28.5Z" fill="#A259FF"/>
              </svg>
              Import from Figma
            </button>
            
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

        {/* Rules List */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
          </div>
        ) : rules.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-200 dark:border-white/10 p-12 text-center">
            <p className="text-vira-neutral-500 dark:text-zinc-500 mb-4">
              No rules yet. Import from Figma or add manually.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={openFigmaImport}
                className="px-4 py-2 rounded-lg text-sm font-semibold
                  bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
              >
                Import from Figma
              </button>
              <button
                onClick={() => setShowNewModal(true)}
                className="px-4 py-2 rounded-lg text-sm font-semibold
                  border border-vira-neutral-200 dark:border-white/10
                  text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
              >
                Add First Rule
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(rulesByCategory).map(([category, categoryRules]) => (
              <div key={category} className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-200 dark:border-white/10 p-6">
                <h2 className="text-sm font-bold text-vira-neutral-500 dark:text-zinc-500 uppercase tracking-wider mb-4">
                  {category} ({categoryRules.length})
                </h2>
                <div className="space-y-2">
                  {categoryRules.map((rule) => (
                    <div
                      key={rule._id}
                      className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                        selectedRules.has(rule._id)
                          ? "border-vira-primary-500 bg-vira-primary-50 dark:bg-vira-primary-500/10"
                          : "border-vira-neutral-200 dark:border-white/10 hover:bg-vira-neutral-50 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedRules.has(rule._id)}
                        onChange={() => toggleRule(rule._id)}
                        className="mt-0.5 w-4 h-4 rounded border-vira-neutral-300 dark:border-zinc-600
                          text-vira-primary-500 focus:ring-vira-primary-500"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-black dark:text-white">
                          {rule.rule}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                            rule.severity === "error"
                              ? "bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-400"
                              : rule.severity === "warning"
                              ? "bg-yellow-100 dark:bg-yellow-500/10 text-yellow-700 dark:text-yellow-400"
                              : "bg-blue-100 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400"
                          }`}>
                            {rule.severity}
                          </span>
                          {rule.source && (
                            <span className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                              • {rule.source}
                            </span>
                          )}
                        </div>
                      </div>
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
            <h2 className="text-h2 text-black dark:text-white mb-4">New Rule</h2>
            <div className="space-y-4">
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
                  <option value="colors">Colors</option>
                  <option value="typography">Typography</option>
                  <option value="spacing">Spacing</option>
                  <option value="layout">Layout</option>
                  <option value="components">Components</option>
                  <option value="general">General</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Rule
                </label>
                <textarea
                  autoFocus
                  value={newRule.rule}
                  onChange={(e) => setNewRule({ ...newRule, rule: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  rows={3}
                  placeholder="e.g., Only use colors from the approved palette"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Severity
                </label>
                <select
                  value={newRule.severity}
                  onChange={(e) => setNewRule({ ...newRule, severity: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                >
                  <option value="error">Error</option>
                  <option value="warning">Warning</option>
                  <option value="info">Info</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={createRule}
                  disabled={!newRule.rule.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                    disabled:opacity-50 disabled:cursor-not-allowed"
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
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Bulk Import Rules</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Paste rules (one per line)
                </label>
                <textarea
                  autoFocus
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm font-mono
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  rows={10}
                  placeholder="Use approved color palette only&#10;Maintain 16px minimum spacing&#10;Follow 8px grid system"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkImport(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={bulkImportRules}
                  disabled={!bulkText.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                    disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Import Rules
                </button>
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
                <button
                  onClick={connectFigma}
                  className="w-full px-4 py-3 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                    flex items-center justify-center gap-2"
                >
                  <svg className="w-5 h-5" viewBox="0 0 38 57" fill="none">
                    <path d="M19 28.5C19 23.2533 23.2533 19 28.5 19C33.7467 19 38 23.2533 38 28.5C38 33.7467 33.7467 38 28.5 38C23.2533 38 19 33.7467 19 28.5Z" fill="currentColor"/>
                  </svg>
                  Connect Figma
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Success message */}
                {syncResult && (
                  <div className="bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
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
                      {syncResult.imported} new, {syncResult.updated} updated from "{syncResult.fileName}"
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-500/10 rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <span className="text-sm text-green-700 dark:text-green-400">
                    Connected to {figmaStatus.email}
                  </span>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                    Figma File
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={fileKey}
                      onChange={(e) => setFileKey(e.target.value)}
                      placeholder="Paste Figma file URL..."
                      className="flex-1 px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                        bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                        focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                    />
                    <button
                      type="button"
                      onClick={browseFiles}
                      disabled={loadingFiles}
                      className="px-4 py-2 rounded-lg text-sm font-semibold
                        border border-vira-neutral-200 dark:border-white/10
                        text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors
                        disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingFiles ? "Loading..." : "Browse"}
                    </button>
                  </div>
                  <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mt-1">
                    e.g., figma.com/file/abc123/My-Design
                  </p>
                </div>

                {/* Sync progress */}
                {syncing && (
                  <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 rounded-xl p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                          Syncing design tokens...
                        </p>
                        <p className="text-xs text-blue-600 dark:text-blue-300 mt-0.5">
                          This may take 10-30 seconds
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowFigmaImport(false)}
                    className="px-4 py-2 rounded-lg text-sm font-semibold
                      text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={syncFromFigma}
                    disabled={syncing || !fileKey.trim()}
                    className="px-4 py-2 rounded-lg text-sm font-semibold
                      bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                      disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {syncing && (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    )}
                    {syncing ? "Importing..." : "Import Tokens"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* File Browser Modal */}
      {showFileBrowser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowFileBrowser(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-2xl w-full max-h-[80vh] overflow-auto p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-black dark:text-white mb-4">
              Select a Figma File
            </h3>
            {loadingFiles ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-5 h-5 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
              </div>
            ) : figmaFiles.length === 0 ? (
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500 text-center py-8">
                No files found in your Figma account.
              </p>
            ) : (
              <div className="space-y-2">
                {figmaFiles.map((file) => (
                  <button
                    key={file.key}
                    onClick={() => selectFile(file.key)}
                    className="w-full text-left p-3 rounded-lg border border-vira-neutral-200 dark:border-white/10
                      hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <p className="text-sm font-semibold text-black dark:text-white">
                      {file.name}
                    </p>
                    <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                      Last modified: {new Date(file.last_modified).toLocaleDateString()}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}