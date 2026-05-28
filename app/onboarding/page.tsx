"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";

// ─── Types ────────────────────────────────────────────────────────────────────

type Step = 1 | 2 | 3 | 4 | 5;

interface AuditViolation {
  rule: string;
  status: "pass" | "fail";
  detail: string;
  suggestion?: string;
  category?: string;
}

interface AuditSummary {
  score: number;
  passed: number;
  failed: number;
  total: number;
  results: AuditViolation[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

import { BRAND } from "@/constants/brand";

const FIGMA_PLUGIN_URL = BRAND.figmaPluginUrl;

const AUDIT_MESSAGES = [
  "Fetching your site...",
  "Scanning against Memory tokens...",
  "Running classifier...",
  "Almost there...",
];

// ─── Small reusable pieces ────────────────────────────────────────────────────

function ProgressDots({ current }: { current: Step }) {
  return (
    <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 36 }}>
      {([1, 2, 3, 4, 5] as Step[]).map((n) => (
        <div
          key={n}
          style={{
            width: n === current ? 10 : 8,
            height: n === current ? 10 : 8,
            borderRadius: "50%",
            backgroundColor: n <= current ? "var(--color-vira-primary-500)" : "transparent",
            border: n > current ? "2px solid var(--ui-text-muted)" : "none",
            transition: "all 200ms ease",
            flexShrink: 0,
          }}
        />
      ))}
    </div>
  );
}

function WaveLoader({ message }: { message: string }) {
  return (
    <div style={{ textAlign: "center", padding: "36px 0" }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap: 5,
          justifyContent: "center",
          height: 32,
          marginBottom: 20,
        }}
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              width: 4,
              borderRadius: 2,
              backgroundColor: "var(--color-vira-primary-500)",
              animation: `auditWave 1.2s ease-in-out ${i * 0.15}s infinite`,
            }}
          />
        ))}
      </div>
      <p style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-muted)", fontFamily: "var(--font-lora), Georgia, serif" }}>
        {message}
      </p>
    </div>
  );
}

function PrimaryBtn({
  children,
  onClick,
  disabled,
  loading,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      style={{
        width: "100%",
        padding: "12px 20px",
        borderRadius: "var(--radius-sm)",
        background:
          disabled || loading
            ? "var(--color-vira-neutral-200)"
            : "var(--color-vira-primary-500)",
        color: disabled || loading ? "var(--ui-text-muted)" : "#ffffff",
        fontSize: "0.9375rem",
        fontWeight: 600,
        fontFamily: "var(--font-jakarta), system-ui, sans-serif",
        border: "none",
        cursor: disabled || loading ? "not-allowed" : "pointer",
        transition: "background 150ms ease",
        letterSpacing: "-0.01em",
      }}
    >
      {loading ? "Loading..." : children}
    </button>
  );
}

function FieldInput({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  hint,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  hint?: string;
  error?: string | null;
}) {
  return (
    <div style={{ marginBottom: 20 }}>
      <label
        style={{
          display: "block",
          marginBottom: 6,
          fontSize: "0.8125rem",
          fontWeight: 600,
          color: "var(--ui-text-1)",
          fontFamily: "var(--font-jakarta), system-ui, sans-serif",
        }}
      >
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          width: "100%",
          padding: "var(--0-625) var(--0-875)",
          borderRadius: "var(--radius-sm)",
          border: `1px solid ${error ? "var(--color-destructive)" : "var(--color-border)"}`,
          background: "var(--ui-bg-1)",
          color: "var(--ui-text-1)",
          fontSize: "0.9375rem",
          fontFamily: "var(--font-jakarta), system-ui, sans-serif",
          outline: "none",
          boxSizing: "border-box",
        }}
      />
      {error && (
        <p style={{ marginTop: 4, fontSize: "var(--text-small)", color: "var(--color-destructive)", fontFamily: "var(--font-jakarta), system-ui, sans-serif" }}>
          {error}
        </p>
      )}
      {hint && !error && (
        <p style={{ marginTop: 4, fontSize: "var(--text-small)", color: "var(--ui-text-muted)", fontFamily: "var(--font-jakarta), system-ui, sans-serif" }}>
          {hint}
        </p>
      )}
    </div>
  );
}

function BackBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: "none",
        border: "none",
        cursor: "pointer",
        color: "var(--ui-text-muted)",
        fontSize: "0.8125rem",
        fontFamily: "var(--font-jakarta), system-ui, sans-serif",
        padding: "0 0 var(--section-gap) 0",
        display: "block",
      }}
    >
      ← Back
    </button>
  );
}

function SkipLink({ onClick, label = "I’ll do this later →" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: "none",
        border: "none",
        cursor: "pointer",
        color: "var(--ui-text-muted)",
        fontSize: "0.9375rem",
        fontFamily: "var(--font-jakarta), system-ui, sans-serif",
        padding: "10px 0",
        width: "100%",
        textAlign: "center",
        display: "block",
      }}
    >
      {label}
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const router = useRouter();
  const { getToken } = useAuth();
  const { user } = useUser();

  // Wizard state
  const [step, setStep] = useState<Step>(1);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectUrl, setProjectUrl] = useState("");
  const [tokensSynced, setTokensSynced] = useState(false);
  const [auditResults, setAuditResults] = useState<AuditSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Form field state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [firstNameError, setFirstNameError] = useState<string | null>(null);
  const [orgName, setOrgName] = useState("");
  const [orgError, setOrgError] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [siteUrl, setSiteUrl] = useState("https://");
  const [projectError, setProjectError] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  // Step 1 terms acceptance
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState(false);

  // Step 3 plugin state
  const [pluginClicked, setPluginClicked] = useState(false);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Step 4 audit state
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditMsgIdx, setAuditMsgIdx] = useState(0);
  const auditStartedRef = useRef(false);
  const [scanStarted, setScanStarted] = useState(false);
  const [tokenCheckError, setTokenCheckError] = useState<string | null>(null);

  // Authenticated fetch helper
  const apiFetch = useCallback(
    async (path: string, opts: RequestInit = {}) => {
      const token = await getToken();
      return fetch(path, {
        ...opts,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...((opts.headers as Record<string, string>) ?? {}),
        },
      });
    },
    [getToken]
  );

  function isValidUrl(url: string) {
    try {
      const u = new URL(url);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  }

  // ── Step 4: trigger audit only after user explicitly clicks "Run first scan" ─
  useEffect(() => {
    if (step !== 4 || !tokensSynced || !scanStarted || auditStartedRef.current) return;
    auditStartedRef.current = true;

    let idx = 0;
    const msgInterval = setInterval(() => {
      idx = (idx + 1) % AUDIT_MESSAGES.length;
      setAuditMsgIdx(idx);
    }, 2200);

    apiFetch("/api/audit", {
      method: "POST",
      body: JSON.stringify({ projectId, url: projectUrl }),
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        clearInterval(msgInterval);
        if (!ok) throw new Error(data.error ?? "Audit failed");
        setAuditResults(data);
      })
      .catch((err: Error) => {
        clearInterval(msgInterval);
        setAuditError(err.message);
      });

    return () => clearInterval(msgInterval);
  }, [step, tokensSynced, scanStarted, apiFetch, projectId, projectUrl]);

  // Cleanup advance timer on unmount
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);

  // ── Handlers ─────────────────────────────────────────────────────────────────

  async function handleCreateOrg() {
    if (!firstName.trim()) { setFirstNameError("Please enter your first name"); return; }
    if (!orgName.trim()) return;
    setIsLoading(true);
    setOrgError(null);
    setFirstNameError(null);
    try {
      await user?.update({
        firstName: firstName.trim(),
        lastName: lastName.trim() || undefined,
      });
      const res = await apiFetch("/api/orgs", {
        method: "POST",
        body: JSON.stringify({ name: orgName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create workspace");
      setOrgId(data.org._id);
      setStep(2);
    } catch (err: any) {
      setOrgError(err.message);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCreateProject() {
    if (!projectName.trim()) return;
    if (!isValidUrl(siteUrl)) {
      setUrlError("Please enter a valid URL starting with https://");
      return;
    }
    setUrlError(null);
    setProjectError(null);
    setIsLoading(true);
    try {
      const res = await apiFetch("/api/projects", {
        method: "POST",
        body: JSON.stringify({ name: projectName.trim(), url: siteUrl.trim(), orgId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create project");
      setProjectId(data._id);
      setProjectUrl(siteUrl.trim());
      setStep(3);
    } catch (err: any) {
      setProjectError(err.message);
    } finally {
      setIsLoading(false);
    }
  }

  function handleInstallPlugin() {
    window.open(FIGMA_PLUGIN_URL, "_blank", "noopener,noreferrer");
    setPluginClicked(true);
    advanceTimerRef.current = setTimeout(() => {
      setTokensSynced(true);
      setStep(4);
    }, 2000);
  }

  function handlePluginDone() {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    setTokensSynced(true);
    setStep(4);
  }

  function handleSkipTokens() {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    setTokensSynced(false);
    setStep(4);
  }

  async function handleRunScan() {
    if (!projectId) return;
    setIsLoading(true);
    setTokenCheckError(null);
    try {
      const res = await apiFetch(`/api/rules?projectId=${projectId}`);
      const rules = await res.json();
      if (!Array.isArray(rules) || rules.length === 0) {
        setTokenCheckError("No tokens found in Memory — go back and sync your design tokens first.");
        return;
      }
      setScanStarted(true);
    } catch {
      setTokenCheckError("Could not verify tokens — please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleInvite() {
    if (!inviteEmail.trim() || !orgId) return;
    setIsLoading(true);
    setInviteError(null);
    try {
      const res = await apiFetch(`/api/orgs/${orgId}/invite`, {
        method: "POST",
        body: JSON.stringify({ email: inviteEmail.trim(), role: "member" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to send invite");
      setInviteSuccess(inviteEmail.trim());
      setInviteEmail("");
    } catch (err: any) {
      setInviteError(err.message);
    } finally {
      setIsLoading(false);
    }
  }

  async function completeOnboarding() {
    try {
      await apiFetch("/api/me", {
        method: "PATCH",
        body: JSON.stringify({ onboardingComplete: true }),
      });
    } catch {
      // Don't block redirect on error
    }
    router.push("/pulse");
  }

  // ── Step renderer ─────────────────────────────────────────────────────────────

  function renderStep() {
    switch (step) {
      // ── Step 1: Welcome ──────────────────────────────────────────────────────
      case 1:
        return (
          <>
            <h1 style={styles.heading}>Welcome to Vira</h1>
            <p style={styles.body}>Let&rsquo;s set up your workspace.</p>
            <div style={{ marginTop: 32 }}>
              <div style={{ marginBottom: 20 }}>
                <label style={{
                  display: "block",
                  fontFamily: "var(--font-sans)",
                  fontSize: 13,
                  fontWeight: 500,
                  color: "var(--ui-text-2)",
                  marginBottom: 8,
                }}>
                  Your name
                </label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => { setFirstName(e.target.value); setFirstNameError(null); }}
                    placeholder="First name"
                    style={{
                      flex: 1,
                      minWidth: 140,
                      padding: "var(--0-625) var(--0-875)",
                      borderRadius: 8,
                      border: `1px solid ${firstNameError ? "var(--color-vira-primary-500)" : "var(--ui-border)"}`,
                      background: "var(--ui-fill-1)",
                      fontFamily: "var(--font-sans)",
                      fontSize: 14,
                      color: "var(--ui-text-1)",
                      outline: "none",
                    }}
                  />
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    style={{
                      flex: 1,
                      minWidth: 140,
                      padding: "var(--0-625) var(--0-875)",
                      borderRadius: 8,
                      border: "1px solid var(--ui-border)",
                      background: "var(--ui-fill-1)",
                      fontFamily: "var(--font-sans)",
                      fontSize: 14,
                      color: "var(--ui-text-1)",
                      outline: "none",
                    }}
                  />
                </div>
                {firstNameError && (
                  <p style={{
                    marginTop: 6,
                    fontSize: 12,
                    fontFamily: "var(--font-sans)",
                    color: "var(--color-vira-primary-500)",
                  }}>
                    {firstNameError}
                  </p>
                )}
              </div>

              <FieldInput
                label="Organisation or team name"
                value={orgName}
                onChange={setOrgName}
                placeholder="Acme Design System"
                error={orgError}
              />

              {/* Terms acceptance */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginTop: 16 }}>
                <input
                  id="terms-checkbox"
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => { setTermsAccepted(e.target.checked); setTermsError(false); }}
                  style={{
                    width: 16,
                    height: 16,
                    minWidth: 16,
                    marginTop: 2,
                    accentColor: "var(--color-vira-primary-500)",
                    cursor: "pointer",
                  }}
                />
                <label
                  htmlFor="terms-checkbox"
                  style={{
                    fontFamily: "var(--font-lora), Georgia, serif",
                    fontSize: 13,
                    color: "var(--ui-text-2)",
                    lineHeight: 1.5,
                    cursor: "pointer",
                  }}
                >
                  By continuing you agree to Vira&rsquo;s{" "}
                  <a
                    href="https://vira.tools/terms"
                    data-link="terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "var(--color-vira-primary-500)", textDecoration: "underline" }}
                  >
                    Terms of Service
                  </a>
                  {" "}and{" "}
                  <a
                    href="https://vira.tools/privacy"
                    data-link="privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "var(--color-vira-primary-500)", textDecoration: "underline" }}
                  >
                    Privacy Policy
                  </a>
                </label>
              </div>

              {termsError && (
                <p style={{
                  marginTop: 8,
                  fontSize: 12,
                  fontFamily: "var(--font-lora), Georgia, serif",
                  color: "var(--color-vira-primary-500)",
                }}>
                  Please accept the terms to continue.
                </p>
              )}

              <div style={{ marginTop: 20 }}>
                <PrimaryBtn
                  onClick={() => {
                    if (!termsAccepted) { setTermsError(true); return; }
                    handleCreateOrg();
                  }}
                  disabled={!firstName.trim() || !orgName.trim()}
                  loading={isLoading}
                >
                  Continue &rarr;
                </PrimaryBtn>
              </div>
            </div>
          </>
        );

      // ── Step 2: Project ──────────────────────────────────────────────────────
      case 2:
        return (
          <>
            <BackBtn onClick={() => setStep(1)} />
            <h1 style={styles.heading}>What are you auditing?</h1>
            <p style={styles.body}>Create your first project and tell Vira where to watch.</p>
            <div style={{ marginTop: 32 }}>
              <FieldInput
                label="Project name"
                value={projectName}
                onChange={setProjectName}
                placeholder="Marketing Website"
                error={projectError}
              />
              <FieldInput
                label="The site Vira will monitor"
                value={siteUrl}
                onChange={(v) => { setSiteUrl(v); setUrlError(null); }}
                placeholder="https://"
                type="url"
                error={urlError}
              />
              <PrimaryBtn
                onClick={handleCreateProject}
                disabled={!projectName.trim() || !siteUrl.trim()}
                loading={isLoading}
              >
                Continue &rarr;
              </PrimaryBtn>
            </div>
          </>
        );

      // ── Step 3: Tokens ───────────────────────────────────────────────────────
      case 3:
        return (
          <>
            <BackBtn onClick={() => setStep(2)} />
            <h1 style={styles.heading}>Connect your brand</h1>
            <p style={styles.body}>
              Vira uses your Figma design tokens to detect drift. Install the plugin and sync your
              variables to Memory &mdash; it takes about 30 seconds.
            </p>
            <div style={{ marginTop: 32, display: "flex", flexDirection: "column", gap: 12 }}>
              {!pluginClicked ? (
                <PrimaryBtn onClick={handleInstallPlugin}>
                  Install Figma plugin &rarr;
                </PrimaryBtn>
              ) : (
                <PrimaryBtn onClick={handlePluginDone}>
                  Done, continue &rarr;
                </PrimaryBtn>
              )}
              <SkipLink onClick={handleSkipTokens} />
            </div>
          </>
        );

      // ── Step 4: Audit ────────────────────────────────────────────────────────
      case 4: {
        // Tokens were skipped — show empty memory warning
        if (!tokensSynced) {
          return (
            <>
              <h1 style={styles.heading}>Let&rsquo;s find the drift</h1>
              <div
                style={{
                  marginTop: 32,
                  padding: "var(--section-gap)",
                  borderRadius: "var(--radius-md)",
                  background: "var(--color-vira-accent-50)",
                  border: "1px solid var(--color-vira-accent-200)",
                }}
              >
                <p
                  style={{
                    fontSize: "0.9375rem",
                    lineHeight: 1.6,
                    color: "var(--color-vira-accent-800)",
                    fontFamily: "var(--font-lora), Georgia, serif",
                    marginBottom: 20,
                  }}
                >
                  Your Memory is empty &mdash; Vira needs your design tokens to detect drift.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => { auditStartedRef.current = false; setScanStarted(false); setTokenCheckError(null); setStep(3); }}
                    style={{
                      padding: "var(--0-625) var(--1-25)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--color-vira-accent-500)",
                      color: "#fff",
                      border: "none",
                      cursor: "pointer",
                      fontWeight: 600,
                      fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                      fontSize: "0.9375rem",
                    }}
                  >
                    Go back and connect tokens
                  </button>
                  <SkipLink onClick={() => setStep(5)} label="Continue anyway →" />
                </div>
              </div>
            </>
          );
        }

        // Pre-scan CTA — scan has not been explicitly triggered yet
        if (!scanStarted) {
          return (
            <>
              <h1 style={styles.heading}>Let&rsquo;s find the drift</h1>
              <p style={{ ...styles.body, marginTop: 8 }}>
                Run your first scan to see how your live product measures up against your tokens.
              </p>
              {tokenCheckError && (
                <p
                  style={{
                    marginTop: 16,
                    fontSize: "0.875rem",
                    color: "#ef4444",
                    fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                    lineHeight: 1.5,
                  }}
                >
                  {tokenCheckError}
                </p>
              )}
              <div style={{ marginTop: 32, display: "flex", flexDirection: "column", gap: 12 }}>
                <PrimaryBtn loading={isLoading} onClick={handleRunScan}>
                  Run first scan &rarr;
                </PrimaryBtn>
                <SkipLink onClick={() => setStep(5)} label="Skip for now →" />
              </div>
            </>
          );
        }

        // Audit error
        if (auditError) {
          return (
            <>
              <h1 style={styles.heading}>Let&rsquo;s find the drift</h1>
              <p style={{ ...styles.body, marginTop: 16 }}>
                Audit couldn&rsquo;t complete &mdash; we&rsquo;ll try again from your dashboard.
              </p>
              <div style={{ marginTop: 32 }}>
                <PrimaryBtn onClick={() => setStep(5)}>Continue &rarr;</PrimaryBtn>
              </div>
            </>
          );
        }

        // Loading
        if (!auditResults) {
          return (
            <>
              <h1 style={styles.heading}>Let&rsquo;s find the drift</h1>
              <WaveLoader message={AUDIT_MESSAGES[auditMsgIdx]} />
            </>
          );
        }

        // Results
        const topViolations = auditResults.results
          .filter((r) => r.status === "fail")
          .slice(0, 3);

        return (
          <>
            <h1 style={styles.heading}>Let&rsquo;s find the drift</h1>
            <div style={{ marginTop: 24 }}>
              <div
                style={{
                  padding: "var(--section-gap)",
                  borderRadius: "var(--radius-md)",
                  background: "var(--ui-bg-1)",
                  border: "1px solid var(--color-border)",
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 12,
                  }}
                >
                  <span style={styles.label}>Pulse score</span>
                  <span style={styles.label}>
                    {auditResults.failed} violation{auditResults.failed !== 1 ? "s" : ""}
                  </span>
                </div>

                <p
                  style={{
                    fontSize: "3.5rem",
                    fontWeight: 800,
                    lineHeight: 1,
                    letterSpacing: "-0.03em",
                    marginBottom: topViolations.length ? 20 : 0,
                    color:
                      auditResults.score >= 80
                        ? "var(--color-vira-primary-500)"
                        : auditResults.score >= 60
                        ? "var(--color-vira-accent-500)"
                        : "#ef4444",
                    fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                  }}
                >
                  {auditResults.score}%
                </p>

                {topViolations.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {topViolations.map((v, i) => (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          justifyContent: "space-between",
                          gap: 12,
                          padding: "10px 12px",
                          borderRadius: "var(--radius-xs)",
                          background: "var(--ui-bg-2)",
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <p
                            style={{
                              fontSize: "0.8125rem",
                              fontWeight: 600,
                              color: "var(--ui-text-1)",
                              fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                              marginBottom: 2,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {v.rule}
                          </p>
                          <p
                            style={{
                              fontSize: "0.75rem",
                              color: "var(--ui-text-muted)",
                              fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                            }}
                          >
                            {v.detail.length > 55 ? v.detail.slice(0, 55) + "…" : v.detail}
                          </p>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            gap: 5,
                            alignItems: "center",
                            flexShrink: 0,
                          }}
                        >
                          {v.category && (
                            <span style={styles.badgePrimary}>{v.category}</span>
                          )}
                          <span style={styles.badgeRed}>
                            {v.suggestion ? "Replace" : "Review"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <PrimaryBtn onClick={() => setStep(5)}>See full report &rarr;</PrimaryBtn>
            </div>
          </>
        );
      }

      // ── Step 5: Invite ───────────────────────────────────────────────────────
      case 5:
        return (
          <>
            <BackBtn onClick={() => setStep(4)} />
            <h1 style={styles.heading}>Bring your team in</h1>
            <p style={styles.body}>Brand consistency is a team sport.</p>
            <div style={{ marginTop: 32 }}>
              <FieldInput
                label="Team member email"
                value={inviteEmail}
                onChange={(v) => { setInviteEmail(v); setInviteError(null); }}
                placeholder="designer@company.com"
                type="email"
                error={inviteError}
              />
              {inviteSuccess && (
                <p
                  style={{
                    marginBottom: 12,
                    fontSize: "0.8125rem",
                    color: "var(--color-vira-primary-600)",
                    fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                  }}
                >
                  Invite sent to {inviteSuccess}
                </p>
              )}
              <PrimaryBtn
                onClick={handleInvite}
                disabled={!inviteEmail.trim()}
                loading={isLoading}
              >
                Send invite
              </PrimaryBtn>

              <div style={{ marginTop: 24, textAlign: "center" }}>
                <button
                  type="button"
                  onClick={completeOnboarding}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    fontSize: "0.9375rem",
                    color: "var(--ui-text-muted)",
                    fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                    padding: "10px 0",
                  }}
                >
                  {inviteSuccess ? "Go to dashboard →" : "I’ll do this later →"}
                </button>
              </div>
            </div>
          </>
        );

      default:
        return null;
    }
  }

  // ── Style constants ───────────────────────────────────────────────────────────

  const styles = {
    heading: {
      fontSize: "1.75rem",
      fontWeight: 800,
      color: "var(--ui-text-1)",
      fontFamily: "var(--font-jakarta), system-ui, sans-serif",
      letterSpacing: "-0.02em",
      lineHeight: 1.2,
      marginBottom: 10,
    } as React.CSSProperties,

    body: {
      fontSize: "0.9375rem",
      lineHeight: 1.65,
      color: "var(--ui-text-muted)",
      fontFamily: "var(--font-lora), Georgia, serif",
    } as React.CSSProperties,

    label: {
      fontSize: "0.75rem",
      color: "var(--ui-text-muted)",
      fontFamily: "var(--font-jakarta), system-ui, sans-serif",
    } as React.CSSProperties,

    badgePrimary: {
      padding: "2px 8px",
      borderRadius: 999,
      fontSize: "0.6875rem",
      fontWeight: 600,
      background: "var(--color-vira-primary-50)",
      color: "var(--color-vira-primary-600)",
      fontFamily: "var(--font-jakarta), system-ui, sans-serif",
      whiteSpace: "nowrap",
    } as React.CSSProperties,

    badgeRed: {
      padding: "2px 8px",
      borderRadius: 999,
      fontSize: "0.6875rem",
      fontWeight: 600,
      background: "rgba(239,68,68,0.1)",
      color: "#ef4444",
      fontFamily: "var(--font-jakarta), system-ui, sans-serif",
      whiteSpace: "nowrap",
    } as React.CSSProperties,
  };

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <>
      <style>{`
        @keyframes fadeStep {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0);   }
        }
        @keyframes auditWave {
          0%, 100% { height: 8px;  }
          50%       { height: 28px; }
        }
      `}</style>

      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
          backgroundColor: "var(--ui-bg-2)",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 480,
            backgroundColor: "var(--ui-bg-1)",
            borderRadius: "var(--radius-xl)",
            border: "1px solid var(--color-border)",
            padding: "40px 36px 48px",
          }}
        >
          <ProgressDots current={step} />

          <div
            key={step}
            style={{ animation: "fadeStep 250ms ease forwards" }}
          >
            {renderStep()}
          </div>
        </div>
      </div>
    </>
  );
}
