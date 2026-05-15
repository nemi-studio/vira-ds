"use client";

import { useState, useEffect } from "react";
import { Icon } from "@/components/Icon";

interface ParsedToken {
  name: string;
  value: string;
  category: string;
  properties: Array<{ key: string; value: string }>;
}

interface OrgItem { login: string; avatarUrl: string; }
interface RepoItem { name: string; defaultBranch: string; }

const CATEGORY_ICONS: Record<string, string> = {
  Colors: "colors",
  Typography: "title",
  Size: "height",
  Spacing: "align_justify_space_between",
  Radius: "line_curve",
  Motion: "animation",
  Other: "adjust",
};

const inputBase: React.CSSProperties = {
  width: "100%",
  border: "0.8px solid var(--ui-border)",
  borderRadius: "8px",
  padding: "10px 14px",
  fontFamily: "var(--font-sans)",
  fontSize: "14px",
  background: "var(--ui-fill-2)",
  color: "var(--ui-text-1)",
  outline: "none",
  boxSizing: "border-box",
};

function Spinner() {
  return (
    <div style={{
      width: "20px", height: "20px", borderRadius: "50%",
      border: "2px solid var(--ui-border)",
      borderTopColor: "var(--color-vira-primary-500)",
      animation: "spin 0.6s linear infinite",
    }} />
  );
}

