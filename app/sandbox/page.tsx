import { AgentSandboxLoader } from '@/components/AgentSandboxLoader';

export default function SandboxPage() {
  return (
    <div className="h-full flex flex-col gap-v-6">
      <header>
        <h1 className="text-vira-h2 font-black text-black dark:text-white">AGENT TERMINAL</h1>
        <p className="text-vira-body-md text-vira-neutral-500 dark:text-zinc-400">
          Direct neural link to Vira. Test tokens, generate components, and enforce governance.
        </p>
      </header>

      <div className="flex-1 rounded-3xl border border-vira-neutral-100 dark:border-white/5 overflow-hidden flex min-h-0 bg-zinc-950">
        <AgentSandboxLoader />
      </div>
    </div>
  );
}