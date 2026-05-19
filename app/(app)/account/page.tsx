"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useClerk, useUser } from "@clerk/nextjs";
import { useProject } from "@/lib/context/ProjectContext";

const CATEGORIES = ["Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"] as const;
type Category = typeof CATEGORIES[number];

const CATEGORY_LAYERS: Record<Category, { layer: number; label: string }> = {
  Colors:     { layer: 1, label: "Core" },
  Typography: { layer: 1, label: "Core" },
  Size:       { layer: 2, label: "System" },
  Spacing:    { layer: 2, label: "System" },
  Radius:     { layer: 2, label: "System" },
  Motion:     { layer: 3, label: "Expression" },
  Other:      { layer: 2, label: "System" },
};

const DEFAULT_TOLERANCES: Record<Category, number> = {
  Colors: 0, Typography: 0, Size: 5, Spacing: 10, Radius: 10, Motion: 20, Other: 0,
};

interface BrandContext {
  _id: string;
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  active: boolean;
  tolerances: Partial<Record<Category, number | null>>;
}

type ActiveSection = "profile" | "billing" | "projects" | "integrations" | "api-keys" | "security" | "activity";

export default function AccountPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { projectId } = useProject();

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

  // Profile photo
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoStatus, setPhotoStatus] = useState<null | "uploading" | "done" | "error">(null);

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setPhotoStatus("uploading");
    try {
      await user.setProfileImage({ file });
      setPhotoStatus("done");
    } catch {
      setPhotoStatus("error");
    }
  }

  // Success banner
  const [showSuccess, setShowSuccess] = useState(false);

  // Data deletion
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState(false);

  // Brand Latitude
  const [tolerances, setTolerances] = useState<Record<Category, number>>({ ...DEFAULT_TOLERANCES });
  const [toleranceLoading, setToleranceLoading] = useState(false);
  const [toleranceSavedFor, setToleranceSavedFor] = useState<Category | null>(null);
  const [contexts, setContexts] = useState<BrandContext[]>([]);
  const [contextsLoading, setContextsLoading] = useState(false);
  const [showContextForm, setShowContextForm] = useState(false);
  const [ctxName, setCtxName] = useState("");
  const [ctxDescription, setCtxDescription] = useState("");
  const [ctxStartDate, setCtxStartDate] = useState("");
  const [ctxEndDate, setCtxEndDate] = useState("");
  const [ctxTolerances, setCtxTolerances] = useState<Partial<Record<Category, number>>>({});
  const [ctxSaving, setCtxSaving] = useState(false);
  const [ctxError, setCtxError] = useState<string | null>(null);
  const [deletingContextId, setDeletingContextId] = useState<string | null>(null);
  const debounceRefs = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [activeSection, setActiveSection] = useState<ActiveSection>("profile");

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

  const fetchTolerance = useCallback(async (pid: string) => {
    setToleranceLoading(true);
    try {
      const res = await fetch(`/api/projects/${pid}/tolerance`, { credentials: "include" });
      if (!res.ok) return;
      const { categories } = await res.json();
      setTolerances((prev) => ({ ...prev, ...categories }));
    } catch {
      // non-fatal
    } finally {
      setToleranceLoading(false);
    }
  }, []);

  const fetchContexts = useCallback(async (pid: string) => {
    setContextsLoading(true);
    try {
      const res = await fetch(`/api/projects/${pid}/contexts`, { credentials: "include" });
      if (!res.ok) return;
      const { contexts: data } = await res.json();
      setContexts(data);
    } catch {
      // non-fatal
    } finally {
      setContextsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!projectId) return;
    fetchTolerance(projectId);
    fetchContexts(projectId);
  }, [projectId, fetchTolerance, fetchContexts]);

  function handleSliderChange(cat: Category, value: number) {
    setTolerances((prev) => ({ ...prev, [cat]: value }));
    clearTimeout(debounceRefs.current[cat]);
    debounceRefs.current[cat] = setTimeout(async () => {
      if (!projectId) return;
      try {
        await fetch(`/api/projects/${projectId}/tolerance`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ categories: { [cat]: value } }),
        });
        setToleranceSavedFor(cat);
        setTimeout(() => setToleranceSavedFor(null), 1800);
      } catch {
        // non-fatal
      }
    }, 500);
  }

  async function saveContext() {
    if (!projectId || !ctxName.trim() || !ctxStartDate || !ctxEndDate) return;
    setCtxSaving(true);
    setCtxError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/contexts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: ctxName.trim(),
          description: ctxDescription.trim() || undefined,
          startDate: ctxStartDate,
          endDate: ctxEndDate,
          tolerances: ctxTolerances,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to save context");
      }
      setShowContextForm(false);
      setCtxName(""); setCtxDescription(""); setCtxStartDate(""); setCtxEndDate(""); setCtxTolerances({});
      await fetchContexts(projectId);
    } catch (err: any) {
      setCtxError(err.message);
    } finally {
      setCtxSaving(false);
    }
  }

  async function deleteContext(contextId: string) {
    if (!projectId || !confirm("Delete this campaign context?")) return;
    setDeletingContextId(contextId);
    try {
      await fetch(`/api/projects/${projectId}/contexts/${contextId}`, {
        method: "DELETE",
        credentials: "include",
      });
      await fetchContexts(projectId);
    } finally {
      setDeletingContextId(null);
    }
  }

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

  const sectionLabels: Record<ActiveSection, string> = {
    profile: "Profile",
    billing: "Billing",
    projects: "Projects",
    integrations: "Integrations",
    "api-keys": "API Keys",
    security: "Security & Privacy",
    activity: "Activity",
  };

  return (
    <div style={{ display: "flex", flex: "1 0 0", overflow: "hidden" }}>

      {/* ── Secondary nav — desktop ─────────────────────────────── */}
      <nav
        className="desktop-only"
        style={{
          width: "220px",
          minWidth: "220px",
          borderRight: "1px solid var(--ui-border)",
          overflowY: "auto",
          paddingTop: "28px",
          flexShrink: 0,
        }}
      >
        {[
          {
            group: "ACCOUNT",
            items: [
              { id: "profile", label: "Profile" },
              { id: "billing", label: "Billing" },
            ],
          },
          {
            group: "WORKSPACE",
            items: [
              { id: "projects", label: "Projects" },
              { id: "integrations", label: "Integrations" },
              { id: "api-keys", label: "API Keys" },
            ],
          },
          {
            group: "SECURITY",
            items: [
              { id: "security", label: "Security & Privacy" },
              { id: "activity", label: "Activity" },
            ],
          },
        ].map(({ group, items }) => (
          <div key={group} style={{ marginBottom: "20px" }}>
            <div style={{ padding: "0 16px 6px" }}>
              <span style={{
                fontSize: "10px",
                fontWeight: 600,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "var(--ui-text-muted)",
                fontFamily: "var(--font-sans)",
              }}>
                {group}
              </span>
            </div>
            {items.map(({ id, label }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveSection(id as ActiveSection)}
                  style={{
                    display: "block",
                    width: "100%",
                    padding: "8px 16px 8px 14px",
                    boxSizing: "border-box",
                    background: isActive ? "var(--ui-fill-4)" : "transparent",
                    borderTop: "none",
                    borderRight: "none",
                    borderBottom: "none",
                    borderLeft: `2px solid ${isActive ? "var(--ui-text-1)" : "transparent"}`,
                    cursor: "pointer",
                    textAlign: "left",
                    fontFamily: "var(--font-sans)",
                    fontSize: "14px",
                    color: isActive ? "var(--ui-text-1)" : "var(--ui-text-2)",
                    fontWeight: isActive ? 500 : 400,
                    transition: "background 150ms ease, color 150ms ease",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* ── Right content panel ─────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: "auto", minWidth: 0 }}>

        {/* Mobile chip bar */}
        <div
          className="mobile-only"
          style={{
            overflowX: "auto",
            gap: "8px",
            padding: "16px 20px 0",
            flexShrink: 0,
            flexWrap: "nowrap",
          }}
        >
          {(Object.keys(sectionLabels) as ActiveSection[]).map((s) => {
            const isActive = activeSection === s;
            return (
              <button
                key={s}
                onClick={() => setActiveSection(s)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "20px",
                  border: `1px solid ${isActive ? "var(--ui-text-1)" : "var(--ui-border)"}`,
                  background: isActive ? "var(--ui-fill-4)" : "transparent",
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  fontWeight: isActive ? 500 : 400,
                  color: isActive ? "var(--ui-text-1)" : "var(--ui-text-2)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {sectionLabels[s]}
              </button>
            );
          })}
        </div>

        <div style={{ padding: "32px", maxWidth: "680px" }}>

          <div style={{ marginBottom: "28px" }}>
            <h1 style={{
              fontFamily: "var(--font-sans)",
              fontSize: "20px",
              fontWeight: 600,
              color: "var(--ui-text-1)",
              margin: 0,
            }}>
              {sectionLabels[activeSection]}
            </h1>
          </div>

          {/* ── PROFILE ──────────────────────────────────────────── */}
          {activeSection === "profile" && (
            <>
              {user && (() => {
                const email = user.emailAddresses?.[0]?.emailAddress ?? "";
                const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || email;
                const initials =
                  [user.firstName?.[0], user.lastName?.[0]].filter(Boolean).join("").toUpperCase() ||
                  user.primaryEmailAddress?.emailAddress?.[0]?.toUpperCase() ||
                  "?";
                const hasPhoto = !!user.imageUrl && !user.imageUrl.includes("gravatar");
                const photoLabel =
                  photoStatus === "uploading" ? "Uploading…" :
                  photoStatus === "done" ? "Photo updated" :
                  photoStatus === "error" ? "Upload failed" :
                  "Change photo";
                return (
                  <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "28px" }}>
                    {hasPhoto ? (
                      <div style={{ width: 40, height: 40, borderRadius: "50%", overflow: "hidden", flexShrink: 0 }}>
                        <img src={user.imageUrl} alt="Profile" style={{ width: 40, height: 40, objectFit: "cover" }} />
                      </div>
                    ) : (
                      <div style={{
                        width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        background: "color-mix(in srgb, var(--color-vira-primary-500) 20%, transparent)",
                        border: "1px solid color-mix(in srgb, var(--color-vira-primary-500) 40%, transparent)",
                        fontFamily: "var(--font-sans)", fontSize: 14, fontWeight: 500,
                        color: "var(--color-vira-primary-500)",
                      }}>
                        {initials}
                      </div>
                    )}
                    <div>
                      <p style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
                        {displayName}
                      </p>
                      <button
                        onClick={() => photoInputRef.current?.click()}
                        style={{
                          fontFamily: "var(--font-sans)", fontSize: "13px",
                          color: "var(--color-vira-primary-500)",
                          background: "none", border: "none", cursor: "pointer",
                          padding: 0, marginTop: 4,
                        }}
                      >
                        {photoLabel}
                      </button>
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={handlePhotoChange}
                      />
                    </div>
                  </div>
                );
              })()}

              <div style={{ borderTop: "1px solid var(--ui-border)", marginBottom: "28px" }} />

              <div>
                <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px" }}>
                  Appearance
                </h2>
                <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-muted)", margin: "0 0 16px" }}>
                  Choose how Vira looks on this device
                </p>
                <div style={{ display: "flex", gap: "12px" }}>
                  {(["light", "dark", "system"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTheme(t)}
                      style={{
                        flex: 1,
                        padding: "8px 0",
                        borderRadius: "8px",
                        fontFamily: "var(--font-sans)",
                        fontSize: "14px",
                        fontWeight: 500,
                        cursor: "pointer",
                        textTransform: "capitalize",
                        border: `1px solid ${theme === t ? "var(--ui-text-1)" : "var(--ui-border)"}`,
                        background: theme === t ? "var(--ui-text-1)" : "transparent",
                        color: theme === t ? "var(--ui-fill-1)" : "var(--ui-text-muted)",
                        transition: "background 150ms ease, color 150ms ease, border-color 150ms ease",
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ── BILLING ──────────────────────────────────────────── */}
          {activeSection === "billing" && (
            <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
              <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px" }}>
                Current plan
              </h2>
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "24px", fontWeight: 600, color: "var(--ui-text-1)", margin: "0 0 4px", textTransform: "capitalize" }}>
                {subscription?.plan ?? "Free"}
              </p>
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-muted)", margin: "0 0 20px" }}>
                {subscription?.plan === "pro"
                  ? "Unlimited projects"
                  : `${projects.length} / ${subscription?.projectLimit ?? 3} projects used`}
              </p>
              {subscription?.plan !== "pro" && (
                <button
                  onClick={() => router.push("/pricing")}
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
                >
                  Upgrade to Pro
                </button>
              )}
            </div>
          )}

          {/* ── PROJECTS ─────────────────────────────────────────── */}
          {activeSection === "projects" && (
            <>
              {showSuccess && (
                <div className="bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 rounded-xl p-4 mb-6">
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

              <div className="rounded-xl border p-6 mb-8" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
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

              {/* Brand Latitude */}
              <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                <h2 className="text-lg font-semibold mb-1" style={{ color: "var(--ui-text-1)" }}>Brand Latitude</h2>
                <p className="text-sm mb-5" style={{ fontFamily: "var(--font-serif)", color: "var(--ui-text-muted)" }}>
                  Configure how strictly Vira enforces each token category. Layer 1 tokens are always enforced. Layer 2 and 3 tokens respect these tolerances.
                </p>

                {!projectId ? (
                  <p className="text-sm" style={{ color: "var(--ui-text-muted)" }}>Select a project to configure tolerances.</p>
                ) : toleranceLoading ? (
                  <p className="text-sm" style={{ color: "var(--ui-text-muted)" }}>Loading…</p>
                ) : (
                  <div className="space-y-4">
                    {CATEGORIES.map((cat) => {
                      const { layer, label } = CATEGORY_LAYERS[cat];
                      const val = tolerances[cat] ?? DEFAULT_TOLERANCES[cat];
                      const pct = val;
                      const isExpression = layer === 3;
                      const savedHere = toleranceSavedFor === cat;
                      return (
                        <div key={cat} className="flex items-center gap-4">
                          <div className="flex items-center gap-2 w-36 shrink-0">
                            <span className="text-sm font-medium" style={{ fontFamily: "var(--font-sans)", color: "var(--ui-text-1)" }}>
                              {cat}
                            </span>
                            <span
                              className="text-[10px] px-1.5 py-0.5 rounded border"
                              style={{
                                fontFamily: "var(--font-sans)",
                                background: isExpression
                                  ? "color-mix(in srgb, var(--color-vira-primary-500) 10%, transparent)"
                                  : "var(--ui-bg-2)",
                                color: isExpression
                                  ? "color-mix(in srgb, var(--color-vira-primary-500) 70%, transparent)"
                                  : "var(--ui-text-muted)",
                                borderColor: isExpression
                                  ? "color-mix(in srgb, var(--color-vira-primary-500) 30%, transparent)"
                                  : "var(--color-border)",
                              }}
                            >
                              {label}
                            </span>
                          </div>
                          <div className="flex-1">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={val}
                              onChange={(e) => handleSliderChange(cat, Number(e.target.value))}
                              className="w-full h-1 rounded-full appearance-none cursor-pointer"
                              style={{
                                background: `linear-gradient(to right, var(--color-vira-primary-500) 0%, var(--color-vira-primary-500) ${pct}%, var(--color-border) ${pct}%, var(--color-border) 100%)`,
                              }}
                            />
                          </div>
                          <div className="w-14 text-right shrink-0">
                            {savedHere ? (
                              <span className="text-xs" style={{ color: "var(--color-vira-primary-500)", fontFamily: "var(--font-sans)" }}>Saved</span>
                            ) : (
                              <span className="text-sm font-medium tabular-nums" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}>
                                ±{val}%
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {projectId && (
                  <div className="mt-8">
                    <div className="mb-1">
                      <span className="text-sm font-semibold" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}>
                        Campaign contexts
                      </span>
                    </div>
                    <p className="text-xs mb-4" style={{ fontFamily: "var(--font-serif)", color: "var(--ui-text-muted)", fontStyle: "italic" }}>
                      Override tolerances for a specific campaign or time period. Active contexts take precedence over your base settings.
                    </p>

                    {contextsLoading ? (
                      <p className="text-xs" style={{ color: "var(--ui-text-muted)" }}>Loading…</p>
                    ) : (
                      <div className="space-y-2">
                        {contexts.map((ctx) => {
                          const now = new Date();
                          const start = new Date(ctx.startDate);
                          const end = new Date(ctx.endDate);
                          const isCurrentlyActive = ctx.active && start <= now && end >= now;
                          const overrides = Object.entries(ctx.tolerances).filter(([, v]) => v !== null && v !== undefined) as [string, number][];
                          return (
                            <div
                              key={ctx._id}
                              className="rounded-lg p-3"
                              style={{ background: "var(--ui-bg-2)", border: "1px solid var(--color-border)" }}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-medium" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}>
                                      {ctx.name}
                                    </span>
                                    {isCurrentlyActive && (
                                      <span
                                        className="text-[10px] px-1.5 py-0.5 rounded"
                                        style={{
                                          background: "color-mix(in srgb, var(--color-vira-primary-500) 12%, transparent)",
                                          color: "var(--color-vira-primary-500)",
                                          fontFamily: "var(--font-sans)",
                                          fontWeight: 500,
                                        }}
                                      >
                                        Active
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs mt-0.5" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>
                                    {start.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                                    {" — "}
                                    {end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                                  </p>
                                  {overrides.length > 0 && (
                                    <p className="text-xs mt-1" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>
                                      {overrides.map(([cat, v]) => `${cat}: ±${v}%`).join(" · ")}
                                    </p>
                                  )}
                                </div>
                                <button
                                  onClick={() => deleteContext(ctx._id)}
                                  disabled={deletingContextId === ctx._id}
                                  className="shrink-0 text-xs px-2 py-1 rounded border transition-opacity disabled:opacity-40"
                                  style={{
                                    fontFamily: "var(--font-sans)",
                                    color: "#ef4444",
                                    borderColor: "rgba(239,68,68,0.2)",
                                    background: "transparent",
                                  }}
                                >
                                  {deletingContextId === ctx._id ? "…" : "Delete"}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {contexts.length === 0 && !showContextForm && (
                          <p className="text-xs" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>
                            No campaign contexts yet.
                          </p>
                        )}
                      </div>
                    )}

                    {showContextForm ? (
                      <div
                        className="mt-3 rounded-lg p-4 space-y-3"
                        style={{ background: "var(--ui-bg-2)", border: "1px solid var(--color-border)" }}
                      >
                        <input
                          type="text"
                          value={ctxName}
                          onChange={(e) => setCtxName(e.target.value)}
                          placeholder="Campaign name"
                          className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                          style={{ background: "var(--ui-bg-1)", border: "1px solid var(--color-border)", color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
                        />
                        <input
                          type="text"
                          value={ctxDescription}
                          onChange={(e) => setCtxDescription(e.target.value)}
                          placeholder="Description (optional)"
                          className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                          style={{ background: "var(--ui-bg-1)", border: "1px solid var(--color-border)", color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-xs mb-1 block" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>Start date</label>
                            <input
                              type="date"
                              value={ctxStartDate}
                              onChange={(e) => setCtxStartDate(e.target.value)}
                              className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                              style={{ background: "var(--ui-bg-1)", border: "1px solid var(--color-border)", color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
                            />
                          </div>
                          <div>
                            <label className="text-xs mb-1 block" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>End date</label>
                            <input
                              type="date"
                              value={ctxEndDate}
                              onChange={(e) => setCtxEndDate(e.target.value)}
                              className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                              style={{ background: "var(--ui-bg-1)", border: "1px solid var(--color-border)", color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <p className="text-xs" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>
                            Tolerance overrides (leave blank to inherit base settings)
                          </p>
                          {CATEGORIES.map((cat) => (
                            <div key={cat} className="flex items-center gap-3">
                              <span className="text-xs w-24 shrink-0" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}>{cat}</span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={ctxTolerances[cat] ?? ""}
                                onChange={(e) => {
                                  const v = e.target.value === "" ? undefined : Number(e.target.value);
                                  setCtxTolerances((prev) => {
                                    const next = { ...prev };
                                    if (v === undefined) delete next[cat];
                                    else next[cat] = v;
                                    return next;
                                  });
                                }}
                                placeholder="—"
                                className="w-20 rounded px-2 py-1 text-sm outline-none text-center"
                                style={{ background: "var(--ui-bg-1)", border: "1px solid var(--color-border)", color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
                              />
                              <span className="text-xs" style={{ color: "var(--ui-text-muted)" }}>%</span>
                            </div>
                          ))}
                        </div>
                        {ctxError && (
                          <p className="text-xs" style={{ color: "#ef4444", fontFamily: "var(--font-sans)" }}>{ctxError}</p>
                        )}
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={saveContext}
                            disabled={ctxSaving || !ctxName.trim() || !ctxStartDate || !ctxEndDate}
                            className="px-4 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                            style={{ background: "var(--color-vira-primary-500)", color: "#fff", fontFamily: "var(--font-sans)" }}
                          >
                            {ctxSaving ? "Saving…" : "Save context"}
                          </button>
                          <button
                            onClick={() => { setShowContextForm(false); setCtxError(null); }}
                            className="px-4 py-1.5 rounded-lg text-sm"
                            style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setShowContextForm(true)}
                        className="mt-3 text-sm font-medium"
                        style={{ color: "var(--color-vira-primary-500)", fontFamily: "var(--font-sans)" }}
                      >
                        + Add context
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ── INTEGRATIONS ─────────────────────────────────────── */}
          {activeSection === "integrations" && (
            <>
              <div className="rounded-xl border p-6 mb-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-black dark:text-white mb-1">GitHub</h2>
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
            </>
          )}

          {/* ── API KEYS ──────────────────────────────────────────── */}
          {activeSection === "api-keys" && (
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
                      onClick={() => { navigator.clipboard.writeText(generatedKey); setCopiedKey(true); setTimeout(() => setCopiedKey(false), 2000); }}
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
                        onClick={() => { navigator.clipboard.writeText(generatedKeyProjectId); setCopiedGeneratedProjectId(true); setTimeout(() => setCopiedGeneratedProjectId(false), 2000); }}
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
                        <p className="text-xs font-mono text-vira-neutral-500 dark:text-zinc-500">{k.keyPreview}</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-xs font-mono text-vira-neutral-400 dark:text-zinc-600 truncate">
                            project ID: {k.projectId}
                          </span>
                          <button
                            onClick={() => { navigator.clipboard.writeText(k.projectId); setCopiedListProjectId(k._id); setTimeout(() => setCopiedListProjectId(null), 2000); }}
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
          )}

          {/* ── SECURITY & PRIVACY ───────────────────────────────── */}
          {activeSection === "security" && (
            <>
              <div className="rounded-xl border p-6 mb-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", marginBottom: "12px" }}>
                  Session
                </h2>
                {user?.primaryEmailAddress?.emailAddress && (
                  <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-muted)", marginBottom: "16px" }}>
                    Signed in as {user.primaryEmailAddress.emailAddress}
                  </p>
                )}
                <button
                  onClick={() => clerk.signOut({ redirectUrl: "/sign-in" })}
                  style={{
                    fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500,
                    color: "var(--ui-text-1)", backgroundColor: "var(--color-surface-1, var(--ui-bg-2))",
                    border: "1px solid var(--color-border)", borderRadius: "8px",
                    padding: "8px 16px", cursor: "pointer", transition: "opacity 150ms",
                  }}
                  onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.opacity = "0.7")}
                  onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.opacity = "1")}
                >
                  Sign out
                </button>
              </div>

              <div className="rounded-xl border p-6" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}>
                <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", marginBottom: "12px" }}>
                  Data &amp; Privacy
                </h2>
                <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-muted)", lineHeight: 1.6, marginBottom: "16px" }}>
                  You can request deletion of all your Vira data at any time. This includes your audit
                  history, Memory rules, API keys, and project data. This action cannot be undone.
                </p>
                <button
                  onClick={() => { setShowDeleteModal(true); setDeleteError(null); setDeleteSuccess(false); }}
                  style={{
                    fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500,
                    color: "var(--ui-text-1)", backgroundColor: "var(--color-surface, var(--ui-bg-2))",
                    border: "1px solid var(--color-border)", borderRadius: "8px",
                    padding: "8px 16px", cursor: "pointer", transition: "opacity 150ms",
                  }}
                  onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.opacity = "0.7")}
                  onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.opacity = "1")}
                >
                  Delete all my data
                </button>
              </div>
            </>
          )}

          {/* ── ACTIVITY ─────────────────────────────────────────── */}
          {activeSection === "activity" && (
            <p style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-muted)" }}>
              Activity log coming soon.
            </p>
          )}

        </div>
      </div>

      {/* ── Modals ──────────────────────────────────────────────── */}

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
              <button onClick={() => setShowUpgradeModal(false)} className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors">
                Cancel
              </button>
              <button onClick={() => router.push("/pricing")} className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors">
                View Plans
              </button>
            </div>
          </div>
        </div>
      )}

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
                <button type="button" onClick={() => { setShowNewKeyModal(false); setNewKeyName(""); setNewKeyProjectId(""); }} className="px-4 py-2 rounded-lg text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors">
                  Cancel
                </button>
                <button onClick={generateApiKey} disabled={!newKeyName.trim() || !newKeyProjectId} className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                  Generate
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => !deleteLoading && setShowDeleteModal(false)}
        >
          <div className="rounded-2xl max-w-md w-full p-6 border" style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", marginBottom: "12px" }}>
              Delete all your data?
            </h2>
            <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-muted)", lineHeight: 1.6, marginBottom: "20px" }}>
              This will permanently delete your audit history, Memory rules, API keys, and all
              project data. Your Vira account will remain active but empty. This cannot be undone.
            </p>
            {deleteError && (
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--color-vira-accent-500, #ef4444)", marginBottom: "16px" }}>
                {deleteError}
              </p>
            )}
            {deleteSuccess ? (
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-1)" }}>
                Your data has been deleted.
              </p>
            ) : (
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowDeleteModal(false)}
                  disabled={deleteLoading}
                  style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--ui-text-muted)", background: "none", border: "none", cursor: "pointer", padding: "8px 16px", borderRadius: "8px", opacity: deleteLoading ? 0.5 : 1 }}
                >
                  Cancel
                </button>
                <button
                  onClick={deleteAllData}
                  disabled={deleteLoading}
                  style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--ui-text-1)", backgroundColor: "var(--color-surface, var(--ui-bg-2))", border: "1px solid var(--color-border)", borderRadius: "8px", padding: "8px 16px", cursor: deleteLoading ? "not-allowed" : "pointer", opacity: deleteLoading ? 0.5 : 1, transition: "opacity 150ms" }}
                >
                  {deleteLoading ? "Deleting…" : "Yes, delete everything"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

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
                <button type="button" onClick={() => setShowNewProjectModal(false)} className="px-4 py-2 rounded-lg text-sm font-semibold text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors">
                  Cancel
                </button>
                <button onClick={createProject} disabled={!newProjectName.trim()} className="px-4 py-2 rounded-lg text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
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
