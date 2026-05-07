"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";
import ViraThinking from "@/components/ViraThinking";

// Separate localStorage key from full Counsel to avoid scroll/render conflicts
// with AgentSandbox. Unify to "vira-console-history" in a future pass when
// both surfaces share a context provider.
const STORAGE_KEY = "vira-floating-counsel-history";

type FMessage = {
  role: "user" | "assistant";
  content: string;
};

interface InsightData {
  insight: string;
  context: {
    topOffender: string;
    topCategory: string;
    score: number;
    delta: number | null;
  };
}

function todayKey(projectId: string) {
  const today = new Date().toISOString().split("T")[0];
  return `vira-insight-dismissed-${projectId}-${today}`;
}

function pageLabel(pathname: string): string {
  if (pathname.startsWith("/dashboard")) return "Viewing Pulse";
  if (pathname.startsWith("/history")) return "Viewing Watch";
  if (pathname.startsWith("/memory")) return "Viewing Memory";
  if (pathname.startsWith("/assets")) return "Viewing Assets";
  if (pathname.startsWith("/account")) return "In Account";
  if (pathname.startsWith("/source")) return "Viewing Source";
  return "";
}

export function FloatingCounsel() {
  const pathname = usePathname();
  const { projectId } = useProject();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<FMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [insight, setInsight] = useState<InsightData | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);
  const [insightDismissed, setInsightDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // ── Mount ───────────────────────────────────────────────────────────
  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        setMessages(JSON.parse(saved));
      } catch {}
    }
  }, []);

  // ── Persist messages ────────────────────────────────────────────────
  useEffect(() => {
    if (mounted && messages.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    }
  }, [messages, mounted]);

  // ── Scroll to bottom when messages change ───────────────────────────
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  // ── Auto-resize textarea ────────────────────────────────────────────
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 96) + "px";
  }, [input]);

  // ── Fetch insight on projectId change ───────────────────────────────
  const fetchInsight = useCallback(async (pid: string) => {
    setInsightLoading(true);
    setInsight(null);
    const dismissed = mounted
      ? localStorage.getItem(todayKey(pid)) === "1"
      : false;
    setInsightDismissed(dismissed);
    try {
      const res = await fetch(`/api/insight/${pid}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.insight) setInsight(data as InsightData);
    } catch {
      // insight is optional — silent failure
    } finally {
      setInsightLoading(false);
    }
  }, [mounted]);

  useEffect(() => {
    if (!projectId || !mounted) return;
    fetchInsight(projectId);
  }, [projectId, mounted, fetchInsight]);

  // ── Auto-open on first post-onboarding visit ─────────────────────────
  useEffect(() => {
    if (!mounted || !insight || localStorage.getItem("vira-counsel-welcomed")) return;
    const timer = setTimeout(() => {
      setIsOpen(true);
      localStorage.setItem("vira-counsel-welcomed", "1");
    }, 1500);
    return () => clearTimeout(timer);
  }, [mounted, insight]);

  // ── Guards ───────────────────────────────────────────────────────────
  const excluded =
    pathname === "/counsel" || pathname.startsWith("/onboarding");

  if (!mounted || excluded) return null;

  // ── Handlers ─────────────────────────────────────────────────────────
  function dismissInsight() {
    if (!projectId) return;
    localStorage.setItem(todayKey(projectId), "1");
    setInsightDismissed(true);
  }

  async function sendMessage() {
    const content = input.trim();
    if (!content || isLoading) return;

    const userMsg: FMessage = { role: "user", content };
    const outgoing = [...messages, userMsg];
    setMessages([...outgoing, { role: "assistant", content: "" }]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: outgoing }),
      });

      if (!res.ok) throw new Error(await res.text());

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error("No response body");

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "assistant") {
            return [...next.slice(0, -1), { ...last, content: last.content + chunk }];
          }
          return prev;
        });
      }
    } catch {
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === "assistant" && !last.content) {
          return [
            ...next.slice(0, -1),
            { role: "assistant", content: "⚠ Something went wrong. Try again." },
          ];
        }
        return prev;
      });
    } finally {
      setIsLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  const hasNewInsight = insight !== null && !insightDismissed;
  const label = pageLabel(pathname);

  return (
    <>
      <style>{`
        @keyframes viraCounselBreathe {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.06); }
        }
        @keyframes floatingCounselIn {
          from { transform: translateY(16px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
        .vira-counsel-trigger {
          animation: viraCounselBreathe 3s ease-in-out infinite;
          transition: transform 150ms ease, opacity 150ms ease;
        }
        .vira-counsel-trigger:hover {
          animation-play-state: paused;
          transform: scale(1.08);
        }
      `}</style>

      <div style={{ position: "fixed", bottom: "32px", right: "32px", zIndex: 100 }}>

        {/* ── Drawer ─────────────────────────────────────────────── */}
        {isOpen && (
          <div
            style={{
              position: "absolute",
              bottom: "64px",
              right: 0,
              width: "380px",
              maxHeight: "560px",
              backgroundColor: "var(--ui-bg-1)",
              border: "1px solid var(--color-border)",
              borderRadius: "12px",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              animation: "floatingCounselIn 200ms ease-out",
            }}
          >
            {/* Header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "14px 16px",
                borderBottom: "1px solid var(--color-border)",
                flexShrink: 0,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                {label && (
                  <span
                    style={{
                      fontFamily: "var(--font-sans)",
                      fontSize: "11px",
                      color: "var(--ui-text-muted)",
                    }}
                  >
                    {label}
                  </span>
                )}
                <span
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontSize: "14px",
                    fontWeight: 500,
                    color: "var(--ui-text-1)",
                  }}
                >
                  Counsel
                </span>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  fontSize: "20px",
                  lineHeight: 1,
                  color: "var(--ui-text-muted)",
                  padding: "2px 4px",
                  transition: "opacity 150ms",
                }}
                onMouseEnter={(e) => ((e.target as HTMLElement).style.opacity = "0.6")}
                onMouseLeave={(e) => ((e.target as HTMLElement).style.opacity = "1")}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Insight banner */}
            {insight && !insightDismissed && (
              <div
                style={{
                  padding: "12px 16px",
                  borderBottom: "1px solid var(--color-border)",
                  backgroundColor:
                    "color-mix(in srgb, var(--color-vira-primary-500) 6%, transparent)",
                  flexShrink: 0,
                }}
              >
                <p
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontSize: "14px",
                    fontStyle: "italic",
                    color: "var(--ui-text-1)",
                    lineHeight: 1.6,
                    marginBottom: "6px",
                  }}
                >
                  {insight.insight}
                </p>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-sans)",
                      fontSize: "11px",
                      color: "var(--ui-text-muted)",
                    }}
                  >
                    Updated today
                  </span>
                  <button
                    onClick={dismissInsight}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      fontFamily: "var(--font-sans)",
                      fontSize: "11px",
                      color: "var(--ui-text-muted)",
                      padding: 0,
                      transition: "opacity 150ms",
                    }}
                    onMouseEnter={(e) => ((e.target as HTMLElement).style.opacity = "0.6")}
                    onMouseLeave={(e) => ((e.target as HTMLElement).style.opacity = "1")}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Messages */}
            <div
              ref={scrollRef}
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "16px",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                minHeight: 0,
              }}
            >
              {messages.length === 0 && (
                <p
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontSize: "14px",
                    fontStyle: "italic",
                    color: "var(--ui-text-muted)",
                    margin: "auto 0",
                    paddingTop: "24px",
                    textAlign: "center",
                  }}
                >
                  Ask Vira about your brand…
                </p>
              )}

              {messages.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} style={{ display: "flex", justifyContent: "flex-end" }}>
                    <div
                      style={{
                        fontFamily: "var(--font-sans)",
                        fontSize: "14px",
                        color: "var(--ui-text-1)",
                        backgroundColor: "var(--ui-bg-2)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "20px",
                        padding: "8px 12px",
                        maxWidth: "80%",
                        lineHeight: 1.5,
                      }}
                    >
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div
                    key={i}
                    style={{
                      fontFamily: "var(--font-serif)",
                      fontSize: "14px",
                      color: "var(--ui-text-1)",
                      lineHeight: 1.7,
                    }}
                  >
                    {m.content ? (
                      m.content
                    ) : isLoading && i === messages.length - 1 ? (
                      <ViraThinking />
                    ) : null}
                  </div>
                )
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div
              style={{
                borderTop: "1px solid var(--color-border)",
                padding: "12px 16px",
                display: "flex",
                alignItems: "flex-end",
                gap: "8px",
                flexShrink: 0,
              }}
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask Vira about your brand..."
                rows={1}
                style={{
                  flex: 1,
                  resize: "none",
                  border: "none",
                  background: "transparent",
                  outline: "none",
                  fontFamily: "var(--font-sans)",
                  fontSize: "14px",
                  color: "var(--ui-text-1)",
                  lineHeight: 1.5,
                  overflowY: "hidden",
                  padding: 0,
                }}
              />
              {input.trim() && (
                <button
                  onClick={sendMessage}
                  disabled={isLoading}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "var(--color-vira-primary-500)",
                    fontSize: "18px",
                    lineHeight: 1,
                    padding: "2px 0",
                    flexShrink: 0,
                    transition: "opacity 150ms",
                    opacity: isLoading ? 0.4 : 1,
                  }}
                  aria-label="Send"
                >
                  ↑
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Trigger ─────────────────────────────────────────────── */}
        <div style={{ position: "relative" }}>
          {/* New insight dot */}
          {hasNewInsight && !isOpen && (
            <div
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                backgroundColor: "var(--color-vira-primary-500)",
                border: "2px solid var(--ui-bg-2)",
                zIndex: 1,
              }}
            />
          )}

          {/* Tooltip */}
          {showTooltip && !isOpen && (
            <div
              style={{
                position: "absolute",
                bottom: "56px",
                left: "50%",
                transform: "translateX(-50%)",
                whiteSpace: "nowrap",
                backgroundColor: "var(--color-vira-primary-500)",
                color: "var(--ui-bg-1)",
                padding: "4px 10px",
                borderRadius: "6px",
                fontFamily: "var(--font-sans)",
                fontSize: "12px",
                pointerEvents: "none",
              }}
            >
              Ask Vira
            </div>
          )}

          <button
            className="vira-counsel-trigger"
            onClick={() => setIsOpen((v) => !v)}
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
            aria-label="Open Counsel"
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "50%",
              backgroundColor: "var(--color-vira-primary-500)",
              border: "none",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {/* Vira 'v' chevron mark */}
            <svg width="16" height="12" viewBox="0 0 16 12" fill="none">
              <path
                d="M2 2L8 10L14 2"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </>
  );
}
