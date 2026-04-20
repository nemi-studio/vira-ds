"use client";

import { useState, useRef, useEffect } from "react";

export function AgentSandbox() {
  const [mounted, setMounted] = useState(false);
  const [messages, setMessages] = useState<{role: string, content: string}[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 🚨 KILL HYDRATION ERRORS: Only allow rendering after the browser is ready
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = { role: "user", content: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...messages, userMessage] }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.details || "Unknown Vira Error");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      
      // Initialize Vira's response bubble
      setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        
        // Use functional state update to ensure we don't lose data
        setMessages((prev) => {
          const newMessages = [...prev];
          const lastIndex = newMessages.length - 1;
          newMessages[lastIndex] = { 
            ...newMessages[lastIndex], 
            content: newMessages[lastIndex].content + chunk 
          };
          return newMessages;
        });
      }
    } catch (err: any) {
      setMessages((prev) => [...prev, { 
        role: "assistant", 
        content: `⚠️ Vira Authority Error: ${err.message}` 
      }]);
    } finally {
      setIsLoading(false);
    }
  }

  // If we haven't mounted yet, render a blank loading state to prevent hydration mismatch
  if (!mounted) return <div className="h-full w-full bg-vira-bone animate-pulse" />;

  return (
    <div className="flex flex-col h-full w-full bg-vira-bone" suppressHydrationWarning>
      <div className="flex-1 overflow-y-auto p-v-4 space-y-v-4">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center opacity-20 grayscale">
            <span className="text-5xl mb-4">🤖</span>
            <p className="font-black uppercase tracking-[0.3em] text-vira-neutral-500">Vira Offline</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl p-v-3 shadow-sm ${
              m.role === 'user' 
                ? 'bg-vira-neutral-500 text-white rounded-br-none' 
                : 'bg-white border border-vira-neutral-100 text-vira-neutral-500 rounded-bl-none'
            }`}>
              <div className="text-vira-body-md whitespace-pre-wrap leading-relaxed">
                {m.content || (isLoading && i === messages.length - 1 ? "Thinking..." : "")}
              </div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="p-v-3 bg-white border-t border-vira-neutral-100 flex gap-v-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter design query..."
          className="flex-1 p-v-2 px-v-4 bg-vira-bone border border-vira-neutral-50 rounded-xl outline-none focus:ring-2 focus:ring-vira-primary-200 transition-all"
          disabled={isLoading}
        />
        <button 
          type="submit" 
          disabled={isLoading || !input.trim()}
          className="bg-vira-primary-500 text-white px-v-6 rounded-xl font-black uppercase tracking-widest text-vira-label hover:bg-vira-primary-600 active:scale-95 transition-all disabled:opacity-30"
        >
          {isLoading ? "Wait" : "Send"}
        </button>
      </form>
    </div>
  );
}