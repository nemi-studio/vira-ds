"use client";

import { useEffect, useState, useRef } from "react";
import { signOut } from "next-auth/react";
import { createRule, deleteRule } from "@/app/actions/rules";
import { Auditor } from "./Auditor";
import { Inspector } from "./Inspector";
import { SystemPulse } from "./SystemPulse";
import { AgentSandbox } from "./AgentSandbox"; // Make sure this is imported!

export default function DashboardClient({ session, rules }: { session: any; rules: any[] }) {
  const [mounted, setMounted] = useState(false);
  const [filter, setFilter] = useState("All");
  
  // High-level App Navigation
  const [mainTab, setMainTab] = useState<"vault" | "engine" | "pulse">("engine");
  // Tool Toggle for the Engine Tab
  const [auditMode, setAuditMode] = useState<"sandbox" | "inspector" | "agent">("sandbox");
  
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <main className="min-h-screen bg-vira-bone p-v-3 md:p-v-5 text-vira-neutral-500 font-sans antialiased">
      <div className="max-w-5xl mx-auto">

        {/* --- HEADER --- */}
        <header className="flex justify-between items-baseline mb-v-2 border-b border-vira-neutral-100 pb-v-3">
          <div>
            <h1 className="text-vira-h1 font-black tracking-tighter uppercase">
              Vira <span className="text-vira-primary-500 italic">Vault</span>
            </h1>
            <p className="text-vira-body-sm font-bold text-vira-neutral-300 uppercase tracking-widest mt-v-0.5">
              Design System Authority // v1.2
            </p>
          </div>
          <button
            onClick={() => signOut()}
            className="text-vira-body-sm font-black text-vira-neutral-300 hover:text-vira-accent-500 uppercase tracking-widest transition-all hover:translate-x-1"
          >
            Exit System ({session?.user?.name?.split(' ')[0]})
          </button>
        </header>

        {/* --- MAIN TAB NAVIGATION --- */}
        <nav className="flex gap-v-4 mb-v-5 border-b border-vira-neutral-50">
          {[
            { id: "vault", label: "The Vault (Truths)" },
            { id: "engine", label: "Validation Engine" },
            { id: "pulse", label: "System Pulse" }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setMainTab(tab.id as any)}
              className={`pb-v-1.5 text-vira-body-sm font-black uppercase tracking-widest transition-all border-b-2 ${
                mainTab === tab.id
                  ? "border-vira-primary-500 text-vira-neutral-500"
                  : "border-transparent text-vira-neutral-300 hover:text-vira-neutral-400"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* ========================================= */}
        {/* TAB 1: THE VAULT (CREATION & ACTIVE RULES) */}
        {/* ========================================= */}
        {mainTab === "vault" && (
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Creation Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-v-4 mb-v-4">
              <form
                ref={formRef}
                action={async (formData: FormData) => {
                  await createRule(formData);
                  formRef.current?.reset();
                }}
                className="lg:col-span-8 bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm flex flex-col justify-between"
              >
                <div className="mb-v-3 flex justify-between items-center">
                  <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200">Commit New Truth</h2>
                  {/* Placeholder for the Bulk Upload Feature */}
                  <button type="button" className="text-vira-label font-black uppercase tracking-widest text-vira-primary-500 hover:text-vira-primary-600 transition-all border border-vira-primary-100 bg-vira-primary-50 px-v-2 py-v-0.5 rounded-lg">
                    + Bulk Import (JSON/Figma)
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-v-2 mb-v-3">
                  <div className="space-y-v-0.5">
                    <label className="text-vira-body-sm font-black uppercase ml-v-0.25 text-vira-neutral-300">Component</label>
                    <input name="name" placeholder="e.g. Primary Button" className="w-full p-v-1.5 rounded-xl border border-vira-neutral-50 bg-vira-bone text-vira-body-md outline-none focus:ring-2 focus:ring-vira-primary-200 focus:border-vira-primary-500 transition-all" required />
                  </div>
                  <div className="space-y-v-0.5">
                    <label className="text-vira-body-sm font-black uppercase ml-v-0.25 text-vira-neutral-300">Category</label>
                    <select name="category" className="w-full p-v-1.5 rounded-xl border border-vira-neutral-50 bg-vira-bone text-vira-body-md outline-none focus:border-vira-primary-500 font-bold appearance-none">
                      <option value="Color">Color</option>
                      <option value="Spacing">Spacing</option>
                      <option value="Typography">Typography</option>
                      <option value="Asset">Asset</option>
                      <option value="General">General</option>
                    </select>
                  </div>
                  <div className="space-y-v-0.5">
                    <label className="text-vira-body-sm font-black uppercase ml-v-0.25 text-vira-neutral-300">CSS Property</label>
                    <input name="property" placeholder="e.g. background-color" className="w-full p-v-1.5 rounded-xl border border-vira-neutral-50 bg-vira-bone text-vira-body-md font-mono outline-none focus:border-vira-primary-500" required />
                  </div>
                  <div className="space-y-v-0.5">
                    <label className="text-vira-body-sm font-black uppercase ml-v-0.25 text-vira-neutral-300">Token/Value</label>
                    <input name="value" placeholder="e.g. #74C69D" className="w-full p-v-1.5 rounded-xl border border-vira-neutral-50 bg-vira-bone text-vira-body-md font-mono outline-none focus:border-vira-primary-500" required />
                  </div>
                </div>
                <button type="submit" className="w-full bg-vira-neutral-500 text-white p-v-2 rounded-2xl font-black hover:bg-vira-primary-500 transition-all text-vira-body-sm uppercase tracking-[0.3em] shadow-lg active:scale-[0.98]">
                  Commit to System
                </button>
              </form>

              <div className="lg:col-span-4 bg-vira-primary-500 p-v-4 rounded-3xl shadow-sm flex flex-col justify-center text-center text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />
                <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-primary-950 mb-v-1">Total Truths</h2>
                <p className="text-vira-display-lg font-black tracking-tighter leading-none text-white">
                  {rules.length.toString().padStart(2, '0')}
                </p>
              </div>
            </div>

            {/* List Row */}
            <div className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm flex flex-col">
              <div className="flex justify-between items-center mb-v-3 pb-v-3 border-b border-vira-neutral-50">
                <h2 className="text-vira-body-sm font-black uppercase tracking-widest text-vira-neutral-200">Active Truths</h2>
                <div className="flex bg-vira-bone p-v-0.5 rounded-full border border-vira-neutral-50">
                  {["All", "Color", "Spacing", "Typography", "Asset"].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setFilter(cat)}
                      className={`px-v-2 py-v-0.5 rounded-full text-vira-body-sm font-black transition-all ${filter === cat ? "bg-white text-vira-neutral-500 shadow-sm" : "text-vira-neutral-300 hover:text-vira-neutral-400"}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-v-2 overflow-y-auto max-h-[500px] pr-v-1 custom-scrollbar">
                {rules.filter(r => filter === "All" || r.category === filter).map((rule) => (
                  <div key={rule._id} className="bg-vira-bone p-v-2 rounded-2xl border border-vira-neutral-50 flex justify-between items-start group hover:border-vira-primary-500 transition-all shadow-sm hover:shadow-md min-h-[64px]">
                    <div className="pr-v-1">
                      <span className="text-vira-label font-black text-vira-primary-500 uppercase block mb-v-0.25">{rule.category}</span>
                      <h3 className="text-vira-body-md font-black text-vira-neutral-500 uppercase leading-tight mb-v-0.5">{rule.name}</h3>
                      <p className="font-mono text-vira-label font-bold text-vira-neutral-400">{rule.property}</p>
                    </div>
                    <div className="text-right flex flex-col items-end justify-between h-full">
                      <div className="bg-white px-v-1.5 py-v-0.5 rounded-lg font-mono text-vira-body-sm font-black border border-vira-neutral-50 text-vira-neutral-500">
                        {rule.value}
                      </div>
                      <button onClick={() => deleteRule(rule._id)} className="text-vira-label font-black text-vira-accent-500 opacity-0 group-hover:opacity-100 transition-all uppercase tracking-widest hover:underline mt-auto pt-v-1">
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========================================= */}
        {/* TAB 2: VALIDATION ENGINE (AUDIT & AGENT) */}
        {/* ========================================= */}
        {mainTab === "engine" && (
          <section className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm mb-v-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="mb-v-4 pb-v-3 border-b border-vira-neutral-50 flex justify-between items-center">
              <div>
                <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-0.5">Validation Engine</h2>
                <p className="text-vira-body-md font-bold text-vira-neutral-400">Identify and resolve design drift.</p>
              </div>
              
              {/* THE TOGGLE */}
              <div className="flex gap-v-1 p-v-0.5 bg-vira-bone rounded-xl inline-flex border border-vira-neutral-50">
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
                <button 
                  onClick={() => setAuditMode('agent')}
                  className={`px-v-4 py-v-1.5 rounded-lg text-vira-body-sm font-black uppercase tracking-widest transition-all flex items-center gap-2 ${auditMode === 'agent' ? 'bg-vira-accent-500 text-white shadow-md' : 'text-vira-neutral-300 hover:text-vira-accent-400'}`}
                >
                  ✨ Ask Vira
                </button>
              </div>
            </div>

            <div className="min-h-[400px]">
              {auditMode === 'sandbox' && <Auditor />}
              {auditMode === 'inspector' && <Inspector />}
              {auditMode === 'agent' && <AgentSandbox />}
            </div>
          </section>
        )}

        {/* ========================================= */}
        {/* TAB 3: SYSTEM PULSE (ANALYTICS) */}
        {/* ========================================= */}
        {mainTab === "pulse" && (
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-v-4">
            
            {/* ROI Concept Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-v-4">
              <div className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm">
                <h3 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-1">Drift Prevented</h3>
                <p className="text-vira-display-sm font-black tracking-tighter text-vira-primary-500">247</p>
                <p className="text-vira-label font-bold text-vira-neutral-400 mt-v-1">Violations caught this month</p>
              </div>
              <div className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm">
                <h3 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-1">Dev Hours Saved</h3>
                <p className="text-vira-display-sm font-black tracking-tighter text-vira-neutral-500">~14 hrs</p>
                <p className="text-vira-label font-bold text-vira-neutral-400 mt-v-1">Via automated code fixes</p>
              </div>
              <div className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm">
                <h3 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-1">System Health</h3>
                <p className="text-vira-display-sm font-black tracking-tighter text-vira-accent-500">92%</p>
                <p className="text-vira-label font-bold text-vira-neutral-400 mt-v-1">Up 8% from last week</p>
              </div>
            </div>

            {/* The Main Chart */}
            <SystemPulse />
          </div>
        )}

      </div>
    </main>
  );
}