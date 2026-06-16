"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSearch } from "@/lib/context/SearchContext";
import { useProject } from "@/lib/context/ProjectContext";
import ViraThinking from "@/components/ViraThinking";

type MemoryResult = { _id: string; name: string; value: string; category: string };
type AuditResult = { _id: string; target: string; score: number; timestamp: string };
type SearchResults = { memories: MemoryResult[]; audits: AuditResult[] };

export default function SearchOverlay() {
  const { isOpen, close } = useSearch();
  const { projectId } = useProject();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setResults(null);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!query.trim() || !isOpen) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, type: "all" });
        if (projectId) params.set("projectId", projectId);
        const res = await fetch(`/api/search?${params}`);
        const data = await res.json();
        setResults(data);
        setSelectedIndex(0);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query, isOpen, projectId]);

  const memoryCount = results?.memories?.length ?? 0;
  const flatResults: Array<{ href: string }> = [
    ...(results?.memories ?? []).map(() => ({ href: "/memory" })),
    ...(results?.audits ?? []).map(() => ({ href: "/pulse" })),
  ];

  useEffect(() => {
    if (!isOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") { close(); return; }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, flatResults.length - 1));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      }
      if (e.key === "Enter" && flatResults[selectedIndex]) {
        router.push(flatResults[selectedIndex].href);
        close();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, flatResults, selectedIndex, close, router]);

  if (!isOpen) return null;

  const hasMemories = memoryCount > 0;
  const hasAudits = (results?.audits?.length ?? 0) > 0;
  const noResults = results !== null && !hasMemories && !hasAudits;

  return (
    <div
      className="fixed inset-0 z-[9998] flex justify-center"
      style={{ backgroundColor: "var(--color-overlay)", paddingTop: "15vh" }}
      onClick={close}
    >
      <div
        className="w-full rounded-2xl border overflow-hidden self-start"
        style={{
          maxWidth: "600px",
          backgroundColor: "var(--ui-bg-1)",
          borderColor: "var(--color-border)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div
          className="flex items-center gap-3 px-4 py-3 border-b"
          style={{ borderColor: "var(--color-border)" }}
        >
          <svg
            width="16"
            height="16"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            style={{ color: "var(--ui-text-2)", flexShrink: 0 }}
          >
            <circle cx="11" cy="11" r="8" />
            <path strokeLinecap="round" d="M21 21l-4.35-4.35" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tokens and audits..."
            className="flex-1 bg-transparent outline-none"
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              color: "var(--ui-text-1)",
            }}
          />
          <kbd
            className="px-1.5 py-0.5 rounded border"
            style={{
              fontSize: "var(--text-micro)",
              fontFamily: "var(--font-jakarta)",
              color: "var(--ui-text-2)",
              borderColor: "var(--color-border)",
            }}
          >
            esc
          </kbd>
        </div>

        {/* Body */}
        <div className="overflow-y-auto" style={{ maxHeight: "400px" }}>
          {loading && (
            <div className="px-5 py-4">
              <ViraThinking />
            </div>
          )}

          {!loading && noResults && (
            <div className="py-10 text-center">
              <p
                style={{
                  fontFamily: "var(--font-lora)",
                  fontSize: "var(--text-secondary)",
                  color: "var(--ui-text-2)",
                }}
              >
                No results for &ldquo;{query}&rdquo;
              </p>
            </div>
          )}

          {!loading && !results && !query.trim() && (
            <div className="py-8 text-center">
              <p
                style={{
                  fontFamily: "var(--font-lora)",
                  fontSize: "var(--text-secondary)",
                  color: "var(--ui-text-2)",
                }}
              >
                Type to search across memory tokens and audit history.
              </p>
            </div>
          )}

          {/* Memory results */}
          {!loading && hasMemories && (
            <div>
              <p
                className="px-4 pt-4 pb-1 uppercase"
                style={{ fontSize: "var(--text-micro)", fontWeight: 500, letterSpacing: "0.08em", fontFamily: "var(--font-jakarta)", color: "var(--ui-text-2)" }}
              >
                Memory
              </p>
              {results!.memories.map((item, i) => (
                <button
                  key={item._id}
                  onClick={() => {
                    router.push(`/memory/tokens?reveal=${encodeURIComponent(item._id)}`);
                    close();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                  style={{
                    backgroundColor:
                      selectedIndex === i ? "var(--ui-bg-3)" : "transparent",
                  }}
                  onMouseEnter={() => setSelectedIndex(i)}
                >
                  <span
                    className="px-1.5 py-0.5 rounded shrink-0"
                    style={{
                      fontSize: "var(--text-micro)",
                      fontWeight: 500,
                      backgroundColor: "rgba(16,185,129,0.1)",
                      color: "var(--primary-500)",
                      fontFamily: "var(--font-jakarta)",
                    }}
                  >
                    {item.category}
                  </span>
                  <span
                    className="flex-1 truncate"
                    style={{ fontSize: "var(--text-secondary)", fontFamily: "var(--font-jakarta)", color: "var(--ui-text-1)" }}
                  >
                    {item.name}
                  </span>
                  <span
                    className="truncate"
                    style={{
                      fontSize: "var(--text-small)",
                      fontFamily: "var(--font-jetbrains)",
                      color: "var(--ui-text-2)",
                      maxWidth: "120px",
                    }}
                  >
                    {item.value}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Audit results */}
          {!loading && hasAudits && (
            <div>
              <p
                className="px-4 pt-4 pb-1 uppercase"
                style={{ fontSize: "var(--text-micro)", fontWeight: 500, letterSpacing: "0.08em", fontFamily: "var(--font-jakarta)", color: "var(--ui-text-2)" }}
              >
                Audits
              </p>
              {results!.audits.map((item, i) => {
                const globalIdx = memoryCount + i;
                const scoreColor =
                  item.score >= 80
                    ? "var(--primary-500)"
                    : item.score >= 60
                    ? "var(--color-vira-accent-500)"
                    : "var(--color-destructive)";
                return (
                  <button
                    key={item._id}
                    onClick={() => { router.push("/pulse"); close(); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                    style={{
                      backgroundColor:
                        selectedIndex === globalIdx ? "var(--ui-bg-3)" : "transparent",
                    }}
                    onMouseEnter={() => setSelectedIndex(globalIdx)}
                  >
                    <span
                      className="shrink-0"
                      style={{
                        fontSize: "var(--text-secondary)",
                        fontWeight: 500,
                        color: scoreColor,
                        fontFamily: "var(--font-jakarta)",
                        minWidth: "3ch",
                      }}
                    >
                      {item.score}%
                    </span>
                    <span
                      className="flex-1 truncate"
                      style={{ fontSize: "var(--text-secondary)", fontFamily: "var(--font-jakarta)", color: "var(--ui-text-1)" }}
                    >
                      {item.target || "System"}
                    </span>
                    <span
                      className="shrink-0"
                      style={{
                        fontSize: "var(--text-small)",
                        color: "var(--ui-text-2)",
                        fontFamily: "var(--font-jakarta)",
                      }}
                    >
                      {new Date(item.timestamp).toLocaleDateString()}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Bottom padding */}
          {(hasMemories || hasAudits) && <div className="h-3" />}
        </div>
      </div>
    </div>
  );
}
