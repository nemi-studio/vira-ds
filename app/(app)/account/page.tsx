"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import type { ReactNode, RefObject, ChangeEvent, Dispatch, SetStateAction } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useClerk, useUser } from "@clerk/nextjs";
import { useProject } from "@/lib/context/ProjectContext";
import { Button, Chip, IconButton } from "@/components/ui";
import { SettingsSection } from "@/components/SettingsSection";
import { getDetailedAuditHistory } from "@/app/actions/audit";
import { STRIPE_PLANS } from "@/lib/stripe-plans";
import { BRAND } from "@/constants/brand";

// ── Constants & Types ─────────────────────────────────────────────────────────

const CATEGORIES = ["Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"] as const;
type Category = typeof CATEGORIES[number];


type ActiveSection =
  | "profile" | "billing" | "projects" | "integrations"
  | "activity";

const VALID_SECTIONS: ActiveSection[] = [
  "profile", "billing", "projects", "integrations",
  "activity",
];

type SetState<T> = Dispatch<SetStateAction<T>>;
type RouterLike = { push: (href: string) => void };


// ── ProfileSection ────────────────────────────────────────────────────────────

const TIMEZONES: string[] =
  typeof Intl !== "undefined" && typeof (Intl as any).supportedValuesOf === "function"
    ? (Intl as any).supportedValuesOf("timeZone")
    : [];

function ProfileSection({
  user,
  theme,
  setTheme,
  photoStatus,
  photoInputRef,
  handlePhotoChange,
  clerk,
}: {
  user: ReturnType<typeof useUser>["user"];
  theme: string | undefined;
  setTheme: (t: string) => void;
  photoStatus: null | "uploading" | "done" | "error";
  photoInputRef: RefObject<HTMLInputElement>;
  handlePhotoChange: (e: ChangeEvent<HTMLInputElement>) => void;
  clerk: ReturnType<typeof useClerk>;
}) {
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [displayNameSaved, setDisplayNameSaved] = useState(false);
  const [timezoneValue, setTimezoneValue] = useState("");
  const [timezoneSaving, setTimezoneSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayNameInput([user.firstName, user.lastName].filter(Boolean).join(" ") || "");
    const tz = (user.unsafeMetadata as any)?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    setTimezoneValue(tz);
  }, [user]);

  async function saveDisplayName() {
    if (!user) return;
    const trimmed = displayNameInput.trim();
    const parts = trimmed.split(/\s+/);
    try {
      await user.update({ firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") || "" });
      setDisplayNameSaved(true);
      setTimeout(() => setDisplayNameSaved(false), 2000);
    } catch { /* non-fatal */ }
  }

  async function handleTimezoneChange(tz: string) {
    if (!user) return;
    setTimezoneValue(tz);
    setTimezoneSaving(true);
    try {
      await user.update({ unsafeMetadata: { ...(user.unsafeMetadata as Record<string, unknown>), timezone: tz } });
    } catch { /* non-fatal */ } finally {
      setTimezoneSaving(false);
    }
  }

  if (!user) return null;

  const email = user.emailAddresses?.[0]?.emailAddress ?? "";
  const initials =
    [user.firstName?.[0], user.lastName?.[0]].filter(Boolean).join("").toUpperCase() ||
    user.primaryEmailAddress?.emailAddress?.[0]?.toUpperCase() || "?";
  const hasPhoto = !!user.imageUrl && !user.imageUrl.includes("gravatar");
  const photoLabel =
    photoStatus === "uploading" ? "Uploading…" :
    photoStatus === "done"      ? "Photo updated" :
    photoStatus === "error"     ? "Upload failed" :
    "Change photo";

  const fieldInputClass = "w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none";
  const fieldLabelStyle: React.CSSProperties = { fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", display: "block", margin: "0 0 6px" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
    <SettingsSection title="Profile" description="Manage your name, photo, and preferences.">

      {/* Avatar row */}
      <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "var(--section-gap)" }}>
        {hasPhoto ? (
          <div style={{ width: 40, height: 40, borderRadius: "50%", overflow: "hidden", flexShrink: 0 }}>
            <img src={user.imageUrl} alt="Profile" style={{ width: 40, height: 40, objectFit: "cover" }} />
          </div>
        ) : (
          <div style={{
            width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            background: "color-mix(in srgb, var(--primary-500) 20%, transparent)",
            border: "1px solid color-mix(in srgb, var(--primary-500) 40%, transparent)",
            fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500,
            color: "var(--primary-500)",
          }}>
            {initials}
          </div>
        )}
        <div>
          <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
            {email}
          </p>
          <button
            onClick={() => photoInputRef.current?.click()}
            style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 4 }}
          >
            {photoLabel}
          </button>
          <input ref={photoInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handlePhotoChange} />
        </div>
      </div>

      {/* Display name */}
      <div style={{ marginBottom: "var(--1-25)" }}>
        <label style={fieldLabelStyle}>Display name</label>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <input
            type="text"
            value={displayNameInput}
            onChange={(e) => { setDisplayNameInput(e.target.value); setDisplayNameSaved(false); }}
            onBlur={saveDisplayName}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            placeholder="Your name"
            className={fieldInputClass}
            style={{ fontSize: "var(--text-secondary)" }}
          />
          {displayNameSaved && (
            <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--primary-500)", whiteSpace: "nowrap", flexShrink: 0 }}>
              Saved
            </span>
          )}
        </div>
      </div>

      {/* Timezone */}
      <div style={{ marginBottom: "var(--1-75)" }}>
        <label style={fieldLabelStyle}>Timezone</label>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 8px" }}>
          Used for Watch scheduling and audit timestamps.
        </p>
        <div style={{ position: "relative" }}>
          <select
            value={timezoneValue}
            onChange={(e) => handleTimezoneChange(e.target.value)}
            className={fieldInputClass}
            style={{ fontSize: "var(--text-secondary)", appearance: "auto" }}
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>{tz.replace(/_/g, " ")}</option>
            ))}
          </select>
          {timezoneSaving && (
            <span style={{ position: "absolute", right: "var(--0-75)", top: "50%", transform: "translateY(-50%)", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", pointerEvents: "none" }}>
              Saving…
            </span>
          )}
        </div>
      </div>

      {/* Divider */}
      <div style={{ borderTop: "1px solid var(--ui-border)", marginBottom: "28px" }} />

      {/* Appearance */}
      <div style={{ marginBottom: "28px" }}>
        <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px" }}>
          Appearance
        </h3>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 16px" }}>
          Choose how Vira looks on this device
        </p>
        <div style={{ display: "flex", gap: "var(--card-gap)" }}>
          {(["light", "dark", "system"] as const).map((t) => (
            <Chip key={t} variant="category" active={theme === t} onClick={() => setTheme(t)}>
              {t}
            </Chip>
          ))}
        </div>
      </div>

      {/* Sign out */}
      <div style={{ borderTop: "1px solid var(--ui-border)", paddingTop: "var(--1-25)" }}>
        <Button variant="ghost" onClick={() => clerk.signOut({ redirectUrl: "/sign-in" })}>Sign out</Button>
      </div>

    </SettingsSection>
    </div>
  );
}

