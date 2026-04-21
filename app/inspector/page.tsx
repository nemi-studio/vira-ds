"use client";
// app/inspector/page.tsx
import { useState } from "react";
import { Auditor } from "@/components/Auditor";
import { Inspector } from "@/components/Inspector";

export default function InspectorPage() {
  const [auditMode, setAuditMode] = useState<"sandbox" | "inspector">("sandbox");

  return (
    <div className="flex flex-col gap-v-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-v-3 flex justify-between items-end">
        <div>
          <h1 className="text-vira-h1 font-black tracking-tighter uppercase text-black dark:text-white">
            Style Inspector
          </h1>
          <p className="text-vira-body-sm font-bold text-vira-neutral-400 dark:text-zinc-500 uppercase tracking-widest mt-v-0.5">
            Identify and resolve visual drift manually.
          </p>
        </div>

        {/* Mode toggle */}
        <div className="flex gap-v-1 p-v-0.5 bg-vira-bone dark:bg-zinc-800 rounded-xl inline-flex border border-vira-neutral-50 dark:border-white/5 shadow-sm">
          <button
            onClick={() => setAuditMode("sandbox")}
            className={`px-v-4 py-v-1.5 rounded-lg text-vira-body-sm font-bold uppercase tracking-widest transition-all ${
              auditMode === "sandbox"
                ? "bg-white dark:bg-zinc-700 text-vira-neutral-500 dark:text-zinc-100 shadow-sm"
                : "text-vira-neutral-300 dark:text-zinc-500 hover:text-vira-neutral-400 dark:hover:text-zinc-300"
            }`}
          >
            Code Sandbox
          </button>
          <button
            onClick={() => setAuditMode("inspector")}
            className={`px-v-4 py-v-1.5 rounded-lg text-vira-body-sm font-bold uppercase tracking-widest transition-all ${
              auditMode === "inspector"
                ? "bg-white dark:bg-zinc-700 text-vira-neutral-500 dark:text-zinc-100 shadow-sm"
                : "text-vira-neutral-300 dark:text-zinc-500 hover:text-vira-neutral-400 dark:hover:text-zinc-300"
            }`}
          >
            URL Inspector
          </button>
        </div>
      </div>

      {/* Tool panel */}
      <div className="min-h-[500px] bg-white dark:bg-zinc-900 rounded-3xl border border-vira-neutral-100 dark:border-white/5 shadow-sm p-4">
        {auditMode === "sandbox" ? <Auditor /> : <Inspector />}
      </div>
    </div>
  );
}