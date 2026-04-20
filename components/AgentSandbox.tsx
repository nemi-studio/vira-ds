"use client";

import { useChat, type Message } from "@ai-sdk/react";
import { useEffect, useRef } from "react";

export function AgentSandbox() {
  // useChat automatically hits the /api/chat endpoint we created
  const { messages, input, handleInputChange, handleSubmit, isLoading } = useChat();
  
  // Auto-scroll reference
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  return (
    <div className="flex flex-col h-full w-full bg-vira-bone">
      
      {/* Chat History Area */}
      <div className="flex-1 overflow-y-auto p-v-4 space-y-v-4 custom-scrollbar">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center opacity-50">
            <span className="text-4xl mb-v-2">🤖</span>
            <h3 className="text-vira-body-md font-black uppercase tracking-widest text-vira-neutral-500">
              Vira is Online
            </h3>
            <p className="text-vira-body-sm text-vira-neutral-400 mt-1 max-w-sm">
              Ask me to generate UI components, check your code against the design system, or explain our active tokens.
            </p>
          </div>
        )}

        {messages.map((m: Message) => (
  <div 
    key={m.id} 
    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
  >
            <div className={`max-w-[80%] rounded-2xl p-v-3 ${
              m.role === 'user' 
                ? 'bg-vira-neutral-500 text-white rounded-br-none' 
                : 'bg-white border border-vira-neutral-200 text-vira-neutral-500 rounded-bl-none shadow-sm'
            }`}>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-black uppercase tracking-widest opacity-70">
                  {m.role === 'user' ? 'You' : 'Vira'}
                </span>
              </div>
              <div className="text-vira-body-md whitespace-pre-wrap leading-relaxed">
                {m.content}
              </div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-v-3 bg-white border-t border-vira-neutral-200">
        <form 
          onSubmit={handleSubmit} 
          className="flex gap-v-2 max-w-4xl mx-auto"
        >
          <input
            value={input}
            onChange={handleInputChange}
            placeholder="Ask Vira to build a primary button..."
            className="flex-1 p-v-2 px-v-4 bg-vira-bone border border-vira-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-vira-primary-200 focus:border-vira-primary-500 text-vira-body-md transition-all"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="bg-vira-primary-500 text-white px-v-4 rounded-xl font-black uppercase tracking-widest text-vira-body-sm hover:bg-vira-primary-600 transition-all disabled:opacity-50 shadow-sm active:scale-95 flex items-center justify-center min-w-[100px]"
          >
            {isLoading ? (
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                <span className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                <span className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
              </span>
            ) : (
              "Send"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}