// ── BillingSection ────────────────────────────────────────────────────────────

function BillingSection({
  subscription,
  projects,
  router,
}: {
  subscription: any;
  projects: any[];
  router: RouterLike;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
    <SettingsSection title="Billing" description="Your current subscription plan and usage.">
      <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-page-title)", fontWeight: 600, color: "var(--ui-text-1)", margin: "0 0 4px", textTransform: "capitalize" }}>
        {subscription?.plan ?? "Free"}
      </p>
      <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 20px" }}>
        {subscription?.plan === "pro"
          ? "Unlimited projects"
          : `${projects.length} / ${STRIPE_PLANS.free.projectLimit} projects used`}
      </p>
      {subscription?.plan !== "pro" && (
        <Button variant="primary" onClick={() => router.push("/pricing")}>Upgrade to Pro</Button>
      )}
    </SettingsSection>
    </div>
  );
}

// ── ProjectsSection ───────────────────────────────────────────────────────────

function ProjectsSection({
  showSuccess,
  projects,
  loadingProjects,
  subscription,
  projectId,
  atProjectLimit,
  activeMenu,
  setActiveMenu,
  editingProject,
  setEditingProject,
  editName,
  setEditName,
  renameProject,
  deleteProject,
  setDefaultProject,
  setShowNewProjectModal,
  onDeletePulseClick,
  onExportPDF,
  onExportCSV,
  onCopyLink,
  setShowDeleteModal,
  setDeleteError,
  setDeleteSuccess,
  router,
  upgradeLoading,
  onUpgrade,
}: {
  showSuccess: boolean;
  projects: any[];
  loadingProjects: boolean;
  subscription: any;
  projectId: string | null | undefined;
  atProjectLimit: any;
  activeMenu: string | null;
  setActiveMenu: SetState<string | null>;
  editingProject: string | null;
  setEditingProject: SetState<string | null>;
  editName: string;
  setEditName: SetState<string>;
  renameProject: (id: string) => void;
  deleteProject: (id: string, name: string) => void;
  setDefaultProject: (id: string) => void;
  setShowNewProjectModal: SetState<boolean>;
  onDeletePulseClick: (project: { id: string; name: string }) => void;
  onExportPDF: (projectId: string) => void;
  onExportCSV: (projectId: string) => void;
  onCopyLink: (projectId: string) => void;
  setShowDeleteModal: SetState<boolean>;
  setDeleteError: SetState<string | null>;
  setDeleteSuccess: SetState<boolean>;
  router: RouterLike;
  upgradeLoading: boolean;
  onUpgrade: () => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
      {showSuccess && (
        <div className="bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 rounded-xl" style={{ padding: "var(--card-gap)", marginBottom: "var(--section-gap)" }}>
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
              <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <span style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--relationship-positive)" }}>
              Successfully connected to GitHub!
            </span>
          </div>
        </div>
      )}

      <SettingsSection
        title="Projects"
        description={subscription?.plan === "pro" ? "Unlimited projects" : `${projects.length}/${STRIPE_PLANS.free.projectLimit} projects used`}
        action={
          <div style={{ display: "flex", alignItems: "center", gap: "var(--card-gap)" }}>
            {atProjectLimit && subscription?.plan !== "pro" && (
              <Button variant="ghost" disabled={upgradeLoading} onClick={onUpgrade}>{upgradeLoading ? "Redirecting…" : "Upgrade to add more"}</Button>
            )}
            <Button variant="primary" disabled={atProjectLimit && subscription?.plan !== "pro"} onClick={() => setShowNewProjectModal(true)}>+ New project</Button>
          </div>
        }
      >

        {loadingProjects ? (
          <div style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>Loading...</div>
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
                      className="w-full px-2 py-1 border border-vira-primary-500 rounded bg-white dark:bg-zinc-800 text-black dark:text-white outline-none"
                      style={{ fontSize: "var(--text-secondary)" }}
                    />
                  ) : (
                    <div>
                      <div className="flex items-center gap-2">
                        <span style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>{project.name}</span>
                        {project.isDefault && <Chip variant="badge">Default</Chip>}
                      </div>
                      {project.description && (
                        <p className="mt-0.5" style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>{project.description}</p>
                      )}
                    </div>
                  )}
                </div>

                <div className="relative">
                  <IconButton icon="more_vert" onClick={() => setActiveMenu(activeMenu === project._id ? null : project._id)} />

                  {activeMenu === project._id && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setActiveMenu(null)} />
                      <div style={{ position: "absolute", right: 0, marginTop: "4px", width: "192px", borderRadius: "var(--radius-xs)", zIndex: 20, backgroundColor: "var(--ui-fill-1)", border: "1px solid var(--ui-border)", boxShadow: "0 4px 12px rgba(0,0,0,0.08)", padding: "4px" }}>
                        <button
                          onClick={() => { setEditingProject(project._id); setEditName(project.name); setActiveMenu(null); }}
                          style={{ width: "100%", textAlign: "left", padding: "var(--0-5) var(--0-75)", fontSize: "var(--body-3)", color: "var(--ui-text-1)", borderRadius: "var(--radius-xs)", background: "transparent", border: "none", cursor: "pointer", fontFamily: "var(--font-jakarta)" }}
                          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--ui-fill-3)")}
                          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                        >
                          Rename
                        </button>
                        {!project.isDefault && (
                          <>
                            <button
                              onClick={() => setDefaultProject(project._id)}
                              style={{ width: "100%", textAlign: "left", padding: "var(--0-5) var(--0-75)", fontSize: "var(--body-3)", color: "var(--ui-text-1)", borderRadius: "var(--radius-xs)", background: "transparent", border: "none", cursor: "pointer", fontFamily: "var(--font-jakarta)" }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--ui-fill-3)")}
                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                            >
                              Set as default
                            </button>
                            <button
                              onClick={() => deleteProject(project._id, project.name)}
                              style={{ width: "100%", textAlign: "left", padding: "var(--0-5) var(--0-75)", fontSize: "var(--body-3)", color: "var(--color-destructive)", borderRadius: "var(--radius-xs)", background: "transparent", border: "none", cursor: "pointer", fontFamily: "var(--font-jakarta)" }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--ui-fill-3)")}
                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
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
      </SettingsSection>

      {/* Export */}
      {!loadingProjects && projects.length > 0 && (
        <SettingsSection title="Export" description="Download or share your project data." flush>
          {projects.map((project, i) => (
            <div
              key={project._id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "var(--1)",
                padding: "var(--1)",
                borderBottom: i < projects.length - 1 ? "1px solid var(--color-border)" : "none",
              }}
            >
              <div style={{ flex: 1 }}>
                <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
                  Pulse data
                  {projects.length > 1 && (
                    <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}> — {project.name}</span>
                  )}
                </h3>
                <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
                  Export audit history and compliance scores for this project.
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", flexShrink: 0, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <Button variant="ghost" size="sm" onClick={() => onExportPDF(project._id)}>Export as PDF</Button>
                <Button variant="ghost" size="sm" onClick={() => onExportCSV(project._id)}>Export as CSV</Button>
                <Button variant="ghost" size="sm" onClick={() => onCopyLink(project._id)}>Copy link</Button>
              </div>
            </div>
          ))}
        </SettingsSection>
      )}

      {/* Danger zone */}
      {!loadingProjects && (
        <SettingsSection danger>
          {/* Per-project: Delete Pulse data */}
          {projects.map((project, i) => (
            <div
              key={project._id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "var(--1)",
                padding: "var(--1)",
                borderBottom: "1px solid color-mix(in srgb, var(--relationship-negative) 20%, transparent)",
              }}
            >
              <div style={{ flex: 1 }}>
                <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
                  Delete Pulse data
                  {projects.length > 1 && (
                    <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}> — {project.name}</span>
                  )}
                </h3>
                <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
                  Permanently removes all audit history, scan results, fixes, and relationship suggestions for this project. This cannot be undone.
                </p>
              </div>
              <button
                onClick={() => onDeletePulseClick({ id: project._id, name: project.name })}
                style={{
                  flexShrink: 0,
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--relationship-negative)",
                  background: "color-mix(in srgb, var(--relationship-negative) 8%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--relationship-negative) 30%, transparent)",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                  whiteSpace: "nowrap",
                }}
              >
                Delete Pulse data
              </button>
            </div>
          ))}

          {/* Account-level: Delete all data — more severe, separated visually */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              padding: "var(--1-25) var(--1)",
              borderTop: projects.length > 0
                ? "1px solid color-mix(in srgb, var(--relationship-negative) 40%, transparent)"
                : "none",
            }}
          >
            <div style={{ flex: 1 }}>
              <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
                Delete all data
              </h3>
              <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
                Permanently deletes your account data including all projects, tokens, audit history, API keys, and settings. This cannot be undone.
              </p>
            </div>
            <button
              onClick={() => { setShowDeleteModal(true); setDeleteError(null); setDeleteSuccess(false); }}
              style={{
                flexShrink: 0,
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                fontWeight: 500,
                color: "var(--relationship-negative)",
                background: "color-mix(in srgb, var(--relationship-negative) 8%, transparent)",
                border: "1px solid color-mix(in srgb, var(--relationship-negative) 30%, transparent)",
                borderRadius: "var(--radius-pill)",
                padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                cursor: "pointer",
                lineHeight: "var(--line-height-ui)",
                whiteSpace: "nowrap",
              }}
            >
              Delete all my data
            </button>
          </div>
        </SettingsSection>
      )}

    </div>
  );
}

