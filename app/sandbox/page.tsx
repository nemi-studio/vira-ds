// app/sandbox/page.tsx
import { AgentSandbox } from "@/components/AgentSandbox";

export default function SandboxPage() {
  return (
    <div className="flex flex-col gap-v-4 h-[calc(100vh-6rem)] animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="border-b border-vira-neutral-100 pb-v-3 shrink-0">
        <h1 className="text-vira-h1 font-black tracking-tighter uppercase text-black">
          Agent <span className="text-vira-primary-500 italic">Terminal</span>
        </h1>
        <p className="text-vira-body-sm font-bold text-vira-neutral-400 uppercase tracking-widest mt-v-0.5">
          Automated Code Governance & Generation
        </p>
      </div>
      
      {/* Vira's Chat Interface fills the remaining height automatically */}
      <div className="flex-1 bg-white rounded-3xl border border-vira-neutral-100 shadow-sm overflow-hidden flex">
        <AgentSandbox />
      </div>
    </div>
  );
}