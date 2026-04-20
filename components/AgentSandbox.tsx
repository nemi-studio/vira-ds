"use client";

import { useState, useRef, useEffect } from "react";

export function AgentSandbox() {
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMsg = { role: "user", content: input };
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
              <p className="text-vira-body-md whitespace-pre-wrap">{m.content || "..."}</p>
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