function OwnerAvatar({ avatarUrl, login }: { avatarUrl: string; login: string }) {
  return (
    <div style={{
      width: "32px", height: "32px", borderRadius: "50%",
      overflow: "hidden", flexShrink: 0,
      background: "var(--ui-fill-3)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={avatarUrl} alt={login} width={32} height={32} style={{ display: "block" }} />
    </div>
  );
}

export default function GitHubImportModal({
  projectId,
  onClose,
  onImported,
}: {
  projectId: string;
  onClose: () => void;
  onImported: () => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [error, setError] = useState("");
  const [notConnected, setNotConnected] = useState(false);

  // Step 1
  const [loadingOwners, setLoadingOwners] = useState(true);
  const [userLogin, setUserLogin] = useState("");
  const [userAvatar, setUserAvatar] = useState("");
  const [orgs, setOrgs] = useState<OrgItem[]>([]);

  // Step 2
  const [selectedOwner, setSelectedOwner] = useState("");
  const [ownerType, setOwnerType] = useState<"user" | "org">("user");
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [repos, setRepos] = useState<RepoItem[]>([]);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [branches, setBranches] = useState<string[]>([]);
  const [selectedBranch, setSelectedBranch] = useState("");

  // Step 3
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [selectedFile, setSelectedFile] = useState("");
  const [loadingTokens, setLoadingTokens] = useState(false);

  // Step 4
  const [tokens, setTokens] = useState<ParsedToken[]>([]);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    async function fetchOwners() {
      setLoadingOwners(true);
      setError("");
      try {
        const res = await fetch("/api/github/import-tokens?action=orgs", { credentials: "include" });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 403 || data.error === "GitHub not connected") {
            setNotConnected(true);
          } else {
            setError(data.error ?? "Failed to load GitHub account");
          }
          return;
        }
        setUserLogin(data.user.login);
        setUserAvatar(data.user.avatarUrl);
        setOrgs(data.orgs);
      } catch {
        setError("Could not reach GitHub. Check your connection.");
      } finally {
        setLoadingOwners(false);
      }
    }
    fetchOwners();
  }, []);

  async function selectOwner(login: string, type: "user" | "org") {
    setSelectedOwner(login);
    setOwnerType(type);
    setError("");
    setRepos([]);
    setSelectedRepo("");
    setBranches([]);
    setSelectedBranch("");
    setStep(2);
    setLoadingRepos(true);
    try {
      const res = await fetch(
        `/api/github/import-tokens?action=repos&owner=${login}&type=${type}`,
        { credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to fetch repositories"); return; }
      setRepos(data);
    } catch {
      setError("Failed to fetch repositories");
    } finally {
      setLoadingRepos(false);
    }
  }

  async function selectRepo(repoName: string, defaultBranch: string) {
    setSelectedRepo(repoName);
    setSelectedBranch(defaultBranch);
    setError("");
    setLoadingBranches(true);
    setBranches([]);
    try {
      const res = await fetch(
        `/api/github/import-tokens?action=branches&owner=${selectedOwner}&repo=${repoName}`,
        { credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to fetch branches"); return; }
      setBranches(data);
    } catch {
      setError("Failed to fetch branches");
    } finally {
      setLoadingBranches(false);
    }
  }

  async function goToFileStep() {
    if (!selectedRepo || !selectedBranch) return;
    setError("");
    setFiles([]);
    setSelectedFile("");
    setTruncated(false);
    setStep(3);
    setLoadingFiles(true);
    try {
      const res = await fetch(
        `/api/github/import-tokens?action=tree&owner=${selectedOwner}&repo=${selectedRepo}&branch=${encodeURIComponent(selectedBranch)}`,
        { credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to fetch file tree"); return; }
      setTruncated(data.truncated);
      setFiles(data.files);
    } catch {
      setError("Failed to fetch file tree");
    } finally {
      setLoadingFiles(false);
    }
  }

  async function goToPreviewStep() {
    if (!selectedFile) return;
    setError("");
    setLoadingTokens(true);
    try {
      const res = await fetch("/api/github/import-tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          repoOwner: selectedOwner,
          repoName: selectedRepo,
          branch: selectedBranch,
          filePath: selectedFile,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to parse token file"); return; }
      if (!data.tokens || data.tokens.length === 0) {
        setError("No tokens found in this file. Make sure it's a Style Dictionary, DTCG, or flat CSS variable JSON file.");
        return;
      }
      setTokens(data.tokens);
      setStep(4);
    } catch {
      setError("Failed to fetch token file");
    } finally {
      setLoadingTokens(false);
    }
  }

  async function doImport() {
    if (!projectId || tokens.length === 0) return;
    setError("");
    setImporting(true);
    try {
      const res = await fetch("/api/github/import-tokens/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ projectId, tokens }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to save tokens"); return; }
      onImported();
      onClose();
    } catch {
      setError("Failed to save tokens");
    } finally {
      setImporting(false);
    }
  }

  const categoryCounts = tokens.reduce<Record<string, number>>((acc, t) => {
    acc[t.category] = (acc[t.category] ?? 0) + 1;
    return acc;
  }, {});

  const STEPS = ["Account", "Repository", "File", "Preview"];

  return (
    <>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", zIndex: 50 }}
        onClick={onClose}
      >
        <div
          style={{
            background: "var(--ui-fill-1)",
            borderRadius: "20px",
            border: "1px solid var(--ui-border)",
            width: "480px",
            maxWidth: "100%",
            maxHeight: "min(600px, 85vh)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* ── Not connected empty state ────────────────────────────────── */}
          {notConnected ? (
            <>
              <div style={{ padding: "20px 24px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "0.8px solid var(--ui-border)", flexShrink: 0 }}>
                <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
                  Import from GitHub
                </h2>
                <button
                  onClick={onClose}
                  style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--ui-text-2)", lineHeight: 1, padding: "2px" }}
                  aria-label="Close"
                >
                  ×
                </button>
              </div>

              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 24px", gap: "16px", textAlign: "center" }}>
                <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                  <circle cx="20" cy="20" r="18" stroke="var(--ui-border)" strokeWidth="1.5" />
                  <path d="M20 10C14.477 10 10 14.477 10 20c0 4.418 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.342-3.369-1.342-.454-1.155-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0120 13.836a9.578 9.578 0 012.504.337c1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.338-.012 2.419-.012 2.747 0 .268.18.579.688.481C27.138 28.163 30 24.418 30 20c0-5.523-4.477-10-10-10z" fill="var(--ui-border)" />
                </svg>
                <div>
                  <p style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 6px 0" }}>
                    GitHub isn&apos;t connected yet
                  </p>
                  <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)", margin: 0, lineHeight: 1.6, maxWidth: "280px" }}>
                    Connect your GitHub account in Settings to import token files directly from a repository.
                  </p>
                </div>
                <a
                  href="/account#github"
                  style={{
                    background: "#29292E", color: "white",
                    borderRadius: "40px", padding: "10px 24px",
                    fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500,
                    textDecoration: "none", display: "inline-block",
                  }}
                >
                  Go to Settings →
                </a>
              </div>
            </>
          ) : (
          <>
          {/* Header */}
          <div style={{ padding: "20px 24px 16px", display: "flex", alignItems: "center", gap: "12px", borderBottom: "0.8px solid var(--ui-border)", flexShrink: 0 }}>
            {step > 1 && (
              <button
                onClick={() => { setError(""); setStep((s) => (s - 1) as 1 | 2 | 3 | 4); }}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ui-text-2)", display: "flex", alignItems: "center", padding: 0 }}
                aria-label="Back"
              >
                <Icon name="arrow_back" size={20} />
              </button>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
                Import from GitHub
              </h2>
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-2)", margin: "2px 0 0 0" }}>
                {STEPS[step - 1]}
              </p>
            </div>
            <button
              onClick={onClose}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--ui-text-2)", lineHeight: 1, padding: "2px", flexShrink: 0 }}
              aria-label="Close"
            >
              ×
            </button>
          </div>

          {/* Body */}
          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "20px 24px" }}>

            {/* Error banner */}
            {error && (
              <div style={{
                marginBottom: "16px",
                padding: "10px 14px",
                borderRadius: "8px",
                background: "color-mix(in srgb, #dc2626 10%, transparent)",
                border: "0.8px solid color-mix(in srgb, #dc2626 30%, transparent)",
                fontFamily: "var(--font-sans)",
                fontSize: "13px",
                color: "#dc2626",
              }}>
                {error}
              </div>
            )}

            {/* ── Step 1: Owner ─────────────────────────────────────────── */}
            {step === 1 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {loadingOwners ? (
                  <div style={{ display: "flex", justifyContent: "center", padding: "32px" }}>
                    <Spinner />
                  </div>
                ) : !error ? (
                  <>
                    <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-2)", margin: "0 0 8px 0" }}>
                      Which account should we import from?
                    </p>
                    {/* User */}
                    <button
                      onClick={() => selectOwner(userLogin, "user")}
                      style={{
                        display: "flex", alignItems: "center", gap: "12px",
                        padding: "12px 14px", borderRadius: "10px",
                        border: "0.8px solid var(--ui-border)",
                        background: "var(--ui-fill-2)",
                        cursor: "pointer", textAlign: "left",
                      }}
                    >
                      <OwnerAvatar avatarUrl={userAvatar} login={userLogin} />
                      <div>
                        <p style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>{userLogin}</p>
                        <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-2)", margin: 0 }}>Personal account</p>
                      </div>
                    </button>

                    {orgs.length > 0 && (
                      <>
                        <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", fontWeight: 500, color: "var(--ui-text-2)", margin: "8px 0 0 0", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                          Organisations
                        </p>
                        {orgs.map((org) => (
                          <button
                            key={org.login}
                            onClick={() => selectOwner(org.login, "org")}
                            style={{
                              display: "flex", alignItems: "center", gap: "12px",
                              padding: "12px 14px", borderRadius: "10px",
                              border: "0.8px solid var(--ui-border)",
                              background: "var(--ui-fill-2)",
                              cursor: "pointer", textAlign: "left",
                            }}
                          >
                            <OwnerAvatar avatarUrl={org.avatarUrl} login={org.login} />
                            <p style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>{org.login}</p>
                          </button>
                        ))}
                      </>
                    )}
                  </>
                ) : null}
              </div>
            )}

            {/* ── Step 2: Repo + Branch ──────────────────────────────────── */}
            {step === 2 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <label style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", display: "block", marginBottom: "6px" }}>
                    Repository
                  </label>
                  {loadingRepos ? (
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 14px", borderRadius: "8px", border: "0.8px solid var(--ui-border)", background: "var(--ui-fill-2)" }}>
                      <Spinner />
                      <span style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-2)" }}>Loading repositories…</span>
                    </div>
                  ) : (
                    <select
                      value={selectedRepo}
                      onChange={(e) => {
                        const repo = repos.find((r) => r.name === e.target.value);
                        if (repo) selectRepo(repo.name, repo.defaultBranch);
                      }}
                      style={{ ...inputBase, cursor: "pointer" }}
                    >
                      <option value="">Select a repository</option>
                      {repos.map((r) => (
                        <option key={r.name} value={r.name}>{r.name}</option>
                      ))}
                    </select>
                  )}
                </div>

                {selectedRepo && (
                  <div>
                    <label style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", display: "block", marginBottom: "6px" }}>
                      Branch
                    </label>
                    {loadingBranches ? (
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 14px", borderRadius: "8px", border: "0.8px solid var(--ui-border)", background: "var(--ui-fill-2)" }}>
                        <Spinner />
                        <span style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-2)" }}>Loading branches…</span>
                      </div>
                    ) : (
                      <select
                        value={selectedBranch}
                        onChange={(e) => setSelectedBranch(e.target.value)}
                        style={{ ...inputBase, cursor: "pointer" }}
                      >
                        {branches.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Step 3: File ───────────────────────────────────────────── */}
            {step === 3 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-2)", margin: 0 }}>
                  Select a JSON token file from <strong style={{ color: "var(--ui-text-1)" }}>{selectedOwner}/{selectedRepo}</strong> ({selectedBranch})
                </p>

                {loadingFiles ? (
                  <div style={{ display: "flex", justifyContent: "center", padding: "32px" }}>
                    <Spinner />
                  </div>
                ) : truncated ? (
                  <div style={{ padding: "16px", borderRadius: "10px", background: "var(--ui-fill-2)", border: "0.8px solid var(--ui-border)", fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-2)" }}>
                    This repository is too large to traverse automatically. Try a smaller repo or a branch with fewer files.
                  </div>
                ) : files.length === 0 ? (
                  <div style={{ padding: "16px", borderRadius: "10px", background: "var(--ui-fill-2)", border: "0.8px solid var(--ui-border)", fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-2)" }}>
                    No JSON files found in this repository.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px", maxHeight: "280px", overflowY: "auto" }}>
                    {files.map((f) => (
                      <button
                        key={f}
                        onClick={() => setSelectedFile(f)}
                        style={{
                          display: "flex", alignItems: "center", gap: "10px",
                          padding: "10px 12px", borderRadius: "8px",
                          border: `0.8px solid ${selectedFile === f ? "var(--color-vira-primary-500)" : "var(--ui-border)"}`,
                          background: selectedFile === f ? "color-mix(in srgb, var(--color-vira-primary-500) 8%, var(--ui-fill-2))" : "var(--ui-fill-2)",
                          cursor: "pointer", textAlign: "left",
                          transition: "border-color 100ms ease, background 100ms ease",
                        }}
                      >
                        <Icon name="description" size={16} />
                        <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--ui-text-1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {f}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── Step 4: Preview ────────────────────────────────────────── */}
            {step === 4 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{ padding: "14px 16px", borderRadius: "10px", background: "var(--ui-fill-2)", border: "0.8px solid var(--ui-border)" }}>
                  <p style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--ui-text-2)", margin: "0 0 4px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {selectedOwner}/{selectedRepo}/{selectedFile}
                  </p>
                  <p style={{ fontFamily: "var(--font-sans)", fontSize: "22px", fontWeight: 600, color: "var(--ui-text-1)", margin: 0 }}>
                    {tokens.length} <span style={{ fontWeight: 400, fontSize: "16px" }}>tokens found</span>
                  </p>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", fontWeight: 500, color: "var(--ui-text-2)", margin: 0, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    By category
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]).map(([cat, count]) => (
                      <div
                        key={cat}
                        style={{
                          display: "flex", alignItems: "center", gap: "6px",
                          padding: "6px 10px", borderRadius: "40px",
                          border: "0.8px solid var(--ui-border)",
                          background: "var(--ui-fill-2)",
                          fontFamily: "var(--font-sans)", fontSize: "13px",
                        }}
                      >
                        <Icon name={CATEGORY_ICONS[cat] ?? "adjust"} size={14} />
                        <span style={{ color: "var(--ui-text-1)" }}>{cat}</span>
                        <span style={{
                          padding: "1px 6px", borderRadius: "10px",
                          background: "var(--ui-fill-3)",
                          fontSize: "11px", color: "var(--ui-text-2)",
                        }}>
                          {count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <p style={{ fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--ui-text-2)", margin: 0, lineHeight: 1.6 }}>
                  Existing tokens with the same name will be updated. New tokens will be added.
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          {step >= 2 && (
            <div style={{ padding: "16px 24px", borderTop: "0.8px solid var(--ui-border)", display: "flex", justifyContent: "flex-end", gap: "8px", flexShrink: 0 }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  fontFamily: "var(--font-sans)", fontSize: "14px",
                  color: "var(--ui-text-2)", background: "none", border: "none",
                  cursor: "pointer", padding: "10px 16px",
                }}
              >
                Cancel
              </button>

              {step === 2 && (
                <button
                  type="button"
                  onClick={goToFileStep}
                  disabled={!selectedRepo || !selectedBranch || loadingBranches}
                  style={{
                    background: "#29292E", color: "white", borderRadius: "40px",
                    padding: "10px 24px", fontFamily: "var(--font-sans)",
                    fontSize: "14px", fontWeight: 500, border: "none",
                    cursor: !selectedRepo || !selectedBranch || loadingBranches ? "not-allowed" : "pointer",
                    opacity: !selectedRepo || !selectedBranch || loadingBranches ? 0.4 : 1,
                  }}
                >
                  Next
                </button>
              )}

              {step === 3 && (
                <button
                  type="button"
                  onClick={goToPreviewStep}
                  disabled={!selectedFile || loadingTokens}
                  style={{
                    background: "#29292E", color: "white", borderRadius: "40px",
                    padding: "10px 24px", fontFamily: "var(--font-sans)",
                    fontSize: "14px", fontWeight: 500, border: "none",
                    cursor: !selectedFile || loadingTokens ? "not-allowed" : "pointer",
                    opacity: !selectedFile || loadingTokens ? 0.4 : 1,
                    display: "flex", alignItems: "center", gap: "8px",
                  }}
                >
                  {loadingTokens && <Spinner />}
                  Preview tokens
                </button>
              )}

              {step === 4 && (
                <button
                  type="button"
                  onClick={doImport}
                  disabled={importing}
                  style={{
                    background: "var(--color-vira-primary-500)", color: "white", borderRadius: "40px",
                    padding: "10px 24px", fontFamily: "var(--font-sans)",
                    fontSize: "14px", fontWeight: 500, border: "none",
                    cursor: importing ? "not-allowed" : "pointer",
                    opacity: importing ? 0.6 : 1,
                    display: "flex", alignItems: "center", gap: "8px",
                  }}
                >
                  {importing && <Spinner />}
                  Import {tokens.length} tokens
                </button>
              )}
            </div>
          )}
          </> /* end notConnected else */
          )}
        </div>
      </div>
    </>
  );
}
