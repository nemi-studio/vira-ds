"use client";

import { useState, useRef, useEffect } from "react";
import { auditCode } from "@/app/actions/audit";

type Message = { role: string; content: string };

const COMMANDS = [
  { cmd: "/audit",   desc: "Paste code to audit against vault rules" },
  { cmd: "/inspect", desc: "Inspect a live URL for design drift" },
];

function TextWithSwatches({ text }: { text: string }) {
  if (!text.trim()) return null;
  const hexRegex = /(#[0-9A-Fa-f]{6}|#[0-9A-Fa-f]{3})/g;
  const segments = text.split(hexRegex);
  return (
    <p className="whitespace-pre-wrap leading-relaxed font-mono text-sm">
      {segments.map((seg, i) =>
        hexRegex.test(seg) ? (
          <span key={i} className="inline-flex items-center gap-1 mx-0.5">
            <span
              className="inline-block w-3 h-3 rounded-full border border-vira-neutral-300 dark:border-white/20 shadow-sm flex-shrink-0"
              style={{ backgroundColor: seg }}
            />
            <span className="font-mono text-xs opacity-90">{seg}</span>
          </span>
        ) : (
          <span key={i}>{seg}</span>
        )
      )}
    </p>
  );
}

function ViraMessage({ content }: { content: string }) {
  const [images, setImages] = useState<Record<string, string>>({});
  const [loadingImages, setLoadingImages] = useState<Record<string, boolean>>({});

  const imageTagRegex = /<vira-image>([\s\S]*?)<\/vira-image>/g;
  const parts: { type: "text" | "image"; value: string }[] = [];
  let lastIndex = 0;
  let match;

  while ((match = imageTagRegex.exec(content)) !== null) {
    if (match.index > lastIndex)
      parts.push({ type: "text", value: content.slice(lastIndex, match.index) });
    parts.push({ type: "image", value: match[1].trim() });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < content.length)
    parts.push({ type: "text", value: content.slice(lastIndex) });

  useEffect(() => {
    parts.forEach((part) => {
      if (part.type === "image" && !images[part.value] && !loadingImages[part.value]) {
        setLoadingImages((prev) => ({ ...prev, [part.value]: true }));
        fetch("/api/generate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: part.value }),
        })
          .then((r) => r.json())
          .then((data) => {
            setImages((prev) => ({ ...prev, [part.value]: data.url }));
            setLoadingImages((prev) => ({ ...prev, [part.value]: false }));
          })
          .catch(() => {
            setImages((prev) => ({ ...prev, [part.value]: "error" }));
            setLoadingImages((prev) => ({ ...prev, [part.value]: false }));
          });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  return (
    <div className="space-y-3">
      {parts.map((part, i) =>
        part.type === "text" ? (
          <TextWithSwatches key={i} text={part.value} />
        ) : (
          <div key={i} className="rounded-lg overflow-hidden border border-vira-neutral-200 dark:border-white/10 mt-2">
            {loadingImages[part.value] && (
              <div className="flex items-center gap-2 p-3 text-xs font-mono opacity-50">
                <span className="animate-spin inline-block">⚙</span> RENDERING ASSET...
              </div>
            )}
            {images[part.value] === "error" && (
              <p className="p-3 text-xs font-mono text-red-400">⚠ IMAGE GENERATION FAILED</p>
            )}
            {images[part.value] && images[part.value] !== "error" && (
              <img src={images[part.value]} alt="Vira generated" className="w-full" />
            )}
          </div>
        )
      )}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-1 py-2">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-vira-primary-500 opacity-60 animate-bounce"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </div>
  );
}

function AuditPanel({ onSubmit, onCancel }: { onSubmit: (code: string) => void; onCancel: () => void }) {
  const [code, setCode] = useState("");
  return (
    <div className="shrink-0 border-t border-vira-neutral-200 dark:border-white/5 bg-vira-neutral-100 dark:bg-black/30 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs text-vira-primary-500 dark:text-vira-primary-400 font-black uppercase tracking-widest">
          ⚙ /audit — Paste code below
        </span>
        <button onClick={onCancel} className="font-mono text-xs text-vira-neutral-400 dark:text-zinc-500 hover:text-vira-neutral-600 dark:hover:text-zinc-300 transition-colors">
          ✕ cancel
        </button>
      </div>
      <textarea
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="// Paste your CSS, Tailwind classes, or component code here..."
        className="w-full h-36 bg-white dark:bg-zinc-900 border border-vira-neutral-200 dark:border-white/10 rounded-xl p-3 font-mono text-xs text-black dark:text-zinc-200
          placeholder-vira-neutral-400 dark:placeholder-zinc-600 outline-none focus:border-vira-primary-500/50 resize-none transition-colors"
      />
      <button
        onClick={() => code.trim() && onSubmit(code)}
        disabled={!code.trim()}
        className="w-full py-2 rounded-xl bg-vira-primary-500 hover:bg-vira-primary-600 disabled:opacity-30
          font-black text-xs uppercase tracking-widest text-white transition-colors"
      >
        Run Audit
      </button>
    </div>
  );
}

export function AgentSandbox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [auditMode, setAuditMode] = useState(false);
  const [uptime] = useState(() => new Date().toLocaleTimeString());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    setShowCommandPalette(input === "/");
  }, [input]);

  async function sendMessage(content: string) {
    const userMsg: Message = { role: "user", content };
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "" }]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...messages, userMsg] }),
      });

      if (!res.ok) throw new Error(await res.text());

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";

      if (!reader) throw new Error("No response body");

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullContent += decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { ...updated[updated.length - 1], content: fullContent };
          return updated;
        });
      }
    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: `⚠ SYSTEM ERROR: ${err.message}`,
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    if (input.trim() === "/audit") {
      setAuditMode(true);
      setInput("");
      setShowCommandPalette(false);
      return;
    }

    await sendMessage(input.trim());
  }

  function handleCommandSelect(cmd: string) {
    if (cmd === "/audit") {
      setAuditMode(true);
      setInput("");
      setShowCommandPalette(false);
    } else {
      setInput(cmd + " ");
      setShowCommandPalette(false);
      inputRef.current?.focus();
    }
  }

  async function handleAuditSubmit(code: string) {
    setAuditMode(false);

    const userMsg: Message = { 
      role: "user", 
      content: `/audit\n\`\`\`\n${code.slice(0, 150)}${code.length > 150 ? '...' : ''}\n\`\`\`` 
    };
    
    setMessages((prev) => [
      ...prev,
      userMsg,
      { role: "assistant", content: "⚙ Running compliance audit against vault rules..." }
    ]);
    setIsLoading(true);

    try {
      const result = await auditCode(code, "Vira Console");

      const header = `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚡ COMPLIANCE AUDIT REPORT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

SCORE: ${result.score}%  (${result.passed}/${result.total} checks passed)
`;

      const categoryReports = Object.entries(result.categories)
        .map(([category, results]) => {
          const items = results.map(r => {
            if (r.status === "pass") {
              return `  ✓ ${r.rule}: ${r.detail}`;
            } else {
              const suggestion = r.suggestion ? `\n    → Fix: ${r.suggestion}` : "";
              return `  ✗ ${r.rule}: ${r.detail}${suggestion}`;
            }
          }).join('\n');
          
          return `\n── ${category.toUpperCase()} ──\n${items}`;
        })
        .join('\n');

      const footer = `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Audit complete. ${result.failed} violation${result.failed !== 1 ? 's' : ''} ${result.failed === 0 ? '— all checks passed.' : 'detected.'}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`;

      const report = header + categoryReports + footer;

      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: report
        };
        return updated;
      });

    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: `⚠ AUDIT FAILED: ${err.message}\n\nEnsure your vault has active rules and try again.`
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="flex flex-col h-full w-full bg-white dark:bg-zinc-950 text-black dark:text-zinc-100">

      {/* Status bar */}
      <div className="flex items-center justify-between px-5 py-2.5 border-b border-vira-neutral-200 dark:border-white/5 bg-vira-neutral-50 dark:bg-black/30 shrink-0">
        <div className="flex items-center gap-3">
          <span className="w-2 h-2 rounded-full bg-vira-primary-500 animate-pulse shadow-[0_0_6px_#10b981]" />
          <span className="text-xs font-mono font-bold tracking-widest text-vira-primary-500 dark:text-vira-primary-400 uppercase">
            Vira · Online
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono text-vira-neutral-400 dark:text-zinc-600">
          <span>SESSION {uptime}</span>
          <span>{messages.filter((m) => m.role === "user").length} DIRECTIVES ISSUED</span>
        </div>
      </div>

      {/* Message area */}
      <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6 min-h-0">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center gap-6 select-none">
            <div className="text-center space-y-3 opacity-20">
              <p className="text-5xl">◈</p>
              <p className="font-mono font-black uppercase tracking-[0.5em] text-xs">Awaiting Directive</p>
            </div>
            <div className="flex gap-3 opacity-40">
              {COMMANDS.map(({ cmd, desc }) => (
                <button
                  key={cmd}
                  onClick={() => handleCommandSelect(cmd)}
                  className="flex flex-col items-start gap-1 px-4 py-3 rounded-xl border border-vira-neutral-200 dark:border-white/10
                    hover:border-vira-primary-500/40 hover:bg-vira-primary-500/5 transition-all text-left"
                >
                  <span className="font-mono text-xs font-black text-vira-primary-500 dark:text-vira-primary-400">{cmd}</span>
                  <span className="font-mono text-xs text-vira-neutral-400 dark:text-zinc-500">{desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
            <div className="shrink-0 mt-1">
              {m.role === "assistant" ? (
                <div className="w-6 h-6 rounded-md bg-vira-primary-500/20 border border-vira-primary-500/40 flex items-center justify-center">
                  <span className="text-vira-primary-500 dark:text-vira-primary-400 text-xs font-black">V</span>
                </div>
              ) : (
                <div className="w-6 h-6 rounded-md bg-vira-neutral-200 dark:bg-zinc-700 border border-vira-neutral-300 dark:border-zinc-600 flex items-center justify-center">
                  <span className="text-vira-neutral-600 dark:text-zinc-300 text-xs font-black">U</span>
                </div>
              )}
            </div>
            <div className={`max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
              m.role === "user"
                ? "bg-vira-neutral-100 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-zinc-700 text-vira-neutral-700 dark:text-zinc-200 font-mono"
                : "bg-vira-neutral-50 dark:bg-zinc-900 border border-vira-primary-500/20 text-black dark:text-zinc-100"
            }`}>
              {m.role === "assistant" ? (
                m.content === "" && isLoading ? <TypingIndicator /> : <ViraMessage content={m.content} />
              ) : (
                <p className="whitespace-pre-wrap">{m.content}</p>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Command palette */}
      {showCommandPalette && (
        <div className="shrink-0 border-t border-vira-neutral-200 dark:border-white/5 bg-vira-neutral-50 dark:bg-zinc-900 px-4 py-2">
          <p className="font-mono text-xs text-vira-neutral-400 dark:text-zinc-500 uppercase tracking-widest mb-2">Commands</p>
          <div className="flex gap-2">
            {COMMANDS.map(({ cmd, desc }) => (
              <button
                key={cmd}
                onClick={() => handleCommandSelect(cmd)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/5
                  hover:border-vira-primary-500/40 hover:bg-vira-primary-500/5 transition-all"
              >
                <span className="font-mono text-xs font-black text-vira-primary-500 dark:text-vira-primary-400">{cmd}</span>
                <span className="font-mono text-xs text-vira-neutral-400 dark:text-zinc-500">{desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Audit panel OR normal input */}
      {auditMode ? (
        <AuditPanel
          onSubmit={handleAuditSubmit}
          onCancel={() => { setAuditMode(false); inputRef.current?.focus(); }}
        />
      ) : (
        <div className="shrink-0 border-t border-vira-neutral-200 dark:border-white/5 bg-vira-neutral-50 dark:bg-black/20 px-4 py-3">
          <form onSubmit={handleSubmit} className="flex items-center gap-3">
            <span className="font-mono text-vira-primary-500 text-sm font-bold shrink-0">›</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Issue directive or type / for commands..."
              autoComplete="off"
              className="flex-1 bg-transparent font-mono text-sm text-black dark:text-zinc-100 placeholder-vira-neutral-400 dark:placeholder-zinc-600
                outline-none caret-vira-primary-500 dark:caret-vira-primary-400 selection:bg-vira-primary-500/30"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="shrink-0 px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest font-mono
                bg-vira-primary-500 text-white hover:bg-vira-primary-400 transition-colors
                disabled:opacity-30 disabled:cursor-not-allowed"
            >
              {isLoading ? "WAIT" : "EXEC"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}