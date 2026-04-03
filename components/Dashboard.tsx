"use client";

import { useEffect, useState, useRef } from "react";
import { signOut } from "next-auth/react";
import { createRule, deleteRule } from "@/app/actions/rules";
import { Auditor } from "./Auditor";
import { Inspector } from "./Inspector";

/**
 * Vira Vault Dashboard
 * Uses Vira-Product Typography, Spacing (8px grid), and Brand Colors.
 * Exported as default to resolve Next.js dynamic import/undefined issues.
 */
export default function DashboardClient({ session, rules }: { session: any; rules: any[] }) {
  const [mounted, setMounted] = useState(false);
  const [filter, setFilter] = useState("All");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <main className="min-h-screen bg-vira-bone p-v-3 md:p-v-5 text-vira-neutral-500 font-sans antialiased">
      <div className="max-w-5xl mx-auto">
        
        {/* 1. Header - Branding & Navigation */}
        <header className="flex justify-between items-baseline mb-v-4 border-b border-vira-neutral-100 pb-v-2">
          <div>
            <h1 className="text-vira-h1 font-black tracking-tighter uppercase">
              Vira <span className="text-vira-primary-500 italic">Vault</span>
            </h1>
            <p className="text-vira-body-sm font-bold text-vira-neutral-300 uppercase tracking-widest mt-v-0.25">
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

        {/* 2. Management Grid: Stats & Rules Entry */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-v-4 mb-v-5">
          
          {/* Left Col: Health Metrics */}
          <div className="lg:col-span-4 space-y-v-3">
            <div className="bg-white p-v-3 rounded-3xl border border-vira-neutral-50 shadow-sm">
              <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-1">System Truths</h2>
              <p className="text-vira-display-lg font-black tracking-tighter text-vira-neutral-500 leading-none">
                {rules.length.toString().padStart(2, '0')}
              </p>
            </div>

            <div className="bg-white p-v-3 rounded-3xl border border-vira-neutral-50 shadow-sm space-y-v-2">
              <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200">Category Balance</h2>
              <div className="flex h-v-1 w-full bg-vira-neutral-100 rounded-full overflow-hidden shadow-inner">
                {["Color", "Spacing", "Typography", "Asset"].map((cat) => {
                  const count = rules.filter(r => r.category === cat).length;
                  const width = rules.length > 0 ? (count / rules.length) * 100 : 0;
                  const colors: any = { 
                    Color: "bg-vira-primary-400", 
                    Spacing: "bg-vira-primary-600", 
                    Typography: "bg-vira-accent-500", 
                    Asset: "bg-vira-neutral-400" 
                  };
                  return (
                    <div 
                      key={cat} 
                      style={{ width: `${width}%` }} 
                      className={`${colors[cat] || "bg-vira-neutral-200"} transition-all duration-700`} 
                    />
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-y-v-1">
                {["Color", "Spacing", "Typography", "Asset"].map((cat) => (
                  <div key={cat} className="flex items-center gap-v-1">
                    <div className={`w-v-0.75 h-v-0.75 rounded-full ${cat === 'Color' ? 'bg-vira-primary-400' : cat === 'Spacing' ? 'bg-vira-primary-600' : cat === 'Typography' ? 'bg-vira-accent-500' : 'bg-vira-neutral-400'}`} />
                    <span className="text-vira-body-sm font-bold text-vira-neutral-400 uppercase tracking-tighter">{cat}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Col: Specification Form */}
          <form
            ref={formRef}
            action={async (formData: FormData) => {
              await createRule(formData);
              formRef.current?.reset();
            }}
            className="lg:col-span-8 bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-xl shadow-vira-neutral-500/5 space-y-v-2"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-v-2">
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
        </div>

        {/* 3. Live System Inspector */}
        <section className="mb-v-5">
          <Inspector />
        </section>

        {/* 4. Active Specification List */}
        <section className="pb-v-5">
           <div className="flex flex-col md:flex-row justify-between items-center mb-v-3 gap-v-2 border-b border-vira-neutral-100 pb-v-2">
              <div className="flex items-center gap-v-2">
                <h2 className="text-vira-body-sm font-black uppercase tracking-widest text-vira-neutral-200">Active Specs</h2>
                <div className="flex bg-vira-neutral-50 p-v-0.25 rounded-full">
                  {["All", "Color", "Spacing", "Typography", "Asset"].map((cat) => (
                    <button 
                      key={cat} 
                      onClick={() => setFilter(cat)} 
                      className={`px-v-1.5 py-v-0.5 rounded-full text-vira-body-sm font-black transition-all ${filter === cat ? "bg-white text-vira-neutral-500 shadow-sm" : "text-vira-neutral-300 hover:text-vira-neutral-400"}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-v-2">
              {rules.filter(r => filter === "All" || r.category === filter).map((rule) => (
                <div key={rule._id} className="bg-white p-v-2 rounded-2xl border border-vira-neutral-50 flex justify-between items-center group hover:border-vira-primary-500 transition-all shadow-sm hover:shadow-md">
                  <div>
                    <span className="text-vira-body-sm font-black text-vira-primary-500 uppercase block mb-v-0.25">{rule.category}</span>
                    <h3 className="text-vira-body-md font-black text-vira-neutral-400 uppercase mb-v-0.5">{rule.name}</h3>
                    <p className="font-mono text-vira-body-md font-bold text-vira-neutral-500">{rule.property}</p>
                  </div>
                  <div className="text-right">
                    <div className="bg-vira-bone px-v-1.5 py-v-0.5 rounded-lg font-mono text-vira-body-sm font-black border border-vira-neutral-50 mb-v-1 text-vira-neutral-500">
                      {rule.value}
                    </div>
                    <button 
                      onClick={() => deleteRule(rule._id)} 
                      className="text-vira-body-sm font-black text-vira-accent-500 opacity-0 group-hover:opacity-100 transition-all uppercase tracking-widest hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
           </div>
        </section>

        {/* 5. Brand Auditor Overlay */}
        <Auditor />
      </div>
    </main>
  );
}