"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";

export default function AccountPage() {
  const searchParams = useSearchParams();

  // Figma state
  const [figmaStatus, setFigmaStatus] = useState<{
    connected: boolean;
    email?: string;
    lastSynced?: string;
  }>({ connected: false });
  const [loadingFigma, setLoadingFigma] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [syncResult, setSyncResult] = useState<{
    fileName: string;
    imported: number;
    updated: number;
    total: number;
  } | null>(null);
  const [fileKey, setFileKey] = useState("");
  const [showFileBrowser, setShowFileBrowser] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [figmaFiles, setFigmaFiles] = useState<any[]>([]);

  // Project state
  const [projects, setProjects] = useState<any[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [subscription, setSubscription] = useState<any>(null);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");

  useEffect(() => {
    checkFigmaStatus();
    fetchProjects();
    fetchSubscription();

    if (searchParams.get("figma") === "connected") {
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 5000);
    }
  }, [searchParams]);

  // Figma functions
  async function checkFigmaStatus() {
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

  async function disconnectFigma() {
    if (!confirm("Disconnect Figma? This will stop syncing design tokens.")) return;

    try {
      await fetch("/api/figma/disconnect", { method: "POST" });
      setFigmaStatus({ connected: false });
    } catch (err) {
      console.error("Failed to disconnect Figma:", err);
    }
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
    // If it's already a clean key (no slashes), return it
    if (!input.includes('/')) return input.trim();

    // Extract from full URL: figma.com/file/FILE_KEY/anything or figma.com/design/FILE_KEY/anything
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
      await checkFigmaStatus();
    } catch (err: any) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  }

  // Project functions
  async function fetchProjects() {
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      setProjects(data);
    } catch (err) {
      console.error("Failed to fetch projects:", err);
    } finally {
      setLoadingProjects(false);
    }
  }

  async function fetchSubscription() {
    try {
      const res = await fetch("/api/subscription");
      if (res.ok) {
        const data = await res.json();
        setSubscription(data);
      }
    } catch (err) {
      console.error("Failed to fetch subscription:", err);
    }
  }

  async function createProject() {
    if (!newProjectName.trim()) return;

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProjectName.trim(),
          description: newProjectDescription.trim(),
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        if (error.upgrade) {
          alert("You've reached your project limit. Upgrade to Pro for unlimited projects!");
          return;
        }
        throw new Error(error.error || "Failed to create project");
      }

      await fetchProjects();
      setShowNewProjectModal(false);
      setNewProjectName("");
      setNewProjectDescription("");
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function deleteProject(projectId: string) {
    if (!confirm("Delete this project? All rules and assets will be removed.")) return;

    try {
      const res = await fetch(`/api/projects?id=${projectId}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Failed to delete project");

      await fetchProjects();
    } catch (err) {
      console.error("Failed to delete project:", err);
    }
  }

  async function upgradeToP() {
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro" }),
      });

      const { url } = await res.json();
      window.location.href = url;
    } catch (err) {
      console.error("Checkout error:", err);
    }
  }

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <h1 className="text-h1 text-black dark:text-white mb-2">Account Settings</h1>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
            Manage your integrations
          </p>
        </div>

        {/* Success message */}
        {showSuccess && (
          <div className="bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 rounded-xl p-4">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-green-700 dark:text-green-400">
                Successfully connected to Figma!
              </span>
            </div>
          </div>
        )}

        {/* Sync result */}
        {syncResult && (
          <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 rounded-xl p-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center">
                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <span className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                  Synced {syncResult.total} tokens from "{syncResult.fileName}"
                </span>
              </div>
              <p className="text-xs text-blue-600 dark:text-blue-300 ml-7">
                {syncResult.imported} imported, {syncResult.updated} updated
              </p>
            </div>
          </div>
        )}

        {/* Projects Section */}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white mb-1">
                Projects
              </h2>
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                {subscription?.plan === "pro" ? "Unlimited projects" : `${projects.length}/1 projects used`}
              </p>
            </div>
            <button
              onClick={() => setShowNewProjectModal(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold
                bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
            >
              New project
            </button>
          </div>

          {loadingProjects ? (
            <div className="text-sm text-vira-neutral-500 dark:text-zinc-500">Loading...</div>
          ) : (
            <div className="space-y-2">
              {projects.map((project) => (
                <div
                  key={project._id}
                  className="flex items-center justify-between p-3 rounded-lg
                    bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-black dark:text-white">
                        {project.name}
                      </span>
                      {project.isDefault && (
                        <span className="px-2 py-0.5 rounded text-xs font-semibold
                          bg-vira-neutral-200 dark:bg-zinc-700 text-vira-neutral-600 dark:text-zinc-400">
                          Default
                        </span>
                      )}
                    </div>
                    {project.description && (
                      <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mt-0.5">
                        {project.description}
                      </p>
                    )}
                  </div>
                  {!project.isDefault && (
                    <button
                      onClick={() => deleteProject(project._id)}
                      className="text-xs font-semibold text-red-600 dark:text-red-400
                        hover:text-red-700 dark:hover:text-red-300 transition-colors"
                    >
                      Delete
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upgrade CTA (if on free plan) */}
        {subscription?.plan !== "pro" && (
          <div className="bg-gradient-to-r from-vira-primary-500 to-vira-primary-600 rounded-xl p-6 text-white">
            <h3 className="text-lg font-semibold mb-2">Upgrade to Pro</h3>
            <p className="text-sm opacity-90 mb-4">
              Unlock unlimited projects, GitHub integration, and premium features
            </p>
            <button
              onClick={upgradeToP}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold
                bg-white text-vira-primary-600 hover:bg-vira-neutral-100 transition-colors"
            >
              Upgrade for $29/month
            </button>
          </div>
        )}

        {/* Figma Integration */}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white mb-1">
                Figma Integration
              </h2>
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                Sync design tokens from your Figma files
              </p>
            </div>
            <div className="shrink-0">
              <svg className="w-8 h-8" viewBox="0 0 38 57" fill="none">
                <path d="M19 28.5C19 23.2533 23.2533 19 28.5 19C33.7467 19 38 23.2533 38 28.5C38 33.7467 33.7467 38 28.5 38C23.2533 38 19 33.7467 19 28.5Z" fill="#1ABCFE" />
                <path d="M0 47.5C0 42.2533 4.25329 38 9.5 38H19V47.5C19 52.7467 14.7467 57 9.5 57C4.25329 57 0 52.7467 0 47.5Z" fill="#0ACF83" />
                <path d="M19 0V19H28.5C33.7467 19 38 14.7467 38 9.5C38 4.25329 33.7467 0 28.5 0H19Z" fill="#FF7262" />
                <path d="M0 9.5C0 14.7467 4.25329 19 9.5 19H19V0H9.5C4.25329 0 0 4.25329 0 9.5Z" fill="#F24E1E" />
                <path d="M0 28.5C0 33.7467 4.25329 38 9.5 38H19V19H9.5C4.25329 19 0 23.2533 0 28.5Z" fill="#A259FF" />
              </svg>
            </div>
          </div>

          {loadingFigma ? (
            <div className="flex items-center gap-2 text-sm text-vira-neutral-500 dark:text-zinc-500">
              <div className="w-4 h-4 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
              Checking connection...
            </div>
          ) : figmaStatus.connected ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <span className="text-sm font-semibold text-black dark:text-white">
                  Connected to {figmaStatus.email}
                </span>
              </div>
              {figmaStatus.lastSynced && (
                <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                  Last synced: {new Date(figmaStatus.lastSynced).toLocaleString()}
                </p>
              )}

              {/* Sync section */}
              <div className="pt-4 border-t border-vira-neutral-200 dark:border-white/5 space-y-3">
                <div>
                  <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                    Figma File
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={fileKey}
                      onChange={(e) => setFileKey(e.target.value)}
                      placeholder="Paste Figma file URL or file key..."
                      className="flex-1 px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                        bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                        focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                    />
                    {/* Sync progress indicator */}
                    {syncing && (
                      <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 rounded-xl p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-5 h-5 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin shrink-0" />
                          <div className="flex-1">
                            <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                              Syncing design tokens...
                            </p>
                            <p className="text-xs text-blue-600 dark:text-blue-300 mt-0.5">
                              This may take 10-30 seconds. Fetching file data from Figma...
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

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
                      {syncing ? "Syncing..." : "Sync Design Tokens"}
                    </button>
                  </div>
                  <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mt-1">
                    Paste the full Figma file URL (e.g., figma.com/file/abc123/My-Design)
                  </p>
                </div>

                <button
                  onClick={syncFromFigma}
                  disabled={syncing || !fileKey.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                    disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {syncing ? "Syncing..." : "Sync Design Tokens"}
                </button>
              </div>

              <div className="pt-4 border-t border-vira-neutral-200 dark:border-white/5">
                <button
                  onClick={disconnectFigma}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    border border-red-500 text-red-600 dark:text-red-400
                    hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                >
                  Disconnect
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={connectFigma}
              className="px-4 py-2 rounded-lg text-sm font-semibold
                bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
            >
              Connect Figma
            </button>
          )}
        </div>
      </div>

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
                No files found. Make sure you have files in your Figma account.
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

      {/* New Project Modal */}
      {showNewProjectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewProjectModal(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Create new project</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Project name
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="e.g., Marketing Website"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Description (optional)
                </label>
                <textarea
                  value={newProjectDescription}
                  onChange={(e) => setNewProjectDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  rows={3}
                  placeholder="What is this project for?"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewProjectModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={createProject}
                  disabled={!newProjectName.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                    disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Create project
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}