// ── IntegrationsSection ───────────────────────────────────────────────────────

function IntegrationsSection({
  githubStatus,
  loadingGithub,
  connectGitHub,
  disconnectGitHub,
  slackStatus,
  loadingSlack,
  slackWebhookInput,
  setSlackWebhookInput,
  slackChannelInput,
  setSlackChannelInput,
  slackSaving,
  slackError,
  setSlackError,
  saveSlack,
  removeSlack,
  apiKeys,
  loadingKeys,
  generatedKey,
  generatedKeyProjectId,
  copiedKey,
  setCopiedKey,
  copiedGeneratedProjectId,
  setCopiedGeneratedProjectId,
  copiedListProjectId,
  setCopiedListProjectId,
  revokeApiKey,
  setShowNewKeyModal,
}: {
  githubStatus: { connected: boolean; username?: string };
  loadingGithub: boolean;
  connectGitHub: () => void;
  disconnectGitHub: () => void;
  slackStatus: { connected: boolean; channelName?: string };
  loadingSlack: boolean;
  slackWebhookInput: string;
  setSlackWebhookInput: SetState<string>;
  slackChannelInput: string;
  setSlackChannelInput: SetState<string>;
  slackSaving: boolean;
  slackError: string | null;
  setSlackError: SetState<string | null>;
  saveSlack: () => void;
  removeSlack: () => void;
  apiKeys: { _id: string; name: string; keyPreview: string; projectId: string; createdAt: string }[];
  loadingKeys: boolean;
  generatedKey: string | null;
  generatedKeyProjectId: string | null;
  copiedKey: boolean;
  setCopiedKey: SetState<boolean>;
  copiedGeneratedProjectId: boolean;
  setCopiedGeneratedProjectId: SetState<boolean>;
  copiedListProjectId: string | null;
  setCopiedListProjectId: SetState<string | null>;
  revokeApiKey: (id: string) => void;
  setShowNewKeyModal: SetState<boolean>;
}) {
  const githubIcon = (
    <svg className="w-8 h-8 text-black dark:text-white" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
    </svg>
  );

  const slackIcon = (
    <svg className="w-8 h-8" viewBox="0 0 54 54" fill="none" aria-hidden="true">
      <path d="M19.712.133a5.381 5.381 0 0 0-5.376 5.387 5.381 5.381 0 0 0 5.376 5.386h5.376V5.52A5.381 5.381 0 0 0 19.712.133m0 14.365H5.376A5.381 5.381 0 0 0 0 19.884a5.381 5.381 0 0 0 5.376 5.387h14.336a5.381 5.381 0 0 0 5.376-5.387 5.381 5.381 0 0 0-5.376-5.386" fill="#36C5F0"/>
      <path d="M53.76 19.884a5.381 5.381 0 0 0-5.376-5.386 5.381 5.381 0 0 0-5.376 5.386v5.387h5.376a5.381 5.381 0 0 0 5.376-5.387m-14.336 0V5.52A5.381 5.381 0 0 0 34.048.133a5.381 5.381 0 0 0-5.376 5.387v14.364a5.381 5.381 0 0 0 5.376 5.387 5.381 5.381 0 0 0 5.376-5.387" fill="#2EB67D"/>
      <path d="M34.048 54a5.381 5.381 0 0 0 5.376-5.387 5.381 5.381 0 0 0-5.376-5.386h-5.376v5.386A5.381 5.381 0 0 0 34.048 54m0-14.365h14.336a5.381 5.381 0 0 0 5.376-5.386 5.381 5.381 0 0 0-5.376-5.387H34.048a5.381 5.381 0 0 0-5.376 5.387 5.381 5.381 0 0 0 5.376 5.386" fill="#ECB22E"/>
      <path d="M0 34.249a5.381 5.381 0 0 0 5.376 5.386 5.381 5.381 0 0 0 5.376-5.386v-5.387H5.376A5.381 5.381 0 0 0 0 34.249m14.336 0v14.364A5.381 5.381 0 0 0 19.712 54a5.381 5.381 0 0 0 5.376-5.387V34.249a5.381 5.381 0 0 0-5.376-5.387 5.381 5.381 0 0 0-5.376 5.387" fill="#E01E5A"/>
    </svg>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
      <SettingsSection
        title="GitHub"
        description="Open pull requests with auto-fixed design token violations"
        action={githubIcon}
      >
        {loadingGithub ? (
          <div className="flex items-center gap-2" style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
            <div className="w-4 h-4 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
            Checking connection...
          </div>
        ) : githubStatus.connected ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500" />
              <span style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>Connected as @{githubStatus.username}</span>
            </div>
            <p style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Vira can now open PRs in any repo you have access to.</p>
            <div className="pt-4 border-t border-vira-neutral-200 dark:border-white/5">
              <Button variant="text-danger" size="sm" onClick={disconnectGitHub}>Disconnect</Button>
            </div>
          </div>
        ) : (
          <Button variant="primary" onClick={connectGitHub}>Connect GitHub</Button>
        )}
      </SettingsSection>

      <SettingsSection
        title="Slack"
        description="Receive automated brand audit alerts in Slack"
        action={slackIcon}
      >
        {loadingSlack ? (
          <div className="flex items-center gap-2" style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
            <div className="w-4 h-4 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
            Checking connection...
          </div>
        ) : slackStatus.connected ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500" />
              <span style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>
                Connected{slackStatus.channelName ? ` to #${slackStatus.channelName}` : ""} ✓
              </span>
            </div>
            <p style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Vira will post audit results to your Slack channel after each scheduled scan.</p>
            <div className="pt-4 border-t border-vira-neutral-200 dark:border-white/5">
              <Button variant="text-danger" size="sm" onClick={removeSlack}>Remove</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
              Create an incoming webhook at{" "}
              <span className="bg-vira-neutral-100 dark:bg-zinc-800 px-1 rounded" style={{ fontFamily: "var(--font-jetbrains)" }}>api.slack.com/apps</span>
              {" "}→ paste the URL here.
            </p>
            <div className="space-y-2">
              <input
                type="url" value={slackWebhookInput}
                onChange={(e) => { setSlackWebhookInput(e.target.value); setSlackError(null); }}
                placeholder="https://hooks.slack.com/services/…"
                className="px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                style={{ fontSize: "var(--text-secondary)", width: "100%", maxWidth: "400px", display: "block" }}
              />
              <div className="flex gap-2" style={{ maxWidth: "400px" }}>
                <input
                  type="text" value={slackChannelInput}
                  onChange={(e) => setSlackChannelInput(e.target.value)}
                  placeholder="channel-name (optional)"
                  className="flex-1 px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  style={{ fontSize: "var(--text-secondary)" }}
                />
                <Button variant="primary" loading={slackSaving} disabled={slackSaving || !slackWebhookInput.trim()} onClick={saveSlack}>{slackSaving ? "Saving…" : "Save"}</Button>
              </div>
            </div>
            {slackError && <p style={{ fontSize: "var(--text-small)", color: "var(--color-destructive)" }}>{slackError}</p>}
          </div>
        )}
      </SettingsSection>

      <SettingsSection
        title="Plugin API Keys"
        description="Used to authenticate the Vira Figma plugin."
        action={<Button variant="primary" onClick={() => setShowNewKeyModal(true)}>Generate key</Button>}
      >

        <div style={{ display: "flex", flexDirection: "column", gap: "var(--card-gap)", marginBottom: "var(--section-gap)" }}>
          <h3 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
            How to connect
          </h3>
          <ol style={{ margin: 0, paddingLeft: "var(--1-25)", display: "flex", flexDirection: "column", gap: "var(--0-5)" }}>
            <li style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
              Install the Vira plugin from Figma Community{" "}
              <a
                href={BRAND.figmaPluginUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--primary-500)", textDecoration: "none" }}
              >
                Install plugin →
              </a>
            </li>
            <li style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
              Generate a key for your project below
            </li>
            <li style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
              In the plugin: paste your API key and Project ID, click{" "}
              <strong>Collect variables &amp; styles</strong>, then click{" "}
              <strong>Sync to Vira</strong>
            </li>
            <li style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
              Tokens appear in Memory and Vira begins analysing them for suggested relationships
            </li>
          </ol>
        </div>

        {generatedKey && (
          <div className="mb-4 p-4 bg-vira-primary-50 dark:bg-vira-primary-500/10 border border-vira-primary-200 dark:border-vira-primary-500/20 space-y-2" style={{ borderRadius: "var(--card-radius-list)" }}>
            <p style={{ fontSize: "var(--text-small)", fontWeight: 600, color: "var(--primary-500)" }}>Copy this key now — it won&apos;t be shown again</p>
            <div className="flex items-center gap-2">
              <span className="w-20 shrink-0" style={{ fontSize: "var(--text-small)", color: "var(--primary-500)" }}>API Key</span>
              <code className="flex-1 bg-white dark:bg-zinc-900 px-3 py-2 rounded-lg border border-vira-primary-200 dark:border-vira-primary-500/20 text-black dark:text-white truncate" style={{ fontSize: "var(--text-small)", fontFamily: "var(--font-jetbrains)" }}>
                {generatedKey}
              </code>
              <Button variant="ghost" size="sm" onClick={() => { navigator.clipboard.writeText(generatedKey); setCopiedKey(true); setTimeout(() => setCopiedKey(false), 2000); }}>{copiedKey ? "Copied!" : "Copy"}</Button>
            </div>
            {generatedKeyProjectId && (
              <div className="flex items-center gap-2">
                <span className="w-20 shrink-0" style={{ fontSize: "var(--text-small)", color: "var(--primary-500)" }}>Project ID</span>
                <code className="flex-1 bg-white dark:bg-zinc-900 px-3 py-2 rounded-lg border border-vira-primary-200 dark:border-vira-primary-500/20 text-black dark:text-white truncate" style={{ fontSize: "var(--text-small)", fontFamily: "var(--font-jetbrains)" }}>
                  {generatedKeyProjectId}
                </code>
                <Button variant="ghost" size="sm" onClick={() => { navigator.clipboard.writeText(generatedKeyProjectId); setCopiedGeneratedProjectId(true); setTimeout(() => setCopiedGeneratedProjectId(false), 2000); }}>{copiedGeneratedProjectId ? "Copied!" : "Copy"}</Button>
              </div>
            )}
          </div>
        )}

        {loadingKeys ? (
          <div style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>Loading...</div>
        ) : apiKeys.length === 0 ? (
          <p style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>No keys yet. Generate one to connect the Figma plugin.</p>
        ) : (
          <div className="space-y-2">
            {apiKeys.map((k) => (
              <div key={k._id} className="flex items-center justify-between p-3 rounded-lg bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10">
                <div className="flex-1 min-w-0">
                  <p style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>{k.name}</p>
                  <p style={{ fontSize: "var(--text-small)", fontFamily: "var(--font-jetbrains)", color: "var(--ui-text-2)" }}>{k.keyPreview}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="truncate" style={{ fontSize: "var(--text-small)", fontFamily: "var(--font-jetbrains)", color: "var(--ui-text-2)" }}>project ID: {k.projectId}</span>
                    <Button variant="text" size="sm" onClick={() => { navigator.clipboard.writeText(k.projectId); setCopiedListProjectId(k._id); setTimeout(() => setCopiedListProjectId(null), 2000); }}>{copiedListProjectId === k._id ? "Copied!" : "Copy ID"}</Button>
                  </div>
                </div>
                <Button variant="text-danger" size="sm" onClick={() => revokeApiKey(k._id)}>Revoke</Button>
              </div>
            ))}
          </div>
        )}
      </SettingsSection>
    </div>
  );
}

