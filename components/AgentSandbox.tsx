"use client";

import { useState, useRef, useEffect } from "react";

export function AgentSandbox() {
  const [messages, setMessages] = useState<{role: string, content: string}[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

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
        body: JSON.stringify({ messages: [...messages, userMessage] }),
      });

      if (!response.ok) throw new Error("Failed to fetch");

      // This handles the streaming text manually
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let viraMessage = { role: "assistant", content: "" };
      
      setMessages((prev) => [...prev, viraMessage]);

      while (true) {
        const { done, value } = await reader!.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        
        viraMessage.content += chunk;
        setMessages((prev) => [
          ...prev.slice(0, -1),
          { ...viraMessage }
        ]);
      }
    } catch (err) {
      console.error("Vira Error:", err);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-full w-full bg-vira-bone">
      <div className="flex-1 overflow-y-auto p-v-4 space-y-v-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl p-v-3 ${m.role === 'user' ? 'bg-vira-neutral-500 text-white' : 'bg-white border border-vira-neutral-200'}`}>
              <div className="text-vira-body-md whitespace-pre-wrap">{m.content}</div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="p-v-3 bg-white border-t border-vira-neutral-200 flex gap-v-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type here..."
          className="flex-1 p-v-2 px-v-4 bg-vira-bone border rounded-xl outline-none"
          disabled={isLoading}
        />
        <button 
          type="submit" 
          disabled={isLoading}
          className="bg-vira-primary-500 text-white px-v-4 rounded-xl font-black uppercase"
        >
          {isLoading ? "..." : "Send"}
        </button>
      </form>
    </div>
  );
}