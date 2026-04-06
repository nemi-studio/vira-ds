"use client";
// app/vault/page.tsx
import { useState, useRef } from "react";
import { createRule, deleteRule } from "@/app/actions/rules";

// Temporary fallback rules to prevent crashing until you hook up the DB
const fallbackRules: any[] = []; 

export default function VaultPage({ rules = fallbackRules }: { rules?: any[] }) {
  const [filter, setFilter] = useState("All");
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <div className="flex flex-col gap-v-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="border-b border-vira-neutral-100 pb-v-3">
        <h1 className="text-vira-h1 font-black tracking-tighter uppercase text-black">
          The Vault
        </h1>
        <p className="text-vira-body-sm font-bold text-vira-neutral-400 uppercase tracking-widest mt-v-0.5">
          Permanent governance rules stored in the database.
        </p>
      </div>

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
            <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-300">Commit New Truth</h2>
            <button type="button" className="text-vira-label font-black uppercase tracking-widest text-vira-primary-500 hover:text-vira-primary-600 transition-all border border-vira-primary-100 bg-vira-primary-50 px-v-2 py-v-0.5 rounded-lg">
              + Bulk Import (JSON)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-v-2 mb-v-3">
            <div className="space-y-v-0.5">
              <label className="text-vira-body-sm font-black uppercase ml-v-0.25 text-vira-neutral-400">Component</label>
              <input name="name" placeholder="e.g. Primary Button" className="w-full p-v-1.5 rounded-xl border border-vira-neutral-50 bg-vira-bone text-vira-body-md outline-none focus:ring-2 focus:ring-vira-primary-200 focus:border-vira-primary-500 transition-all" required />
            </div>
            <div className="space-y-v-0.5">
              <label className="text-vira-body-sm font-black uppercase ml-v-0.25 text-vira-neutral-400">Category</label>
              <select name="category" className="w-full p-v-1.5 rounded-xl border border-vira-neutral-50 bg-vira-bone text-vira-body-md outline-none focus:border-vira-primary-500 font-bold appearance-none">
                <option value="Color">Color</option>
                <option value="Spacing">Spacing</option>
                <option value="Typography">Typography</option>
                <option value="Asset">Asset</option>
                <option value="General">General</option>
              </select>
            </div>
            <div className="space-y-v-0.5">
              <label className="text-vira-body-sm font-black uppercase ml-v-0.25 text-vira-neutral-400">CSS Property</label>
              <input name="property" placeholder="e.g. background-color" className="w-full p-v-1.5 rounded-xl border border-vira-neutral-50 bg-vira-bone text-vira-body-md font-mono outline-none focus:border-vira-primary-500" required />
            </div>
            <div className="space-y-v-0.5">
              <label className="text-vira-body-sm font-black uppercase ml-v-0.25 text-vira-neutral-400">Token/Value</label>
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
          <h2 className="text-vira-body-sm font-black uppercase tracking-widest text-vira-neutral-300">Active Truths</h2>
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-v-2 overflow-y-auto max-h-[500px] pr-v-1">
          {rules.filter(r => filter === "All" || r.category === filter).map((rule) => (
            <div key={rule._id} className="bg-vira-bone p-v-2 rounded-2xl border border-vira-neutral-50 flex justify-between items-start group hover:border-vira-primary-500 transition-all shadow-sm">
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
          {rules.length === 0 && (
             <div className="col-span-3 text-center py-8 text-vira-neutral-300 text-sm font-bold">
               No rules found. Add one above or connect your database!
             </div>
          )}
        </div>
      </div>
    </div>
  );
}