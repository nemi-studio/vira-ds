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

  return (
    <main className="p-8 max-w-4xl mx-auto bg-white min-h-screen text-black">
      {/* 1. Header Section */}
      <header className="flex justify-between items-center mb-16">
        <h1 className="text-2xl font-black tracking-tighter text-black uppercase">Vira Dashboard</h1>
        <button
          onClick={() => signOut()}
          className="text-xs font-black text-gray-400 hover:text-red-500 uppercase tracking-widest transition"
        >
          Sign Out ({session?.user?.name})
        </button>
      </header>

      {/* 2. System Health & Input Form */}
      <section className="mb-12">
        <div className="flex flex-col md:flex-row gap-8 items-start">
          <div className="md:w-1/3">
            <h2 className="text-sm font-black uppercase tracking-widest text-gray-400 mb-2 font-mono">System Health</h2>
            <p className="text-5xl font-black tracking-tighter mb-4">{rules.length}</p>

            <div className="flex h-1.5 w-full bg-gray-100 rounded-full overflow-hidden mt-4">
              {["Color", "Spacing", "Typography", "Asset"].map((cat) => {
                const count = rules.filter(r => r.category === cat).length;
                const width = rules.length > 0 ? (count / rules.length) * 100 : 0;

                // Map categories to colors
                const colors: any = {
                  Color: "bg-blue-500",
                  Spacing: "bg-green-500",
                  Typography: "bg-purple-500",
                  Asset: "bg-orange-500"
                };

                return (
                  <div
                    key={cat}
                    style={{ width: `${width}%` }}
                    className={`${colors[cat] || "bg-gray-300"} transition-all duration-500`}
                    title={`${cat}: ${count} rules`}
                  />
                );
              })}
            </div>

            <div className="space-y-1">
              {["Color", "Spacing", "Typography"].map((cat) => {
                const count = rules.filter(r => r.category === cat).length;
                return (
                  <div key={cat} className="flex justify-between items-center pr-8">
                    <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">{cat}</span>
                    <span className="text-[10px] font-mono font-black">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <form
            ref={formRef}
            action={async (formData: FormData) => {
              await createRule(formData);
              formRef.current?.reset();
            }}
            className="md:w-2/3 grid grid-cols-2 gap-3 bg-gray-50 p-6 rounded-2xl border border-gray-100 shadow-sm"
          >
            {/* The autoFocus input */}
            <input
              name="name"
              autoFocus
              placeholder="Component Name"
              className="p-3 rounded-lg border border-gray-200 outline-none focus:border-black transition text-sm bg-white"
              required
            />

            <select name="category" className="p-3 rounded-lg border border-gray-200 outline-none focus:border-black transition text-sm bg-white cursor-pointer font-bold">
              <option value="General">General</option>
              <option value="Color">Color</option>
              <option value="Spacing">Spacing</option>
              <option value="Typography">Typography</option>
              <option value="Asset">Asset (Logo/Icons)</option>
            </select>

            <input name="property" placeholder="CSS Property" className="p-3 rounded-lg border border-gray-200 outline-none focus:border-black transition text-sm bg-white font-mono" required />
            <input name="value" placeholder="Required Value" className="p-3 rounded-lg border border-gray-200 outline-none focus:border-black transition text-sm bg-white font-mono" required />

            <button type="submit" className="col-span-2 bg-black text-white p-4 rounded-xl font-bold hover:bg-gray-800 transition text-sm shadow-md active:scale-95 uppercase tracking-widest">
              Add To Design System
            </button>
          </form>
        </div>
      </section>

      {/* 3. The Live URL Inspector */}
      <section className="mb-16">
        <Inspector />
      </section>

      {/* 4. Rules List Section with Filter */}
      <div className="mb-20">
        <div className="flex justify-between items-center mb-6 border-b border-gray-50 pb-4">
          <div className="flex items-center gap-6">
            <h2 className="text-sm font-black uppercase tracking-[0.2em] text-gray-400">
              Active Truths
            </h2>
            <div className="flex gap-2">
              {["All", "Color", "Spacing", "Typography"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFilter(cat)}
                  className={`text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full transition ${filter === cat ? "bg-black text-white" : "bg-gray-100 text-gray-400 hover:text-black"
                    }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => navigator.clipboard.writeText(JSON.stringify(rules, null, 2))}
            className="text-[9px] font-black text-gray-300 hover:text-black transition uppercase tracking-widest border border-gray-100 px-3 py-1 rounded-full"
          >
            Copy System JSON
          </button>
          <button
            onClick={async () => {
              if (confirm("DANGER: This will wipe your entire design system. Continue?")) {
                // Create a quick 'deleteAllRules' action or just loop deleteRule
                alert("Functionality ready to be wired!");
              }
            }}
            className="text-[9px] font-black text-red-300 hover:text-red-600 transition uppercase tracking-widest ml-4"
          >
            Wipe System
          </button>
        </div>


        <div className="grid grid-cols-1 gap-4">
          {rules.length > 0 ? (
            rules
              .filter(r => filter === "All" || r.category === filter)
              .map((rule) => (
                <div
                  key={rule._id.toString()}
                  className="group flex justify-between items-center p-6 bg-white border border-gray-100 rounded-2xl shadow-sm hover:border-black transition cursor-default"
                >
                  <div className="flex items-center gap-8 text-left">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
                          {rule.name}
                        </span>
                        <span className="text-[8px] px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full font-bold uppercase tracking-widest">
                          {rule.category || "General"}
                        </span>
                        {mounted && rule.updatedAt && (
                          <span className="text-[8px] text-gray-300 font-medium italic">
                            • {new Date(rule.updatedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-lg font-black text-black tracking-tight uppercase">
                        {rule.property}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    <div className="bg-gray-100 px-4 py-2 rounded-lg font-mono font-bold text-sm border border-gray-200">
                      {rule.value}
                    </div>
                    <button
                      onClick={async () => {
                        if (confirm("Delete this spec?")) {
                          await deleteRule(rule._id);
                        }
                      }}
                      className="opacity-0 group-hover:opacity-100 text-[10px] font-black text-red-400 hover:text-red-600 uppercase tracking-[0.2em] transition-all duration-200 pr-2"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
          ) : (
            <div className="py-12 border-2 border-dashed border-gray-100 rounded-3xl text-center">
              <p className="text-gray-300 italic text-sm font-medium">No specs found. Add your first truth above.</p>
            </div>
          )}
        </div>
      </div>

      <Auditor />
    </main>
  );
}