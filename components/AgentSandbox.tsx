"use client";

import { useChat } from 'ai/react';
import { useState, useEffect } from 'react';

export function AgentSandbox() {
  // Mocking the DB fetch for this test. Later, we pass the real MongoDB rules here.
  const mockTruths = [
    { name: "Brand Primary", value: "#74C69D", category: "Color" },
    { name: "Spacing 4", value: "16px", category: "Spacing" }
  ];

  const { messages, input, handleInputChange, handleSubmit, isLoading } = useChat({
    api: '/api/chat',
    body: {
      truths: mockTruths // Sending the rules to her brain
    }
  });

  return (
    <div className="flex flex-col h-full w-full bg-white rounded-3xl border border-vira-neutral-100 p-v-4 shadow-sm">
      <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-4">Vira Agent Terminal</h2>
      
      {/* Chat History */}
      <div className="flex-grow overflow-y-auto mb-v-4 space-y-v-3 custom-scrollbar pr-v-2 max-h-64">
        {messages.length === 0 ? (
          <p className="text-vira-neutral-300 font-mono text-sm">Waiting for code input...</p>
        ) : (
          messages.map(m => (
            <div key={m.id} className={`p-v-2 rounded-xl text-sm ${m.role === 'user' ? 'bg-vira-bone text-vira-neutral-500 font-mono' : 'bg-vira-primary-50 text-vira-neutral-600 border border-vira-primary-100'}`}>
              <strong className="block mb-1 text-xs uppercase tracking-widest opacity-50">{m.role === 'user' ? 'Input Code' : 'Vira'}</strong>
              <div className="whitespace-pre-wrap">{m.content}</div>
            </div>
          ))
        )}
        {isLoading && <div className="text-vira-primary-500 animate-pulse text-sm font-bold">Vira is analyzing...</div>}
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="flex gap-v-2">
        <input
          className="flex-grow p-v-2 bg-vira-bone rounded-xl border border-vira-neutral-50 focus:border-vira-primary-500 outline-none font-mono text-sm"
          value={input}
          placeholder="Paste code (e.g., <div class='bg-[#74c69d]'>)"
          onChange={handleInputChange}
        />
        <button 
          type="submit" 
          disabled={isLoading || !input}
          className="bg-vira-neutral-500 text-white px-v-4 rounded-xl font-black uppercase text-xs tracking-widest hover:bg-vira-primary-500 transition-all disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}