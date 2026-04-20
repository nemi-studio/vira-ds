"use client";

import { useState, useRef, useEffect } from "react";

type Message = { role: string; content: string };

// Renders a single message — handles text, colour swatches, and image tags
function ViraMessage({ content }: { content: string }) {
  const [images, setImages] = useState<Record<string, string>>({});
  const [loadingImages, setLoadingImages] = useState<Record<string, boolean>>({});

  // Find all <vira-image> tags
  const imageTagRegex = /<vira-image>([\s\S]*?)<\/vira-image>/g;
  const parts: { type: "text" | "image"; value: string }[] = [];
  let lastIndex = 0;
  let match;

  while ((match = imageTagRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", value: content.slice(lastIndex, match.index) });
    }
    parts.push({ type: "image", value: match[1].trim() });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < content.length) {
    parts.push({ type: "text", value: content.slice(lastIndex) });
  }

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
    <div className="space-y-2">
      {parts.map((part, i) =>
        part.type === "text" ? (
          <TextWithSwatches key={i} text={part.value} />
        ) : (
          <div key={i} className="rounded-xl overflow-hidden border border-vira-neutral-100">
            {loadingImages[part.value] && (
              <div className="flex items-center gap-2 p-3 text-xs text-vira-neutral-400 bg-vira-neutral-50">
                <span className="animate-spin">⚙️</span> Generating image...
              </div>
            )}
            {images[part.value] === "error" && (
              <p className="p-3 text-xs text-red-400">⚠️ Image generation failed.</p>
            )}
            {images[part.value] && images[part.value] !== "error" && (
              <img
                src={images[part.value]}
                alt="Vira generated"
                className="w-full rounded-xl"
              />
            )}
          </div>
        )
      )}
    </div>
  );
}

// Renders text and detects hex codes to show as colour swatches
function TextWithSwatches({ text }: { text: string }) {
  if (!text.trim()) return null;
  const hexRegex = /(#[0-9A-Fa-f]{6}|#[0-9A-Fa-f]{3})/g;
  const segments = text.split(hexRegex);

  return (
    <p className="text-vira-body-md whitespace-pre-wrap leading-relaxed">
      {segments.map((seg, i) =>
        hexRegex.test(seg) ? (
          <span key={i} className="inline-flex items-center gap-1 mx-0.5">
            <span
              className="inline-block w-3.5 h-3.5 rounded-full border border-black/10 shadow-sm flex-shrink-0"
              style={{ backgroundColor: seg }}
            />
            <span className="font-mono text-xs">{seg}</span>
          </span>
        ) : (
          <span key={i}>{seg}</span>
        )
      )}
    </p>
  );
}

export function AgentSandbox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMsg: Message = { role: "user", content: input };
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
          updated[updated.length - 1] = {
            ...updated[updated.length - 1],
            content: fullContent,
          };
          return updated;
        });
      }
    } catch (err: any) {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: `⚠️ System Error: ${err.message}`,
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-full w-full bg-vira-bone">
      <div className="flex-1 overflow-y-auto p-v-4 space-y-v-4">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center opacity-20">
            <span className="text-5xl mb-4">🤖</span>
            <p className="font-black uppercase tracking-[0.4em] text-xs">Vira Terminal</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl p-v-3 shadow-sm ${
                m.role === "user" ? "bg-vira-neutral-600 text-white" : "bg-white border"
              }`}
            >
              {m.role === "assistant" ? (
                <ViraMessage content={m.content || "..."} />
              ) : (
                <p className="text-vira-body-md whitespace-pre-wrap">{m.content}</p>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="p-v-3 bg-white border-t flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Issue directive..."
          className="flex-1 p-2 px-4 border rounded-xl outline-none focus:ring-2 focus:ring-vira-primary-200 transition-all"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="bg-vira-primary-500 text-white px-6 rounded-xl font-black uppercase text-xs min-w-[80px]"
        >
          {isLoading ? "WAIT" : "SEND"}
        </button>
      </form>
    </div>
  );
}