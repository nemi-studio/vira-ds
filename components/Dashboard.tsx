"use client";

import { useEffect, useState, useRef } from "react";
import { signOut } from "next-auth/react";
import { createRule, deleteRule } from "@/app/actions/rules";
import { Auditor } from "./Auditor";
import { Inspector } from "./Inspector";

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

        {/* --- HEADER --- */}
        <header className="flex justify-between items-baseline mb-v-5 border-b border-vira-neutral-100 pb-v-3">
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

        {/* --- ZONE 1: CREATION & HIGH-LEVEL STATS --- */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-v-4 mb-v-4">

          {/* Top Left: Specification Form */}
          <form
            ref={formRef}
            action={async (formData: FormData) => {
              await createRule(formData);
              formRef.current?.reset();
            }}
            className="lg:col-span-8 bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm flex flex-col justify-between"
          >
            <div className="mb-v-3">
              <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200">Commit New Truth</h2>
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

          {/* Top Right: Total System Truths */}
          <div className="lg:col-span-4 bg-vira-primary-500 p-v-4 rounded-3xl shadow-sm flex flex-col justify-center text-center text-white relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />
            <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-primary-950 mb-v-1">Total Truths</h2>
            <p className="text-vira-display-lg font-black tracking-tighter leading-none text-white">
              {rules.length.toString().padStart(2, '0')}
            </p>
          </div>
        </div>

        {/* --- ZONE 2: THE RULES HUB (Balance + Active Truths) --- */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-v-4 mb-v-5">

          {/* Left: Category Balance */}
          <div className="lg:col-span-4 bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm flex flex-col justify-between">
            <div>
              <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-3">Category Balance</h2>
              <div className="flex h-v-1.5 w-full bg-vira-neutral-100 rounded-full overflow-hidden shadow-inner mb-v-4">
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
            </div>

            <div className="grid grid-cols-1 gap-y-v-2">
              {["Color", "Spacing", "Typography", "Asset"].map((cat) => (
                <div key={cat} className="flex justify-between items-center border-b border-vira-neutral-50 pb-v-1.5 last:border-0 last:pb-0">
                  <div className="flex items-center gap-v-1.5">
                    <div className={`w-v-1 h-v-1 rounded-full ${cat === 'Color' ? 'bg-vira-primary-400' : cat === 'Spacing' ? 'bg-vira-primary-600' : cat === 'Typography' ? 'bg-vira-accent-500' : 'bg-vira-neutral-400'}`} />
                    <span className="text-vira-body-sm font-bold text-vira-neutral-400 uppercase tracking-tighter">{cat}</span>
                  </div>
                  <span className="text-vira-body-sm font-black text-vira-neutral-500">{rules.filter(r => r.category === cat).length}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Active Truths List */}
          <div className="lg:col-span-8 bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm flex flex-col">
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-v-2 overflow-y-auto max-h-[350px] pr-v-1 custom-scrollbar">
              {rules.filter(r => filter === "All" || r.category === filter).map((rule) => (
                <div key={rule._id} className="bg-vira-bone p-v-2 rounded-2xl border border-vira-neutral-50 flex justify-between items-start group hover:border-vira-primary-500 transition-all shadow-sm hover:shadow-md min-h-[64px]">

                  {/* Left Column: Details */}
                  <div className="pr-v-1">
                    <span className="text-vira-label font-black text-vira-primary-500 uppercase block mb-v-0.25">{rule.category}</span>
                    <h3 className="text-vira-body-md font-black text-vira-neutral-500 uppercase leading-tight mb-v-0.5">{rule.name}</h3>
                    <p className="font-mono text-vira-label font-bold text-vira-neutral-400">{rule.property}</p>
                  </div>

                  {/* Right Column: Values & Actions */}
                  <div className="text-right flex flex-col items-end justify-between h-full">
                    <div className="bg-white px-v-1.5 py-v-0.5 rounded-lg font-mono text-vira-body-sm font-black border border-vira-neutral-50 text-vira-neutral-500">
                      {rule.value}
                    </div>
                    <button
                      onClick={() => deleteRule(rule._id)}
                      className="text-vira-label font-black text-vira-accent-500 opacity-0 group-hover:opacity-100 transition-all uppercase tracking-widest hover:underline mt-auto pt-v-1"
                    >
                      Remove
                    </button>
                  </div>

                </div>
              ))}

              {/* Empty State */}
              {rules.filter(r => filter === "All" || r.category === filter).length === 0 && (
                <div className="col-span-full flex items-center justify-center py-v-10 bg-vira-bone rounded-2xl border border-dashed border-vira-neutral-200">
                  <p className="text-vira-body-sm font-bold text-vira-neutral-300 uppercase tracking-widest">No truths in this category</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* --- ZONE 3: UNIFIED VALIDATION ENGINE --- */}
        <section className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm mb-v-5">
          <div className="mb-v-4 pb-v-3 border-b border-vira-neutral-50">
            <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-0.5">Validation Engine</h2>
            <p className="text-vira-body-md font-bold text-vira-neutral-400">Live URL & Tailwind Code Inspection</p>
          </div>

          {/* items-stretch ensures both columns grow to the same height */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-v-4 items-stretch">

            {/* Target URL Container */}
            <div className="bg-vira-bone rounded-2xl p-v-3 border border-vira-neutral-50 flex flex-col h-full">
              <h3 className="text-vira-label font-black text-vira-primary-500 uppercase tracking-widest mb-v-3">Target URL</h3>
              {/* flex-grow forces the child to fill the remaining vertical space */}
              <div className="flex-grow flex flex-col w-full">
                <Inspector />
              </div>
            </div>

            {/* Code Analysis Container */}
            <div className="bg-vira-bone rounded-2xl p-v-3 border border-vira-neutral-50 flex flex-col h-full">
              <h3 className="text-vira-label font-black text-vira-primary-500 uppercase tracking-widest mb-v-3">Code Analysis</h3>
              <div className="flex-grow flex flex-col w-full">
                <Auditor />
              </div>
            </div>

          </div>
        </section>

      </div>
    </main>
  );
}