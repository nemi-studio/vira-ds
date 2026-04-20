"use client";

import { useState, useRef, useEffect } from "react";

export function AgentSandbox() {
  const [mounted, setMounted] = useState(false);
  const [messages, setMessages] = useState<{role: string, content: string}[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 🚨 Leg Fix 2: Hydration. Only render after mounting to stop mismatches.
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
    
    // We add the user message and an empty bubble for Vira simultaneously
    setMessages((prev) => [...prev, userMessage, { role: "assistant", content: "" }]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...messages, userMessage] }),
      });

      if (!response.ok) {
        // If the backend 500'd, read the error message we sent
        const backendError = await response.text();
        throw new Error(backendError);
      }

      // We handle the text stream standard browser API
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulatedResponse = "";

      while (true) {
        const { done, value } = await reader!.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        accumulatedResponse += chunk;

        // Functional update to the last message (Vira's bubble)
        setMessages((prev) => {
          const newMessages = [...prev];
          const lastIndex = newMessages.length - 1;
          newMessages[lastIndex] = { 
            ...newMessages[lastIndex], 
            content: accumulatedResponse 
          };
          return newMessages;
        });
      }
    } catch (err: any) {
      setMessages((prev) => {
        const newMessages = [...prev];
        const lastIndex = newMessages.length - 1;
        newMessages[lastIndex] = { 
          ...newMessages[lastIndex], 
          content: err.message || "An unknown network error occurred."
        };
        return newMessages;
      });
    } finally {
      setIsLoading(false);
    }
  }

  // Definite Hydration Error Fix: 
  // We explicitly render a blank shell until the client has mounted.
  if (!mounted) return <div className="h-full w-full bg-vira-bone animate-pulse" suppressHydrationWarning />;

  return (
    <div className="flex flex-col h-full w-full bg-vira-bone">
      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-v-4 space-y-v-4 scroll-smooth custom-scrollbar">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center opacity-20 text-center">
            <span className="text-5xl mb-4">🤖</span>
            <p className="text-vira-body-md font-black uppercase tracking-[0.3em] text-vira-neutral-500">
              Vira Authority Online
            </p>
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
                {m.content || (isLoading && i === messages.length - 1 ? "Thinking..." : "• • •")}
              </div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-v-3 bg-white border-t border-vira-neutral-100 mt-auto">
        <form onSubmit={handleSubmit} className="flex gap-v-2 max-w-4xl mx-auto">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Query Vira design governance..."
            className="flex-1 p-v-2 px-v-4 bg-vira-bone border border-vira-neutral-100 rounded-xl outline-none focus:ring-2 focus:ring-vira-primary-200 transition-all"
            disabled={isLoading}
          />
          <button 
            type="submit" 
            disabled={isLoading || !input.trim()}
            className="bg-vira-primary-500 text-white px-v-6 rounded-xl font-black uppercase tracking-widest text-vira-label hover:bg-vira-primary-600 transition-all disabled:opacity-30 active:scale-95 flex items-center justify-center min-w-[100px]"
          >
            {isLoading ? "..." : "Send"}
          </button>
        </form>
      </div>
    </div>
  );
}