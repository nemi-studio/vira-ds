import { AgentSandbox } from "@/components/AgentSandbox";

export default function SandboxPage() {
  return (
    <div className="p-8 flex flex-col h-full max-w-7xl mx-auto">
      {/* Page header */}
      <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-4 mb-6">
        <h1 className="text-h1 text-black dark:text-white mb-1">
          Vira Console
        </h1>
        <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
          Direct neural link to Vira. Test tokens, generate components, and enforce governance.
        </p>
      </div>

      {/* Terminal */}
      <div className="flex-1 min-h-0 rounded-2xl overflow-hidden border border-vira-neutral-200 dark:border-white/5 shadow-lg">
        <AgentSandbox />
      </div>
    </div>
  );
}