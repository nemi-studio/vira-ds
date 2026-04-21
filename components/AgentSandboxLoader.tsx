"use client";

import dynamic from 'next/dynamic';

const AgentSandbox = dynamic(
  () => import('@/components/AgentSandbox').then((mod) => mod.AgentSandbox),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-col h-full w-full bg-zinc-950 items-center justify-center">
        <div className="flex flex-col items-center gap-3 opacity-20">
          <span className="text-4xl">◈</span>
          <p className="font-mono font-black uppercase tracking-[0.5em] text-xs text-zinc-400">
            Initialising...
          </p>
        </div>
      </div>
    ),
  }
);

export function AgentSandboxLoader() {
  return <AgentSandbox />;
}