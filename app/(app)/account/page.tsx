"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useClerk, useUser } from "@clerk/nextjs";

export default function AccountPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // GitHub state
  const [githubStatus, setGithubStatus] = useState<{
    connected: boolean;
    username?: string;
  }>({ connected: false });
  const [loadingGithub, setLoadingGithub] = useState(true);

  // Project state
  const [projects, setProjects] = useState<any[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [subscription, setSubscription] = useState<any>(null);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");

  // Slack state
  const [slackStatus, setSlackStatus] = useState<{
    connected: boolean;
    channelName?: string;
  }>({ connected: false });
  const [loadingSlack, setLoadingSlack] = useState(true);
  const [slackWebhookInput, setSlackWebhookInput] = useState("");
  const [slackChannelInput, setSlackChannelInput] = useState("");
  const [slackSaving, setSlackSaving] = useState(false);
  const [slackError, setSlackError] = useState<string | null>(null);

  // Project menu state
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [editingProject, setEditingProject] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  // API Keys state
  const [apiKeys, setApiKeys] = useState<{ _id: string; name: string; keyPreview: string; projectId: string; createdAt: string }[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [showNewKeyModal, setShowNewKeyModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyProjectId, setNewKeyProjectId] = useState("");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [generatedKeyProjectId, setGeneratedKeyProjectId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedGeneratedProjectId, setCopiedGeneratedProjectId] = useState(false);
  const [copiedListProjectId, setCopiedListProjectId] = useState<string | null>(null);

  // Theme
  const { theme, setTheme } = useTheme();
  const { user } = useUser();
  const clerk = useClerk();

  // Success banner
  const [showSuccess, setShowSuccess] = useState(false);

  // Data deletion
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState(false);

  useEffect(() => {
    checkGithubStatus();
    checkSlackStatus();
    fetchProjects();
    fetchSubscription();
    fetchApiKeys();

    if (searchParams.get("github") === "connected") {
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 5000);
    }
  }, [searchParams]);

  async function checkGithubStatus() {
    try {
      const res = await fetch("/api/github/status", { credentials: "include" });
      const data = await res.json();
      setGithubStatus(data);
    } catch (err) {
      console.error("Failed to check GitHub status:", err);
    } finally {
      setLoadingGithub(false);
    }
  }

  async function connectGitHub() {
    window.location.href = "/api/github/connect";
  }

  async function disconnectGitHub() {
    if (!confirm("Disconnect GitHub? PR creation will be disabled.")) return;
    try {
      await fetch("/api/github/status", { method: "DELETE", credentials: "include" });
      setGithubStatus({ connected: false });
    } catch (err) {
      console.error("Failed to disconnect GitHub:", err);
    }
  }

  async function checkSlackStatus() {
    try {
      const res = await fetch("/api/slack", { credentials: "include" });
      const data = await res.json();
      setSlackStatus(data);
    } catch (err) {
      console.error("Failed to check Slack status:", err);
    } finally {
      setLoadingSlack(false);
    }
  }

  async function saveSlack() {
    if (!slackWebhookInput.trim()) return;
    setSlackSaving(true);
    setSlackError(null);
    try {
      const res = await fetch("/api/slack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          webhookUrl: slackWebhookInput.trim(),
          channelName: slackChannelInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save webhook");
      setSlackWebhookInput("");
      setSlackChannelInput("");
      await checkSlackStatus();
    } catch (err: any) {
      setSlackError(err.message);
    } finally {
      setSlackSaving(false);
    }
  }

  async function removeSlack() {
    if (!confirm("Remove Slack integration? Automated audit notifications will stop.")) return;
    try {
      await fetch("/api/slack", { method: "DELETE", credentials: "include" });
      setSlackStatus({ connected: false });
    } catch (err) {
      console.error("Failed to remove Slack:", err);
    }
  }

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
          setShowNewProjectModal(false);
          setShowUpgradeModal(true);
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

  async function renameProject(projectId: string) {
    if (!editName.trim()) { setEditingProject(null); return; }
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim() }),
      });
      if (!res.ok) throw new Error("Failed to rename");
      await fetchProjects();
      setEditingProject(null);
      setActiveMenu(null);
    } catch {
      alert("Failed to rename project");
    }
  }

  async function deleteProject(projectId: string) {
    if (!confirm("Delete this project? All rules and assets will be removed.")) return;
    try {
      const res = await fetch(`/api/projects?id=${projectId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      await fetchProjects();
      setActiveMenu(null);
    } catch {
      alert("Failed to delete project");
    }
  }

  async function setDefaultProject(projectId: string) {
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setAsDefault: true }),
      });
      if (!res.ok) throw new Error("Failed to set as default");
      await fetchProjects();
      setActiveMenu(null);
    } catch {
      alert("Failed to set as default");
    }
  }

  async function fetchApiKeys() {
    try {
      const res = await fetch("/api/keys", { credentials: "include" });
      const data = await res.json();
      setApiKeys(data);
    } catch (err) {
      console.error("Failed to fetch API keys:", err);
    } finally {
      setLoadingKeys(false);
    }
  }

  async function generateApiKey() {
    if (!newKeyName.trim() || !newKeyProjectId) return;
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: newKeyName.trim(), projectId: newKeyProjectId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate key");
      setGeneratedKey(data.key);
      setGeneratedKeyProjectId(newKeyProjectId);
      setNewKeyName("");
      setNewKeyProjectId("");
      setShowNewKeyModal(false);
      await fetchApiKeys();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function revokeApiKey(id: string) {
    if (!confirm("Revoke this API key? The Figma plugin will stop working until a new key is generated.")) return;
    try {
      await fetch(`/api/keys?id=${id}`, { method: "DELETE", credentials: "include" });
      await fetchApiKeys();
    } catch (err) {
      console.error("Failed to revoke key:", err);
    }
  }

  async function deleteAllData() {
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/user/delete-data", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete data");
      }
      setDeleteSuccess(true);
    } catch (err: any) {
      setDeleteError(err.message);
    } finally {
      setDeleteLoading(false);
    }
  }

  const atProjectLimit = subscription && projects.length >= subscription.projectLimit;

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        <div>
          <h1 className="text-h1 text-black dark:text-white mb-2">Account Settings</h1>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
            Manage your projects and integrations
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
                Successfully connected to GitHub!
              </span>
            </div>
          </div>
        )}

        {/* Projects Section */}
        <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white mb-1">Projects</h2>
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                {subscription?.plan === "pro" ? "Unlimited projects" : `${projects.length}/3 projects used`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {atProjectLimit && subscription?.plan !== "pro" && (
                <button
                  onClick={() => router.push("/pricing")}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border border-vira-primary-500 text-vira-primary-600 dark:text-vira-primary-400 hover:bg-vira-primary-50 dark:hover:bg-vira-primary-500/10 transition-colors"
                >
                  Upgrade to add more
                </button>
              )}
              <button
                onClick={() => setShowNewProjectModal(true)}
                disabled={atProjectLimit && subscription?.plan !== "pro"}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                + New project
              </button>
            </div>
          </div>

          {loadingProjects ? (
            <div className="text-sm text-vira-neutral-500 dark:text-zinc-500">Loading...</div>
          ) : (
            <div className="space-y-2">
              {projects.map((project) => (
                <div
                  key={project._id}
                  className="flex items-center justify-between p-3 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10"
                >
                  <div className="flex-1">
                    {editingProject === project._id ? (
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onBlur={() => renameProject(project._id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") renameProject(project._id);
                          if (e.key === "Escape") setEditingProject(null);
                        }}
                        autoFocus
                        className="w-full px-2 py-1 text-sm border border-vira-primary-500 rounded bg-white dark:bg-zinc-800 text-black dark:text-white outline-none"
                      />
                    ) : (
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-black dark:text-white">
                            {project.name}
                          </span>
                          {project.isDefault && (
                            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-vira-neutral-200 dark:bg-zinc-700 text-vira-neutral-600 dark:text-zinc-400">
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
                    )}
                  </div>

                  <div className="relative">
                    <button
                      onClick={() => setActiveMenu(activeMenu === project._id ? null : project._id)}
                      className="p-1 rounded hover:bg-vira-neutral-200 dark:hover:bg-zinc-700 transition-colors"
                    >
                      <svg className="w-5 h-5 text-vira-neutral-600 dark:text-zinc-400" fill="currentColor" viewBox="0 0 24 24">
                        <circle cx="12" cy="5" r="2" />
                        <circle cx="12" cy="12" r="2" />
                        <circle cx="12" cy="19" r="2" />
                      </svg>
                    </button>

                    {activeMenu === project._id && (
                      <>
                        <div className="fixed inset-0 z-10" onClick={() => setActiveMenu(null)} />
                        <div className="absolute right-0 mt-1 w-48 rounded-lg z-20 overflow-hidden border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                          <button
                            onClick={() => { setEditingProject(project._id); setEditName(project.name); setActiveMenu(null); }}
                            className="w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
                          >
                            Rename
                          </button>
                          {!project.isDefault && (
                            <>
                              <button
                                onClick={() => setDefaultProject(project._id)}
                                className="w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
                              >
                                Set as default
                              </button>
                              <button
                                onClick={() => deleteProject(project._id)}
                                className="w-full text-left px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* GitHub Integration */}
        <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white mb-1">GitHub Integration</h2>
              {!githubStatus.connected && (
                <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                  Open pull requests with auto-fixed design token violations
                </p>
              )}
            </div>
            <div className="shrink-0">
              <svg className="w-8 h-8 text-black dark:text-white" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
              </svg>
            </div>
          </div>

          {loadingGithub ? (
            <div className="flex items-center gap-2 text-sm text-vira-neutral-500 dark:text-zinc-500">
              <div className="w-4 h-4 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
              Checking connection...
            </div>
          ) : githubStatus.connected ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <span className="text-sm font-semibold text-black dark:text-white">
                  Connected as @{githubStatus.username}
                </span>
              </div>
              <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                Vira can now open PRs in any repo you have access to.
              </p>
              <div className="pt-4 border-t border-vira-neutral-200 dark:border-white/5">
                <button
                  onClick={disconnectGitHub}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border border-red-500 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                >
                  Disconnect
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={connectGitHub}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
            >
              Connect GitHub
            </button>
          )}
        </div>

        {/* Slack Notifications */}
        <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white mb-1">Slack Notifications</h2>
              {!slackStatus.connected && (
                <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                  Receive automated brand audit alerts in Slack
                </p>
              )}
            </div>
            <div className="shrink-0">
              <svg className="w-8 h-8" viewBox="0 0 54 54" fill="none">
                <path d="M19.712.133a5.381 5.381 0 0 0-5.376 5.387 5.381 5.381 0 0 0 5.376 5.386h5.376V5.52A5.381 5.381 0 0 0 19.712.133m0 14.365H5.376A5.381 5.381 0 0 0 0 19.884a5.381 5.381 0 0 0 5.376 5.387h14.336a5.381 5.381 0 0 0 5.376-5.387 5.381 5.381 0 0 0-5.376-5.386" fill="#36C5F0"/>
                <path d="M53.76 19.884a5.381 5.381 0 0 0-5.376-5.386 5.381 5.381 0 0 0-5.376 5.386v5.387h5.376a5.381 5.381 0 0 0 5.376-5.387m-14.336 0V5.52A5.381 5.381 0 0 0 34.048.133a5.381 5.381 0 0 0-5.376 5.387v14.364a5.381 5.381 0 0 0 5.376 5.387 5.381 5.381 0 0 0 5.376-5.387" fill="#2EB67D"/>
                <path d="M34.048 54a5.381 5.381 0 0 0 5.376-5.387 5.381 5.381 0 0 0-5.376-5.386h-5.376v5.386A5.381 5.381 0 0 0 34.048 54m0-14.365h14.336a5.381 5.381 0 0 0 5.376-5.386 5.381 5.381 0 0 0-5.376-5.387H34.048a5.381 5.381 0 0 0-5.376 5.387 5.381 5.381 0 0 0 5.376 5.386" fill="#ECB22E"/>
                <path d="M0 34.249a5.381 5.381 0 0 0 5.376 5.386 5.381 5.381 0 0 0 5.376-5.386v-5.387H5.376A5.381 5.381 0 0 0 0 34.249m14.336 0v14.364A5.381 5.381 0 0 0 19.712 54a5.381 5.381 0 0 0 5.376-5.387V34.249a5.381 5.381 0 0 0-5.376-5.387 5.381 5.381 0 0 0-5.376 5.387" fill="#E01E5A"/>
              </svg>
            </div>
          </div>

          {loadingSlack ? (
            <div className="flex items-center gap-2 text-sm text-vira-neutral-500 dark:text-zinc-500">
              <div className="w-4 h-4 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
              Checking connection...
            </div>
          ) : slackStatus.connected ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <span className="text-sm font-semibold text-black dark:text-white">
                  Connected{slackStatus.channelName ? ` to #${slackStatus.channelName}` : ""} ✓
                </span>
              </div>
              <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                Vira will post audit results to your Slack channel after each scheduled scan.
              </p>
              <div className="pt-4 border-t border-vira-neutral-200 dark:border-white/5">
                <button
                  onClick={removeSlack}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border border-red-500 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                Create an incoming webhook at{" "}
                <span className="font-mono bg-vira-neutral-100 dark:bg-zinc-800 px-1 rounded">api.slack.com/apps</span>
                {" "}→ paste the URL here.
              </p>
              <div className="space-y-2">
                <input
                  type="url"
                  value={slackWebhookInput}
                  onChange={(e) => { setSlackWebhookInput(e.target.value); setSlackError(null); }}
                  placeholder="https://hooks.slack.com/services/…"
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={slackChannelInput}
                    onChange={(e) => setSlackChannelInput(e.target.value)}
                    placeholder="channel-name (optional)"
                    className="flex-1 px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  />
                  <button
                    onClick={saveSlack}
                    disabled={slackSaving || !slackWebhookInput.trim()}
                    className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {slackSaving ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
              {slackError && (
                <p className="text-xs text-red-600 dark:text-red-400">{slackError}</p>
              )}
            </div>
          )}
        </div>

        {/* Plugin API Keys */}
        <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white mb-1">Plugin API Keys</h2>
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                Used to authenticate the Vira Figma plugin
              </p>
            </div>
            <button
              onClick={() => setShowNewKeyModal(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
            >
              Generate key
            </button>
          </div>

          {generatedKey && (
            <div className="mb-4 p-4 bg-vira-primary-50 dark:bg-vira-primary-500/10 border border-vira-primary-200 dark:border-vira-primary-500/20 rounded-xl space-y-2">
              <p className="text-xs font-semibold text-vira-primary-700 dark:text-vira-primary-400">
                Copy this key now — it won&apos;t be shown again
              </p>
              <div className="flex items-center gap-2">
                <span className="text-xs text-vira-primary-600 dark:text-vira-primary-400 w-20 shrink-0">API Key</span>
                <code className="flex-1 text-xs font-mono bg-white dark:bg-zinc-900 px-3 py-2 rounded-lg border border-vira-primary-200 dark:border-vira-primary-500/20 text-black dark:text-white truncate">
                  {generatedKey}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(generatedKey);
                    setCopiedKey(true);
                    setTimeout(() => setCopiedKey(false), 2000);
                  }}
                  className="px-3 py-2 rounded-lg text-xs font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors whitespace-nowrap"
                >
                  {copiedKey ? "Copied!" : "Copy"}
                </button>
              </div>
              {generatedKeyProjectId && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-vira-primary-600 dark:text-vira-primary-400 w-20 shrink-0">Project ID</span>
                  <code className="flex-1 text-xs font-mono bg-white dark:bg-zinc-900 px-3 py-2 rounded-lg border border-vira-primary-200 dark:border-vira-primary-500/20 text-black dark:text-white truncate">
                    {generatedKeyProjectId}
                  </code>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(generatedKeyProjectId);
                      setCopiedGeneratedProjectId(true);
                      setTimeout(() => setCopiedGeneratedProjectId(false), 2000);
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors whitespace-nowrap"
                  >
                    {copiedGeneratedProjectId ? "Copied!" : "Copy"}
                  </button>
                </div>
              )}
            </div>
          )}

          {loadingKeys ? (
            <div className="text-sm text-vira-neutral-500 dark:text-zinc-500">Loading...</div>
          ) : apiKeys.length === 0 ? (
            <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
              No keys yet. Generate one to connect the Figma plugin.
            </p>
          ) : (
            <div className="space-y-2">
              {apiKeys.map((k) => (
                <div
                  key={k._id}
                  className="flex items-center justify-between p-3 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-black dark:text-white">{k.name}</p>
                    <p className="text-xs font-mono text-vira-neutral-500 dark:text-zinc-500">
                      {k.keyPreview}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-xs font-mono text-vira-neutral-400 dark:text-zinc-600 truncate">
                        project ID: {k.projectId}
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(k.projectId);
                          setCopiedListProjectId(k._id);
                          setTimeout(() => setCopiedListProjectId(null), 2000);
                        }}
                        className="text-xs font-semibold text-vira-primary-500 hover:text-vira-primary-600 whitespace-nowrap shrink-0"
                      >
                        {copiedListProjectId === k._id ? "Copied!" : "Copy ID"}
                      </button>
                    </div>
                  </div>
                  <button
                    onClick={() => revokeApiKey(k._id)}
                    className="ml-3 px-3 py-1.5 rounded-lg text-xs font-semibold border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors shrink-0"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Appearance */}
        <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
          <h2 className="text-lg font-semibold mb-1" style={{ color: "var(--ui-text-1)" }}>Appearance</h2>
          <p className="text-sm mb-4" style={{ color: "var(--ui-text-muted)" }}>Choose how Vira looks on this device</p>
          <div className="flex gap-3">
            {(["light", "dark", "system"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                className="flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors capitalize"
                style={
                  theme === t
                    ? { backgroundColor: "var(--ui-text-1)", color: "var(--ui-bg-1)", borderColor: "var(--ui-text-1)" }
                    : { backgroundColor: "transparent", color: "var(--ui-text-muted)", borderColor: "var(--color-border)" }
                }
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Sign out */}
        <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
          <h2
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "15px",
              fontWeight: 500,
              color: "var(--ui-text-1)",
              marginBottom: "12px",
            }}
          >
            Session
          </h2>
          {user?.primaryEmailAddress?.emailAddress && (
            <p
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "13px",
                color: "var(--ui-text-muted)",
                marginBottom: "16px",
              }}
            >
              Signed in as {user.primaryEmailAddress.emailAddress}
            </p>
          )}
          <button
            onClick={() => clerk.signOut({ redirectUrl: "/sign-in" })}
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "13px",
              fontWeight: 500,
              color: "var(--ui-text-1)",
              backgroundColor: "var(--color-surface-1, var(--ui-bg-2))",
              border: "1px solid var(--color-border)",
              borderRadius: "8px",
              padding: "8px 16px",
              cursor: "pointer",
              transition: "opacity 150ms",
            }}
            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.opacity = "0.7")}
            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.opacity = "1")}
          >
            Sign out
          </button>
        </div>

        {/* Data & Privacy */}
        <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
          <h2
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "15px",
              fontWeight: 500,
              color: "var(--ui-text-1)",
              marginBottom: "12px",
            }}
          >
            Data &amp; Privacy
          </h2>
          <p
            style={{
              fontFamily: "var(--font-serif)",
              fontSize: "14px",
              color: "var(--ui-text-muted)",
              lineHeight: 1.6,
              marginBottom: "16px",
            }}
          >
            You can request deletion of all your Vira data at any time. This includes your audit
            history, Memory rules, API keys, and project data. This action cannot be undone.
          </p>
          <button
            onClick={() => { setShowDeleteModal(true); setDeleteError(null); setDeleteSuccess(false); }}
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "14px",
              fontWeight: 500,
              color: "var(--ui-text-1)",
              backgroundColor: "var(--color-surface, var(--ui-bg-2))",
              border: "1px solid var(--color-border)",
              borderRadius: "8px",
              padding: "8px 16px",
              cursor: "pointer",
              transition: "opacity 150ms",
            }}
            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.opacity = "0.7")}
            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.opacity = "1")}
          >
            Delete all my data
          </button>
        </div>
      </div>

      {/* Upgrade Modal */}
      {showUpgradeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowUpgradeModal(false)}>
          <div className="rounded-2xl max-w-md w-full p-6 border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-full bg-vira-primary-100 dark:bg-vira-primary-500/10 flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6 text-vira-primary-600 dark:text-vira-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-black dark:text-white mb-2">Project Limit Reached</h2>
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                You&apos;ve reached your limit of 3 projects. Upgrade to add unlimited projects.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowUpgradeModal(false)}
                className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => router.push("/pricing")}
                className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
              >
                View Plans
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New API Key Modal */}
      {showNewKeyModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewKeyModal(false)}>
          <div className="rounded-2xl max-w-lg w-full p-6 border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Generate API key</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Key name</label>
                <input
                  type="text"
                  autoFocus
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && newKeyName.trim() && newKeyProjectId) generateApiKey(); }}
                  placeholder="e.g., Figma Plugin – Marketing"
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Project</label>
                <select
                  value={newKeyProjectId}
                  onChange={(e) => setNewKeyProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                >
                  <option value="">Select a project…</option>
                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowNewKeyModal(false); setNewKeyName(""); setNewKeyProjectId(""); }}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={generateApiKey}
                  disabled={!newKeyName.trim() || !newKeyProjectId}
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Generate
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Data Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => !deleteLoading && setShowDeleteModal(false)}
        >
          <div
            className="rounded-2xl max-w-md w-full p-6 border"
            style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "15px",
                fontWeight: 500,
                color: "var(--ui-text-1)",
                marginBottom: "12px",
              }}
            >
              Delete all your data?
            </h2>
            <p
              style={{
                fontFamily: "var(--font-serif)",
                fontSize: "14px",
                color: "var(--ui-text-muted)",
                lineHeight: 1.6,
                marginBottom: "20px",
              }}
            >
              This will permanently delete your audit history, Memory rules, API keys, and all
              project data. Your Vira account will remain active but empty. This cannot be undone.
            </p>

            {deleteError && (
              <p
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  color: "var(--color-vira-accent-500, #ef4444)",
                  marginBottom: "16px",
                }}
              >
                {deleteError}
              </p>
            )}

            {deleteSuccess ? (
              <p
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "14px",
                  color: "var(--ui-text-1)",
                }}
              >
                Your data has been deleted.
              </p>
            ) : (
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowDeleteModal(false)}
                  disabled={deleteLoading}
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "14px",
                    fontWeight: 500,
                    color: "var(--ui-text-muted)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    padding: "8px 16px",
                    borderRadius: "8px",
                    opacity: deleteLoading ? 0.5 : 1,
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={deleteAllData}
                  disabled={deleteLoading}
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "14px",
                    fontWeight: 500,
                    color: "var(--ui-text-1)",
                    backgroundColor: "var(--color-surface, var(--ui-bg-2))",
                    border: "1px solid var(--color-border)",
                    borderRadius: "8px",
                    padding: "8px 16px",
                    cursor: deleteLoading ? "not-allowed" : "pointer",
                    opacity: deleteLoading ? 0.5 : 1,
                    transition: "opacity 150ms",
                  }}
                >
                  {deleteLoading ? "Deleting…" : "Yes, delete everything"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Project Modal */}
      {showNewProjectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewProjectModal(false)}>
          <div className="rounded-2xl max-w-lg w-full p-6 border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Create new project</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Project name</label>
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="e.g., Marketing Website"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">Description (optional)</label>
                <textarea
                  value={newProjectDescription}
                  onChange={(e) => setNewProjectDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white text-sm focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  rows={3}
                  placeholder="What is this project for?"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewProjectModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={createProject}
                  disabled={!newProjectName.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