// ── ActivitySection ───────────────────────────────────────────────────────────

function ActivitySection() {
  return (
    <SettingsSection title="Activity" description="Audit events and account actions.">
      <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
        Activity log coming soon.
      </p>
    </SettingsSection>
  );
}

// ── AccountPage ───────────────────────────────────────────────────────────────

function AccountPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { projectId } = useProject();

  const [activeSection, setActiveSection] = useState<ActiveSection>("profile");

  // Read hash on mount and keep activeSection in sync with URL hash changes.
  // Next.js App Router's <Link> uses history.pushState internally, which does
  // NOT fire the native hashchange event. We intercept pushState/replaceState
  // to catch those, and also listen to hashchange (native) and popstate
  // (back/forward) for full coverage.
  useEffect(() => {
    function readHash() {
      const hash = window.location.hash.slice(1);
      if ((VALID_SECTIONS as string[]).includes(hash)) {
        setActiveSection(hash as ActiveSection);
      } else if (!hash) {
        setActiveSection("profile");
      }
    }

    readHash();

    window.addEventListener("hashchange", readHash);
    window.addEventListener("popstate", readHash);

    const origPush = history.pushState;
    const origReplace = history.replaceState;

    history.pushState = function(...args: Parameters<typeof history.pushState>) {
      origPush.apply(history, args);
      readHash();
    };
    history.replaceState = function(...args: Parameters<typeof history.replaceState>) {
      origReplace.apply(history, args);
      readHash();
    };

    return () => {
      window.removeEventListener("hashchange", readHash);
      window.removeEventListener("popstate", readHash);
      history.pushState = origPush;
      history.replaceState = origReplace;
    };
  }, []);

  // Activate the correct section when arriving via ?section=projects (ProjectSelector "New project").
  // Reads the query param, sets the section, then replaces the URL to the clean hash form so
  // subsequent SettingsNavLink clicks see a plain /account#<section> URL and never stack hashes.
  useEffect(() => {
    const section = searchParams.get("section");
    if (!section || !(VALID_SECTIONS as string[]).includes(section)) return;
    setActiveSection(section as ActiveSection);
    router.replace(`/account#${section}`);
  }, [searchParams, router]);

  // GitHub state
  const [githubStatus, setGithubStatus] = useState<{ connected: boolean; username?: string }>({ connected: false });
  const [loadingGithub, setLoadingGithub] = useState(true);

  // Project state
  const [projects, setProjects] = useState<any[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [subscription, setSubscription] = useState<any>(null);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeLoading, setUpgradeLoading] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");

  // Slack state
  const [slackStatus, setSlackStatus] = useState<{ connected: boolean; channelName?: string }>({ connected: false });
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
  const [pendingRevokeId, setPendingRevokeId] = useState<string | null>(null);
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [generatedKeyProjectId, setGeneratedKeyProjectId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedGeneratedProjectId, setCopiedGeneratedProjectId] = useState(false);
  const [copiedListProjectId, setCopiedListProjectId] = useState<string | null>(null);

  // Theme & user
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

  // Error toast
  const [errorToast, setErrorToast] = useState<string | null>(null);
  function showErrorToast(msg: string) { setErrorToast(msg); setTimeout(() => setErrorToast(null), 5000); }

  // Pulse section
  const [pulseExportToast, setPulseExportToast] = useState<string | null>(null);

  // Project deletion confirmation
  const [pendingDeleteProject, setPendingDeleteProject] = useState<{ id: string; name: string } | null>(null);

  // Integration disconnect confirmations
  const [pendingDisconnectGitHub, setPendingDisconnectGitHub] = useState(false);
  const [pendingRemoveSlack, setPendingRemoveSlack] = useState(false);

  // Per-project Pulse data deletion
  const [pendingDeleteProjectPulse, setPendingDeleteProjectPulse] = useState<{ id: string; name: string } | null>(null);
  const [deleteProjectPulseLoading, setDeleteProjectPulseLoading] = useState(false);
  const [deleteProjectPulseError, setDeleteProjectPulseError] = useState<string | null>(null);
  const [deleteProjectPulseToast, setDeleteProjectPulseToast] = useState<string | null>(null);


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
        body: JSON.stringify({ webhookUrl: slackWebhookInput.trim(), channelName: slackChannelInput.trim() }),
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
        body: JSON.stringify({ name: newProjectName.trim(), description: newProjectDescription.trim() }),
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
      showErrorToast(err.message || "Failed to create project. Please try again.");
    }
  }

  async function renameProject(id: string) {
    if (!editName.trim()) { setEditingProject(null); return; }
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim() }),
      });
      if (!res.ok) throw new Error("Failed to rename");
      await fetchProjects();
      setEditingProject(null);
      setActiveMenu(null);
    } catch {
      showErrorToast("Failed to rename project. Please try again.");
    }
  }

  function deleteProject(id: string, name: string) {
    setPendingDeleteProject({ id, name });
    setActiveMenu(null);
  }

  async function executeDeleteProject() {
    if (!pendingDeleteProject) return;
    const { id } = pendingDeleteProject;
    setPendingDeleteProject(null);
    try {
      const res = await fetch(`/api/projects?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      await fetchProjects();
    } catch {
      // no-op: failure is silent to avoid blocking the UX
    }
  }

  async function setDefaultProject(id: string) {
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setAsDefault: true }),
      });
      if (!res.ok) throw new Error("Failed to set as default");
      await fetchProjects();
      setActiveMenu(null);
    } catch {
      showErrorToast("Failed to set as default. Please try again.");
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
    } catch {
      showErrorToast("Failed to generate API key. Please try again.");
    }
  }

  async function revokeApiKey(id: string) {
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
      console.log("[deleteAllData] deletion successful, signing out");
      try {
        await clerk.signOut();
      } finally {
        router.push("/onboarding");
      }
    } catch (err: any) {
      setDeleteError(err.message);
    } finally {
      setDeleteLoading(false);
    }
  }

  async function deleteProjectPulseData() {
    if (!pendingDeleteProjectPulse) return;
    const projectId = pendingDeleteProjectPulse.id;
    console.log("[deleteProjectPulseData] projectId:", projectId);
    setDeleteProjectPulseLoading(true);
    setDeleteProjectPulseError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/pulse-data`, { method: "DELETE" });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || "Failed to delete Pulse data");
      }
      console.log("[deleteProjectPulseData] deletedCount:", body.deletedCount);
      if (body.deletedCount === 0) {
        throw new Error("No data found to delete for this project.");
      }
      const name = pendingDeleteProjectPulse.name;
      setPendingDeleteProjectPulse(null);
      setDeleteProjectPulseToast(`Pulse data deleted for ${name}.`);
      setTimeout(() => setDeleteProjectPulseToast(null), 4000);
    } catch (err: any) {
      setDeleteProjectPulseError(err.message);
    } finally {
      setDeleteProjectPulseLoading(false);
    }
  }

  function showPulseExportToast(msg: string) {
    setPulseExportToast(msg);
    setTimeout(() => setPulseExportToast(null), 3000);
  }

  async function exportPulseCSV(pid: string) {
    if (!user) return;
    const history = await getDetailedAuditHistory(user.id, pid || undefined, 100);
    const headers = ["Date", "Target", "Type", "Overall Score", ...CATEGORIES, "Total Violations"];
    const rows = (history as any[]).map((audit) => {
      const cats = audit.violationsByCategory || {};
      return [
        new Date(audit.createdAt).toLocaleDateString(),
        `"${audit.targetIdentifier || ""}"`,
        audit.targetType || "",
        `${audit.complianceScore}%`,
        ...CATEGORIES.map((c) => cats[c] ?? 0),
        audit.totalViolations,
      ];
    });
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vira-pulse-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportPulsePDF() {
    window.print();
  }

  function copyPulseLink(pid: string) {
    const url = new URL(window.location.origin + "/pulse");
    url.searchParams.set("period", "30d");
    url.searchParams.set("display", "overall");
    if (pid) url.searchParams.set("project", pid);
    navigator.clipboard.writeText(url.toString()).then(() => showPulseExportToast("Link copied"));
  }

  const atProjectLimit = subscription && projects.length >= subscription.projectLimit;

  return (
    <div style={{ maxWidth: "720px", marginLeft: "auto", marginRight: "auto", padding: "var(--section-gap)" }}>

        {activeSection === "profile" && (
          <ProfileSection
            user={user}
            theme={theme}
            setTheme={setTheme}
            photoStatus={photoStatus}
            photoInputRef={photoInputRef as RefObject<HTMLInputElement>}
            handlePhotoChange={handlePhotoChange}
            clerk={clerk}
          />
        )}

        {activeSection === "billing" && (
          <BillingSection
            subscription={subscription}
            projects={projects}
            router={router}
          />
        )}

        {activeSection === "projects" && (
          <ProjectsSection
            showSuccess={showSuccess}
            projects={projects}
            loadingProjects={loadingProjects}
            subscription={subscription}
            projectId={projectId}
            atProjectLimit={atProjectLimit}
            activeMenu={activeMenu}
            setActiveMenu={setActiveMenu}
            editingProject={editingProject}
            setEditingProject={setEditingProject}
            editName={editName}
            setEditName={setEditName}
            renameProject={renameProject}
            deleteProject={deleteProject}
            setDefaultProject={setDefaultProject}
            setShowNewProjectModal={setShowNewProjectModal}
            onDeletePulseClick={(project) => { setPendingDeleteProjectPulse(project); setDeleteProjectPulseError(null); }}
            onExportPDF={(pid) => exportPulsePDF()}
            onExportCSV={(pid) => exportPulseCSV(pid)}
            onCopyLink={(pid) => copyPulseLink(pid)}
            setShowDeleteModal={setShowDeleteModal}
            setDeleteError={setDeleteError}
            setDeleteSuccess={setDeleteSuccess}
            router={router}
            upgradeLoading={upgradeLoading}
            onUpgrade={async () => {
              setUpgradeLoading(true);
              try {
                const res = await fetch("/api/stripe/checkout", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ plan: "pro" }),
                });
                const data = await res.json();
                if (data.error) {
                  setUpgradeLoading(false);
                  console.error("Stripe error:", data.error);
                  return;
                }
                if (data.url) window.location.href = data.url;
              } catch (err) {
                setUpgradeLoading(false);
                console.error("Upgrade error:", err);
                // TODO: show error toast here
              }
            }}
          />
        )}

        {activeSection === "integrations" && (
          <IntegrationsSection
            githubStatus={githubStatus}
            loadingGithub={loadingGithub}
            connectGitHub={connectGitHub}
            disconnectGitHub={() => setPendingDisconnectGitHub(true)}
            slackStatus={slackStatus}
            loadingSlack={loadingSlack}
            slackWebhookInput={slackWebhookInput}
            setSlackWebhookInput={setSlackWebhookInput}
            slackChannelInput={slackChannelInput}
            setSlackChannelInput={setSlackChannelInput}
            slackSaving={slackSaving}
            slackError={slackError}
            setSlackError={setSlackError}
            saveSlack={saveSlack}
            removeSlack={() => setPendingRemoveSlack(true)}
            apiKeys={apiKeys}
            loadingKeys={loadingKeys}
            generatedKey={generatedKey}
            generatedKeyProjectId={generatedKeyProjectId}
            copiedKey={copiedKey}
            setCopiedKey={setCopiedKey}
            copiedGeneratedProjectId={copiedGeneratedProjectId}
            setCopiedGeneratedProjectId={setCopiedGeneratedProjectId}
            copiedListProjectId={copiedListProjectId}
            setCopiedListProjectId={setCopiedListProjectId}
            revokeApiKey={setPendingRevokeId}
            setShowNewKeyModal={setShowNewKeyModal}
          />
        )}

        {activeSection === "activity" && <ActivitySection />}

      {/* ── Modals ──────────────────────────────────────────────── */}

      {showUpgradeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowUpgradeModal(false)}>
          <div className="w-full border" style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-full bg-vira-primary-100 dark:bg-vira-primary-500/10 flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6" style={{ color: "var(--primary-500)" }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--0-5)" }}>Project Limit Reached</h2>
              <p style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
                You&apos;ve reached your limit of {STRIPE_PLANS.free.projectLimit} project{STRIPE_PLANS.free.projectLimit === 1 ? "" : "s"}. Upgrade to add unlimited projects.
              </p>
            </div>
            <div className="flex gap-2">
              <div style={{ flex: 1 }}><Button variant="text" onClick={() => setShowUpgradeModal(false)}>Cancel</Button></div>
              <div style={{ flex: 1 }}><Button
                variant="primary"
                disabled={upgradeLoading}
                onClick={async () => {
                  setUpgradeLoading(true);
                  try {
                    const res = await fetch("/api/stripe/checkout", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ plan: "pro" }),
                    });
                    const data = await res.json();
                    if (data.error) {
                      setUpgradeLoading(false);
                      console.error("Stripe error:", data.error);
                      return;
                    }
                    if (data.url) window.location.href = data.url;
                  } catch (err) {
                    setUpgradeLoading(false);
                    console.error("Upgrade error:", err);
                    // TODO: show error toast here
                  }
                }}
              >
                {upgradeLoading ? "Redirecting…" : "Upgrade to Pro"}
              </Button></div>
            </div>
          </div>
        </div>
      )}

      {showNewKeyModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewKeyModal(false)}>
          <div className="w-full border" style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-lg)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--1)" }}>Generate API key</h2>
            <div className="space-y-4">
              <div>
                <label className="block mb-1" style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>Key name</label>
                <input
                  type="text" autoFocus value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && newKeyName.trim() && newKeyProjectId) generateApiKey(); }}
                  placeholder="e.g., Figma Plugin – Marketing"
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  style={{ fontSize: "var(--text-secondary)" }}
                />
              </div>
              <div>
                <label className="block mb-1" style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>Project</label>
                <select
                  value={newKeyProjectId} onChange={(e) => setNewKeyProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  style={{ fontSize: "var(--text-secondary)" }}
                >
                  <option value="">Select a project…</option>
                  {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="text" onClick={() => { setShowNewKeyModal(false); setNewKeyName(""); setNewKeyProjectId(""); }}>Cancel</Button>
                <Button variant="primary" disabled={!newKeyName.trim() || !newKeyProjectId} onClick={generateApiKey}>Generate</Button>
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
          <div className="w-full border" style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--0-75)" }}>
              Delete all your data?
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", lineHeight: "var(--line-height-prose)", marginBottom: "20px" }}>
              This will permanently delete your audit history, Memory rules, API keys, and all
              project data. Your Vira account will remain active but empty. This cannot be undone.
            </p>
            {deleteError && (
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--color-destructive)", marginBottom: "16px" }}>{deleteError}</p>
            )}
            {deleteSuccess ? (
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-1)" }}>Your data has been deleted.</p>
            ) : (
              <div className="flex justify-end gap-2">
                <Button variant="text" disabled={deleteLoading} onClick={() => setShowDeleteModal(false)}>Cancel</Button>
                <Button variant="destructive" loading={deleteLoading} disabled={deleteLoading} onClick={deleteAllData}>{deleteLoading ? "Deleting…" : "Yes, delete everything"}</Button>
              </div>
            )}
          </div>
        </div>
      )}

      {showNewProjectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewProjectModal(false)}>
          <div className="w-full border" style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-lg)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--1)" }}>Create new project</h2>
            <div className="space-y-4">
              <div>
                <label className="block mb-1" style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>Project name</label>
                <input
                  type="text" autoFocus value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  style={{ fontSize: "var(--text-secondary)" }}
                  placeholder="e.g., Marketing Website"
                />
              </div>
              <div>
                <label className="block mb-1" style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)" }}>Description (optional)</label>
                <textarea
                  value={newProjectDescription} onChange={(e) => setNewProjectDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10 bg-white dark:bg-zinc-800 text-black dark:text-white focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  style={{ fontSize: "var(--text-secondary)" }}
                  rows={3} placeholder="What is this project for?"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="text" onClick={() => setShowNewProjectModal(false)}>Cancel</Button>
                <Button variant="primary" disabled={!newProjectName.trim()} onClick={createProject}>Create project</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {pendingDeleteProjectPulse && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => !deleteProjectPulseLoading && setPendingDeleteProjectPulse(null)}
        >
          <div className="w-full border" style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--0-75)" }}>
              Delete Pulse data for {pendingDeleteProjectPulse.name}?
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", lineHeight: "var(--line-height-prose)", marginBottom: "20px" }}>
              This will permanently delete all audit history, scan records, approved and dismissed fixes, and relationship suggestions for this project. Your tokens and brand profile will not be affected.
            </p>
            {deleteProjectPulseError && (
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--color-destructive)", marginBottom: "16px" }}>{deleteProjectPulseError}</p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="text" disabled={deleteProjectPulseLoading} onClick={() => setPendingDeleteProjectPulse(null)}>Cancel</Button>
              <button
                disabled={deleteProjectPulseLoading}
                onClick={deleteProjectPulseData}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: deleteProjectPulseLoading ? "default" : "pointer",
                  opacity: deleteProjectPulseLoading ? 0.7 : 1,
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                {deleteProjectPulseLoading ? "Deleting…" : "Delete Pulse data"}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDeleteProject && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => setPendingDeleteProject(null)}
        >
          <div
            className="w-full border"
            style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--0-75)" }}>
              Delete project
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", lineHeight: "var(--line-height-prose)", marginBottom: "20px" }}>
              This will permanently delete <strong style={{ fontFamily: "var(--font-jakarta)", fontWeight: 500, color: "var(--ui-text-1)" }}>{pendingDeleteProject.name}</strong> and all associated data. This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="text" onClick={() => setPendingDeleteProject(null)}>Cancel</Button>
              <button
                onClick={executeDeleteProject}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Delete project
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDisconnectGitHub && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => setPendingDisconnectGitHub(false)}
        >
          <div
            className="w-full border"
            style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--0-75)" }}>
              Disconnect GitHub
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", lineHeight: "var(--line-height-prose)", marginBottom: "20px" }}>
              This will remove your GitHub integration and disable PR export for all projects. You can reconnect at any time.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="text" onClick={() => setPendingDisconnectGitHub(false)}>Cancel</Button>
              <button
                onClick={() => { setPendingDisconnectGitHub(false); disconnectGitHub(); }}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Disconnect
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingRemoveSlack && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => setPendingRemoveSlack(false)}
        >
          <div
            className="w-full border"
            style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--0-75)" }}>
              Remove Slack integration
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", lineHeight: "var(--line-height-prose)", marginBottom: "20px" }}>
              This will remove your Slack webhook and disable compliance notifications. You can reconnect at any time.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="text" onClick={() => setPendingRemoveSlack(false)}>Cancel</Button>
              <button
                onClick={() => { setPendingRemoveSlack(false); removeSlack(); }}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingRevokeId && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => setPendingRevokeId(null)}
        >
          <div
            className="w-full border"
            style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "var(--0-75)" }}>
              Revoke API key?
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", lineHeight: "var(--line-height-prose)", marginBottom: "20px" }}>
              This key will be permanently deleted and any integrations using it will stop working immediately. This can&apos;t be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="text" onClick={() => setPendingRevokeId(null)}>Cancel</Button>
              <button
                onClick={() => { revokeApiKey(pendingRevokeId); setPendingRevokeId(null); }}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Revoke key
              </button>
            </div>
          </div>
        </div>
      )}

      {(pulseExportToast || deleteProjectPulseToast) && (
        <div style={{
          position: "fixed",
          bottom: "24px",
          left: "50%",
          transform: "translateX(-50%)",
          background: "var(--ui-text-1)",
          color: "var(--ui-fill-1)",
          borderRadius: "40px",
          padding: "var(--0-625) var(--1-25)",
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          fontWeight: 500,
          zIndex: 100,
          pointerEvents: "none",
          whiteSpace: "nowrap",
        }}>
          {deleteProjectPulseToast ?? pulseExportToast}
        </div>
      )}

      {errorToast && (
        <div style={{
          position: "fixed",
          bottom: "24px",
          left: "50%",
          transform: "translateX(-50%)",
          background: "var(--relationship-negative)",
          color: "var(--ui-fill-1)",
          borderRadius: "40px",
          padding: "var(--0-625) var(--1-25)",
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          fontWeight: 500,
          zIndex: 101,
          pointerEvents: "none",
          whiteSpace: "nowrap",
        }}>
          {errorToast}
        </div>
      )}

    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={null}>
      <AccountPageInner />
    </Suspense>
  );
}
