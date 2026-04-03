"use client";

import { useEffect, useState, useRef } from "react";
import { signOut } from "next-auth/react";
import { createRule, deleteRule } from "@/app/actions/rules";
import { Auditor } from "./Auditor";
import { Inspector } from "./Inspector";

export function DashboardClient({ session, rules }: { session: any; rules: any[] }) {
  const [mounted, setMounted] = useState(false);
  const [filter, setFilter] = useState("All");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <main className="min-h-screen bg-vira-bone p-6 md:p-12 text-vira-neutral-500 font-sans">
      <div className="max-w-5xl mx-auto">
        
        {/* 1. Header - Clean & Minimal */}
        <header className="flex justify-between items-baseline mb-12 border-b border-vira-neutral-100 pb-6">
          <div>
            <h1 className="text-3xl font-black tracking-tighter uppercase">
              Vira <span className="text-vira-primary-500 italic">Vault</span>
            </h1>
            <p className="text-[10px] font-bold text-vira-neutral-300 uppercase tracking-widest mt-1">
              Design System Authority // v1.2
            </p>
          </div>
          <button
            onClick={() => signOut()}
            className="text-[10px] font-black text-vira-neutral-300 hover:text-vira-accent-500 uppercase tracking-widest transition-colors"
          >
            Exit System ({session?.user?.name})
          </button>
        </header>

        {/* 2. Management Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 mb-16">
          
          {/* Left: Health Metrics */}
          <div className="lg:col-span-4 space-y-8">
            <div>
              <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-4">Total System Truths</h2>
              <p className="text-7xl font-black tracking-tighter text-vira-neutral-500">{rules.length}</p>
            </div>

            <div className="space-y-4">
              <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-vira-neutral-200">Category Balance</h2>
              <div className="flex h-3 w-full bg-vira-neutral-100 rounded-full overflow-hidden shadow-inner">
                {["Color", "Spacing", "Typography", "Asset"].map((cat) => {
                  const count = rules.filter(r => r.category === cat).length;
                  const width = rules.length > 0 ? (count / rules.length) * 100 : 0;
                  const colors: any = { Color: "bg-vira-primary-400", Spacing: "bg-vira-primary-600", Typography: "bg-vira-accent-500", Asset: "bg-vira-neutral-400" };
                  return <div key={cat} style={{ width: `${width}%` }} className={`${colors[cat] || "bg-vira-neutral-200"} transition-all duration-1000`} />;
                })}
              </div>
              <div className="grid grid-cols-2 gap-y-2">
                {["Color", "Spacing", "Typography", "Asset"].map((cat) => (
                  <div key={cat} className="flex items-center gap-2">
                    <span className="text-[9px] font-bold uppercase text-vira-neutral-300">{cat}</span>
                    <span className="text-[10px] font-black text-vira-neutral-500">{rules.filter(r => r.category === cat).length}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Input Form */}
          <form
            ref={formRef}
            action={async (formData: FormData) => {
              await createRule(formData);
              formRef.current?.reset();
            }}
            className="lg:col-span-8 bg-white p-8 rounded-3xl border border-vira-neutral-100 shadow-xl shadow-vira-neutral-500/5 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase ml-1 text-vira-neutral-300">Component</label>
                <input name="name" placeholder="e.g. Primary Button" className="w-full p-4 rounded-xl border border-vira-neutral-50 bg-vira-bone text-sm outline-none focus:border-vira-primary-500 transition-all" required />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase ml-1 text-vira-neutral-300">Category</label>
                <select name="category" className="w-full p-4 rounded-xl border border-vira-neutral-50 bg-vira-bone text-sm outline-none focus:border-vira-primary-500 appearance-none font-bold">
                  <option value="General">General</option>
                  <option value="Color">Color</option>
                  <option value="Spacing">Spacing</option>
                  <option value="Typography">Typography</option>
                  <option value="Asset">Asset</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase ml-1 text-vira-neutral-300">Property</label>
                <input name="property" placeholder="e.g. background-color" className="w-full p-4 rounded-xl border border-vira-neutral-50 bg-vira-bone text-sm font-mono outline-none focus:border-vira-primary-500" required />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase ml-1 text-vira-neutral-300">Target Value</label>
                <input name="value" placeholder="e.g. #74C69D" className="w-full p-4 rounded-xl border border-vira-neutral-50 bg-vira-bone text-sm font-mono outline-none focus:border-vira-primary-500" required />
              </div>
            </div>
            <button type="submit" className="w-full bg-vira-neutral-500 text-white p-5 rounded-2xl font-black hover:bg-vira-primary-500 transition-all text-xs uppercase tracking-[0.3em] shadow-lg active:scale-[0.98]">
              Commit to System
            </button>
          </form>
        </div>

        {/* 3. The Live URL Inspector */}
        <section className="mb-20">
          <Inspector />
        </section>

        {/* 4. Filter & List */}
        <section className="pb-20">
           <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4 border-b border-vira-neutral-100 pb-6">
              <div className="flex items-center gap-4">
                <h2 className="text-[11px] font-black uppercase tracking-widest text-vira-neutral-200">Active Specs</h2>
                <div className="flex bg-vira-neutral-50 p-1 rounded-full">
                  {["All", "Color", "Spacing", "Typography", "Asset"].map((cat) => (
                    <button key={cat} onClick={() => setFilter(cat)} className={`px-4 py-1.5 rounded-full text-[9px] font-black transition-all ${filter === cat ? "bg-white text-vira-neutral-500 shadow-sm" : "text-vira-neutral-300 hover:text-vira-neutral-400"}`}>{cat}</button>
                  ))}
                </div>
              </div>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rules.filter(r => filter === "All" || r.category === filter).map((rule) => (
                <div key={rule._id} className="bg-white p-6 rounded-2xl border border-vira-neutral-50 flex justify-between items-center group hover:border-vira-primary-500 transition-all">
                  <div>
                    <span className="text-[8px] font-black text-vira-primary-500 uppercase block mb-1">{rule.category}</span>
                    <h3 className="text-xs font-black text-vira-neutral-300 uppercase mb-2">{rule.name}</h3>
                    <p className="font-mono text-sm font-bold text-vira-neutral-500">{rule.property}</p>
                  </div>
                  <div className="text-right">
                    <div className="bg-vira-bone px-3 py-1.5 rounded-lg font-mono text-[10px] font-black border border-vira-neutral-50 mb-2">{rule.value}</div>
                    <button onClick={() => deleteRule(rule._id)} className="text-[8px] font-black text-vira-accent-500 opacity-0 group-hover:opacity-100 transition-all uppercase tracking-widest">Remove</button>
                  </div>
                </div>
              ))}
           </div>
        </section>

        <Auditor />
      </div>
    </main>
  );
}