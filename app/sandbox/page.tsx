import { AgentSandboxLoader } from '@/components/AgentSandboxLoader';

export default function SandboxPage() {
  return (
    <div className="h-full flex flex-col p-v-6 gap-v-6">
      <header>
        <h1 className="text-vira-h2 font-black text-black">AGENT TERMINAL</h1>
        <p className="text-vira-body-md text-vira-neutral-500">
          Direct neural link to Vira. Test tokens, generate components, and enforce governance.
        </p>
      </header>

      <div className="flex-1 bg-white rounded-3xl border border-vira-neutral-100 shadow-sm overflow-hidden flex">
        <AgentSandboxLoader />
      </div>
    </div>
  );
}