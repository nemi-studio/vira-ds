"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";

// ─── Types ────────────────────────────────────────────────────────────────────

type Step = 1 | 2 | 3;

// ─── Small reusable pieces ────────────────────────────────────────────────────

function ProgressDots({ current }: { current: Step }) {
  return (
    <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 36 }}>
      {([1, 2, 3] as Step[]).map((n) => (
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
  const [isLoading, setIsLoading] = useState(false);

  // Form field state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [firstNameError, setFirstNameError] = useState<string | null>(null);
  const [orgName, setOrgName] = useState("");
  const [orgError, setOrgError] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [projectError, setProjectError] = useState<string | null>(null);
  const [inviteEmails, setInviteEmails] = useState<string[]>([]);
  const [inviteInput, setInviteInput] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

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
    setProjectError(null);
    setIsLoading(true);
    try {
      const res = await apiFetch("/api/projects", {
        method: "POST",
        body: JSON.stringify({ name: projectName.trim(), orgId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create project");
      setProjectId(data._id);
      setStep(3);
    } catch (err: any) {
      setProjectError(err.message);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleInvite() {
    if (inviteEmails.length === 0 || !orgId) return;
    setIsLoading(true);
    setInviteError(null);
    try {
      for (const email of inviteEmails) {
        const res = await apiFetch(`/api/orgs/${orgId}/invite`, {
          method: "POST",
          body: JSON.stringify({ email, role: "member" }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? `Failed to invite ${email}`);
      }
      setInviteSuccess(inviteEmails.join(", "));
      setInviteEmails([]);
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

              <div style={{ marginTop: 20 }}>
                <PrimaryBtn
                  onClick={handleCreateOrg}
                  disabled={!firstName.trim() || !orgName.trim()}
                  loading={isLoading}
                >
                  Continue &rarr;
                </PrimaryBtn>
              </div>

              <p style={{ marginTop: 16, fontSize: 13, fontFamily: "var(--font-lora), Georgia, serif", color: "var(--ui-text-2)", lineHeight: 1.6 }}>
                By continuing you agree to Vira&rsquo;s{" "}
                <a href="https://vira.tools/terms" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-vira-primary-500)", textDecoration: "underline" }}>Terms of Service</a>
                {" "}and{" "}
                <a href="https://vira.tools/privacy" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-vira-primary-500)", textDecoration: "underline" }}>Privacy Policy</a>.
              </p>
            </div>
          </>
        );

      // ── Step 2: Project ──────────────────────────────────────────────────────
      case 2:
        return (
          <>
            <BackBtn onClick={() => setStep(1)} />
            <h1 style={styles.heading}>Name your first project</h1>
            <p style={styles.body}>You can add more projects and configure monitoring once you&rsquo;re in.</p>
            <div style={{ marginTop: 32 }}>
              <FieldInput
                label="Project name"
                value={projectName}
                onChange={setProjectName}
                placeholder="Marketing Website"
                error={projectError}
              />
              <PrimaryBtn
                onClick={handleCreateProject}
                disabled={!projectName.trim()}
                loading={isLoading}
              >
                Continue &rarr;
              </PrimaryBtn>
            </div>
          </>
        );

      // ── Step 3: Invite ───────────────────────────────────────────────────────
      case 3:
        return (
          <>
            <BackBtn onClick={() => setStep(2)} />
            <h1 style={styles.heading}>Bring your team in</h1>
            <p style={styles.body}>Brand consistency is a team sport.</p>
            <div style={{ marginTop: 32 }}>
              {inviteEmails.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                  {inviteEmails.map((email) => (
                    <span key={email} style={{
                      display: "inline-flex", alignItems: "center", gap: 5,
                      padding: "3px 10px 3px 12px", borderRadius: 999,
                      background: "var(--color-vira-primary-50)",
                      color: "var(--color-vira-primary-700)",
                      fontSize: "0.8125rem",
                      fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                      border: "1px solid var(--color-vira-primary-200)",
                    }}>
                      {email}
                      <button
                        type="button"
                        onClick={() => setInviteEmails((prev) => prev.filter((e) => e !== email))}
                        style={{ background: "none", border: "none", cursor: "pointer", padding: 0, lineHeight: 1, color: "var(--color-vira-primary-400)", fontSize: 14 }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <input
                type="email"
                value={inviteInput}
                placeholder="designer@company.com"
                onChange={(e) => setInviteInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === ",") && inviteInput.trim().includes("@")) {
                    e.preventDefault();
                    const email = inviteInput.trim().replace(/,$/, "");
                    if (!inviteEmails.includes(email)) setInviteEmails((prev) => [...prev, email]);
                    setInviteInput("");
                  }
                }}
                style={{
                  width: "100%",
                  padding: "var(--0-625) var(--0-875)",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-border)",
                  background: "var(--ui-bg-1)",
                  color: "var(--ui-text-1)",
                  fontSize: "0.9375rem",
                  fontFamily: "var(--font-jakarta), system-ui, sans-serif",
                  outline: "none",
                  boxSizing: "border-box" as const,
                  marginBottom: 12,
                }}
              />
              {inviteError && (
                <p style={{ marginBottom: 8, fontSize: "var(--text-small)", color: "var(--color-destructive)", fontFamily: "var(--font-jakarta), system-ui, sans-serif" }}>
                  {inviteError}
                </p>
              )}
              {inviteSuccess && (
                <p style={{ marginBottom: 12, fontSize: "0.8125rem", color: "var(--color-vira-primary-600)", fontFamily: "var(--font-jakarta), system-ui, sans-serif" }}>
                  Invites sent
                </p>
              )}
              <PrimaryBtn
                onClick={handleInvite}
                disabled={inviteEmails.length === 0}
                loading={isLoading}
              >
                {inviteEmails.length > 1 ? "Send invites" : "Send invite"}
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
