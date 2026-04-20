"use client";

import dynamic from 'next/dynamic';

const AgentSandbox = dynamic(
  () => import('@/components/AgentSandbox').then((mod) => mod.AgentSandbox),
  { ssr: false }
);

export function AgentSandboxLoader() {
  return <AgentSandbox />;
}