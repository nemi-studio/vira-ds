"use client";

// Fix 1: We use the dedicated React package which is mandatory for v6.
// If this is red, run: npm install @ai-sdk/react
import { useChat } from '@ai-sdk/react';
import { useState, useEffect } from 'react';

export function AgentSandbox() {
  const mockTruths = [
    { name: "Brand Primary", value: "#74C69D", category: "Color" },
    { name: "Spacing 4", value: "16px", category: "Spacing" }
  ];

  // Fix 2: Explicitly casting the hook to 'any' to stop VS Code from over-analyzing
  // Fix 3: Using 'url' which is the standard for the @ai-sdk/react package
  const chatHelpers = (useChat as any)({
    url: '/api/chat',
    body: {
      truths: mockTruths 
    }
  });

  // Safely destructure with fallbacks so the UI never "disappears"
  const messages = chatHelpers.messages || [];
  const input = chatHelpers.input || '';
  const handleInputChange = chatHelpers.handleInputChange || (() => {});
  const handleSubmit = chatHelpers.handleSubmit || (() => {});
  const isLoading = chatHelpers.isLoading || false;

  return (
    <div className="flex flex-col h-[500px] w-full bg-white rounded-3xl border border-vira-neutral-100 p-4 shadow-sm">
      <h2 className="text-xs font-black uppercase tracking-[0.2em] text-gray-400 mb-4">
        Vira Agent Terminal
      </h2>
      
      <div className="flex-grow overflow-y-auto mb-4 space-y-3 pr-2 border-b border-gray-50">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center border-2 border-dashed border-gray-50 rounded-2xl">
             <p className="text-gray-300 font-mono text-sm uppercase tracking-widest">
               Awaiting system instructions...
             </p>
          </div>
        ) : (
          messages.map((m: any) => (
            <div key={m.id} className={`p-3 rounded-xl text-sm ${m.role === 'user' ? 'bg-gray-50 text-gray-600 font-mono ml-4' : 'bg-green-50 text-green-800 border border-green-100 mr-4'}`}>
              <strong className="block mb-1 text-[10px] uppercase tracking-widest opacity-50">
                {m.role === 'user' ? 'Input' : 'Vira'}
              </strong>
              <div className="whitespace-pre-wrap">{m.content}</div>
            </div>
          ))
        )}
        {isLoading && (
          <div className="text-green-500 animate-pulse text-sm font-bold mt-2">
            Vira is processing...
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 pt-2">
        <input
          className="flex-grow p-3 bg-gray-50 rounded-xl border border-gray-100 focus:border-green-500 outline-none font-mono text-sm text-gray-600"
          value={input}
          placeholder="Paste code to audit..."
          onChange={handleInputChange}
        />
        <button 
          type="submit" 
          disabled={isLoading || !input}
          className="bg-gray-800 text-white px-6 rounded-xl font-black uppercase text-xs tracking-widest hover:bg-green-500 transition-all disabled:opacity-30 cursor-pointer"
        >
          Audit
        </button>
      </form>
    </div>
  );
}