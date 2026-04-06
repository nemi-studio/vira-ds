"use client";
// app/inspector/page.tsx
import { useState } from "react";
import { Auditor } from "@/components/Auditor";
import { Inspector } from "@/components/Inspector";

export default function InspectorPage() {
  const [auditMode, setAuditMode] = useState<"sandbox" | "inspector">("sandbox");

  return (
    <div className="flex flex-col gap-v-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="border-b border-vira-neutral-100 pb-v-3 flex justify-between items-end">
        <div>
          <h1 className="text-vira-h1 font-black tracking-tighter uppercase text-black">
            Style Inspector
          </h1>
          <p className="text-vira-body-sm font-bold text-vira-neutral-400 uppercase tracking-widest mt-v-0.5">
            Identify and resolve visual drift manually.
          </p>
        </div>

        {/* Local Toggle */}
        <div className="flex gap-v-1 p-v-0.5 bg-vira-bone rounded-xl inline-flex border border-vira-neutral-50 shadow-sm">
          <button 
            onClick={() => setAuditMode('sandbox')}
            className={`px-v-4 py-v-1.5 rounded-lg text-vira-body-sm font-bold uppercase tracking-widest transition-all ${auditMode === 'sandbox' ? 'bg-white text-vira-neutral-500 shadow-sm' : 'text-vira-neutral-300 hover:text-vira-neutral-400'}`}
          >
            Code Sandbox
          </button>
          <button 
            onClick={() => setAuditMode('inspector')}
            className={`px-v-4 py-v-1.5 rounded-lg text-vira-body-sm font-bold uppercase tracking-widest transition-all ${auditMode === 'inspector' ? 'bg-white text-vira-neutral-500 shadow-sm' : 'text-vira-neutral-300 hover:text-vira-neutral-400'}`}
          >
            URL Inspector
          </button>
        </div>
      </div>

      {/* Render selected tool */}
      <div className="min-h-[500px] bg-white rounded-3xl border border-vira-neutral-100 shadow-sm p-4">
        {auditMode === 'sandbox' ? <Auditor /> : <Inspector />}
      </div>
    </div>
  );
}