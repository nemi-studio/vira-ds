"use client";

import { useState, useRef } from "react";
import { createRule, createManyRules, deleteRule } from "@/app/actions/rules";

interface RuleType {
  _id: string;
  name: string;
  category: string;
  property: string;
  value: string;
}

interface DraftRule {
  name: string;
  category: string;
  property: string;
  value: string;
}

const CATEGORIES = ["Color", "Spacing", "Typography", "Asset", "General"];

const CATEGORY_STYLES: Record<string, string> = {
  Color:      "text-pink-400 bg-pink-500/10 border-pink-500/20",
  Spacing:    "text-blue-400 bg-blue-500/10 border-blue-500/20",
  Typography: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  Asset:      "text-purple-400 bg-purple-500/10 border-purple-500/20",
  General:    "text-zinc-400 bg-zinc-500/10 border-zinc-500/20",
};

// Smart token card — renders differently per category
function TokenCard({ rule, onDelete }: { rule: RuleType; onDelete: () => void }) {
  const isColor = rule.category === "Color" && /^#[0-9A-Fa-f]{3,6}$/.test(rule.value.trim());

  return (
    <div className="group relative bg-white dark:bg-zinc-900 border border-vira-neutral-100 dark:border-white/5
      rounded-2xl overflow-hidden hover:border-vira-primary-500/40 dark:hover:border-vira-primary-500/30
      transition-all duration-200 shadow-sm hover:shadow-md">

      {/* Color swatch strip */}
      {isColor && (
        <div className="h-1.5 w-full" style={{ backgroundColor: rule.value.trim() }} />
      )}

      <div className="p-4">
        {/* Category badge */}
        <div className="flex items-start justify-between mb-3">
          <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border ${CATEGORY_STYLES[rule.category] || CATEGORY_STYLES.General}`}>
            {rule.category}
          </span>
          <button
            onClick={onDelete}
            className="opacity-0 group-hover:opacity-100 transition-opacity text-zinc-400 hover:text-red-400 text-xs font-black uppercase tracking-widest"
          >
            ✕
          </button>
        </div>

        {/* Token name */}
        <h3 className="font-black text-sm text-black dark:text-white uppercase tracking-tight leading-tight mb-1">
          {rule.name}
        </h3>
        <p className="font-mono text-xs text-zinc-400 dark:text-zinc-500 mb-3">{rule.property}</p>

        {/* Value display */}
        <div className="flex items-center gap-2">
          {isColor && (
            <span
              className="w-5 h-5 rounded-full border-2 border-white dark:border-zinc-800 shadow-sm shrink-0"
              style={{ backgroundColor: rule.value.trim() }}
            />
          )}
          <span className="font-mono text-xs font-black text-vira-primary-500 bg-vira-primary-50 dark:bg-vira-primary-500/10 px-2 py-1 rounded-lg">
            {rule.value}
          </span>
        </div>
      </div>
    </div>
  );
}

// Multi-row draft table
function MultiRowPanel({ onCommit, onCancel }: { onCommit: (rules: DraftRule[]) => Promise<void>; onCancel: () => void }) {
  const [rows, setRows] = useState<DraftRule[]>([
    { name: "", category: "Color", property: "", value: "" },
  ]);
  const [saving, setSaving] = useState(false);

  function addRow() {
    setRows((r) => [...r, { name: "", category: "Color", property: "", value: "" }]);
  }

  function updateRow(i: number, field: keyof DraftRule, val: string) {
    setRows((r) => r.map((row, idx) => idx === i ? { ...row, [field]: val } : row));
  }

  function removeRow(i: number) {
    setRows((r) => r.filter((_, idx) => idx !== i));
  }

  async function handleCommit() {
    const valid = rows.filter((r) => r.name && r.property && r.value);
    if (!valid.length) return;
    setSaving(true);
    await onCommit(valid);
    setSaving(false);
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left">
              {["Component / Name", "Category", "CSS Property", "Token / Value", ""].map((h) => (
                <th key={h} className="pb-2 pr-3 font-black uppercase tracking-widest text-zinc-500 dark:text-zinc-600 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="space-y-1">
            {rows.map((row, i) => (
              <tr key={i}>
                {(["name", "property", "value"] as const).map((field) => (
                  <td key={field} className="pr-2 pb-2">
                    <input
                      value={row[field]}
                      onChange={(e) => updateRow(i, field, e.target.value)}
                      className="w-full bg-vira-bone dark:bg-zinc-800 border border-vira-neutral-100 dark:border-white/5
                        rounded-lg px-3 py-2 font-mono text-xs text-black dark:text-zinc-100
                        placeholder-zinc-400 dark:placeholder-zinc-600 outline-none
                        focus:border-vira-primary-500/50 transition-colors"
                      placeholder={field === "name" ? "Button Primary" : field === "property" ? "background-color" : "#10B981"}
                    />
                  </td>
                ))}
                <td className="pr-2 pb-2">
                  <select
                    value={row.category}
                    onChange={(e) => updateRow(i, "category", e.target.value)}
                    className="w-full bg-vira-bone dark:bg-zinc-800 border border-vira-neutral-100 dark:border-white/5
                      rounded-lg px-3 py-2 text-xs font-bold text-black dark:text-zinc-100
                      outline-none focus:border-vira-primary-500/50 transition-colors appearance-none"
                  >
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </td>
                <td className="pb-2">
                  <button onClick={() => removeRow(i)} className="text-zinc-400 hover:text-red-400 transition-colors font-black px-2">✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3">
        <button onClick={addRow} className="text-xs font-black uppercase tracking-widest text-vira-primary-500 hover:text-vira-primary-400 transition-colors">
          + Add Row
        </button>
        <span className="text-zinc-600 text-xs">{rows.filter(r => r.name && r.property && r.value).length} ready to commit</span>
      </div>
      <div className="flex gap-2 pt-2">
        <button onClick={onCancel} className="px-4 py-2 rounded-xl border border-vira-neutral-100 dark:border-white/5 text-xs font-black uppercase tracking-widest text-zinc-500 hover:text-zinc-300 transition-colors">
          Cancel
        </button>
        <button
          onClick={handleCommit}
          disabled={saving || !rows.some(r => r.name && r.property && r.value)}
          className="flex-1 px-4 py-2 rounded-xl bg-vira-primary-500 hover:bg-vira-primary-600
            disabled:opacity-30 text-white text-xs font-black uppercase tracking-widest transition-colors"
        >
          {saving ? "Committing..." : `Commit ${rows.filter(r => r.name && r.property && r.value).length} Rules`}
        </button>
      </div>
    </div>
  );
}

// JSON / CSV paste panel
function PastePanel({ onCommit, onCancel }: { onCommit: (rules: DraftRule[]) => Promise<void>; onCancel: () => void }) {
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<DraftRule[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function parse() {
    setError("");
    setPreview([]);
    try {
      const trimmed = raw.trim();

      // Try JSON array
      if (trimmed.startsWith("[")) {
        const parsed = JSON.parse(trimmed) as DraftRule[];
        if (!Array.isArray(parsed)) throw new Error("Expected a JSON array");
        setPreview(parsed.filter(r => r.name && r.property && r.value));
        return;
      }

      // Try CSV (name, category, property, value)
      const lines = trimmed.split("\n").filter(Boolean);
      const isHeader = lines[0].toLowerCase().includes("name");
      const rows = (isHeader ? lines.slice(1) : lines).map((line) => {
        const [name, category, property, value] = line.split(",").map(s => s.trim().replace(/^"|"$/g, ""));
        return { name, category: category || "General", property, value };
      }).filter(r => r.name && r.property && r.value);
      setPreview(rows);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function handleCommit() {
    if (!preview.length) return;
    setSaving(true);
    await onCommit(preview);
    setSaving(false);
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2 text-xs font-mono text-zinc-500 mb-1">
        <span>JSON: <code className="text-vira-primary-400">[{"{"}"name","category","property","value"{"}"}]</code></span>
        <span className="text-zinc-600">·</span>
        <span>CSV: <code className="text-vira-primary-400">name,category,property,value</code></span>
      </div>
      <textarea
        value={raw}
        onChange={(e) => { setRaw(e.target.value); setPreview([]); setError(""); }}
        placeholder={'[\n  { "name": "Brand Green", "category": "Color", "property": "background-color", "value": "#10B981" }\n]'}
        className="w-full h-40 bg-vira-bone dark:bg-zinc-800 border border-vira-neutral-100 dark:border-white/5
          rounded-xl p-3 font-mono text-xs text-black dark:text-zinc-200
          placeholder-zinc-400 dark:placeholder-zinc-600 outline-none
          focus:border-vira-primary-500/50 resize-none transition-colors"
      />
      {error && <p className="text-xs text-red-400 font-mono">⚠ {error}</p>}
      {preview.length > 0 && (
        <div className="bg-vira-primary-500/5 border border-vira-primary-500/20 rounded-xl p-3">
          <p className="text-xs font-black text-vira-primary-500 uppercase tracking-widest mb-2">
            {preview.length} rules parsed — ready to commit
          </p>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {preview.map((r, i) => (
              <p key={i} className="font-mono text-xs text-zinc-400">
                <span className="text-white">{r.name}</span> · {r.category} · <span className="text-vira-primary-400">{r.value}</span>
              </p>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <button onClick={onCancel} className="px-4 py-2 rounded-xl border border-vira-neutral-100 dark:border-white/5 text-xs font-black uppercase tracking-widest text-zinc-500 hover:text-zinc-300 transition-colors">
          Cancel
        </button>
        {preview.length === 0 ? (
          <button onClick={parse} disabled={!raw.trim()} className="flex-1 px-4 py-2 rounded-xl bg-zinc-700 hover:bg-zinc-600 disabled:opacity-30 text-white text-xs font-black uppercase tracking-widest transition-colors">
            Parse
          </button>
        ) : (
          <button onClick={handleCommit} disabled={saving} className="flex-1 px-4 py-2 rounded-xl bg-vira-primary-500 hover:bg-vira-primary-600 disabled:opacity-30 text-white text-xs font-black uppercase tracking-widest transition-colors">
            {saving ? "Committing..." : `Commit ${preview.length} Rules`}
          </button>
        )}
      </div>
    </div>
  );
}

// Figma tokens JSON importer
function FigmaPanel({ onCommit, onCancel }: { onCommit: (rules: DraftRule[]) => Promise<void>; onCancel: () => void }) {
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<DraftRule[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function parseFigmaTokens(obj: any, prefix = ""): DraftRule[] {
    const rules: DraftRule[] = [];
    for (const [key, val] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (val && typeof val === "object" && "value" in val) {
        const token = val as any;
        const type = token.type || "general";
        const category =
          type === "color" ? "Color" :
          type === "spacing" ? "Spacing" :
          type === "fontSizes" || type === "typography" ? "Typography" :
          "General";
        rules.push({ name: path, category, property: type, value: String(token.value) });
      } else if (typeof val === "object") {
        rules.push(...parseFigmaTokens(val, path));
      }
    }
    return rules;
  }

  function parse() {
    setError("");
    setPreview([]);
    try {
      const parsed = JSON.parse(raw.trim());
      const rules = parseFigmaTokens(parsed);
      if (!rules.length) throw new Error("No tokens found — check the format");
      setPreview(rules);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function handleCommit() {
    if (!preview.length) return;
    setSaving(true);
    await onCommit(preview);
    setSaving(false);
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-zinc-500 font-mono">
        Paste your <span className="text-vira-primary-400">tokens.json</span> from Figma Tokens, Style Dictionary, or W3C Design Tokens format.
      </p>
      <textarea
        value={raw}
        onChange={(e) => { setRaw(e.target.value); setPreview([]); setError(""); }}
        placeholder={'{\n  "colors": {\n    "brand": { "value": "#10B981", "type": "color" }\n  }\n}'}
        className="w-full h-44 bg-vira-bone dark:bg-zinc-800 border border-vira-neutral-100 dark:border-white/5
          rounded-xl p-3 font-mono text-xs text-black dark:text-zinc-200
          placeholder-zinc-400 dark:placeholder-zinc-600 outline-none
          focus:border-vira-primary-500/50 resize-none transition-colors"
      />
      {error && <p className="text-xs text-red-400 font-mono">⚠ {error}</p>}
      {preview.length > 0 && (
        <div className="bg-vira-primary-500/5 border border-vira-primary-500/20 rounded-xl p-3">
          <p className="text-xs font-black text-vira-primary-500 uppercase tracking-widest mb-2">
            {preview.length} tokens parsed
          </p>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {preview.map((r, i) => (
              <p key={i} className="font-mono text-xs text-zinc-400">
                <span className="text-white">{r.name}</span> · <span className="text-vira-primary-400">{r.value}</span>
              </p>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <button onClick={onCancel} className="px-4 py-2 rounded-xl border border-vira-neutral-100 dark:border-white/5 text-xs font-black uppercase tracking-widest text-zinc-500 hover:text-zinc-300 transition-colors">
          Cancel
        </button>
        {preview.length === 0 ? (
          <button onClick={parse} disabled={!raw.trim()} className="flex-1 px-4 py-2 rounded-xl bg-zinc-700 hover:bg-zinc-600 disabled:opacity-30 text-white text-xs font-black uppercase tracking-widest transition-colors">
            Parse Tokens
          </button>
        ) : (
          <button onClick={handleCommit} disabled={saving} className="flex-1 px-4 py-2 rounded-xl bg-vira-primary-500 hover:bg-vira-primary-600 disabled:opacity-30 text-white text-xs font-black uppercase tracking-widest transition-colors">
            {saving ? "Importing..." : `Import ${preview.length} Tokens`}
          </button>
        )}
      </div>
    </div>
  );
}

type ImportTab = "quick" | "multi" | "paste" | "figma";
type PageMode = "browse" | "import";

export function VaultClient({ rules: initialRules }: { rules: RuleType[] }) {
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<PageMode>("browse");
  const [importTab, setImportTab] = useState<ImportTab>("quick");
  const formRef = useRef<HTMLFormElement>(null);

  const filtered = initialRules.filter((r) => {
    const matchCat = filter === "All" || r.category === filter;
    const matchSearch = !search || [r.name, r.property, r.value, r.category]
      .some(s => s.toLowerCase().includes(search.toLowerCase()));
    return matchCat && matchSearch;
  });

  const categoryCounts = CATEGORIES.reduce((acc, cat) => {
    acc[cat] = initialRules.filter(r => r.category === cat).length;
    return acc;
  }, {} as Record<string, number>);

  async function handleBulkCommit(rules: DraftRule[]) {
    await createManyRules(rules);
    setMode("browse");
  }

  const IMPORT_TABS: { id: ImportTab; label: string }[] = [
    { id: "quick",  label: "Quick Add" },
    { id: "multi",  label: "Multi-Row" },
    { id: "paste",  label: "JSON / CSV" },
    { id: "figma",  label: "Figma Tokens" },
  ];

  return (
    <div className="flex flex-col gap-v-5 animate-in fade-in slide-in-from-bottom-2 duration-300">

      {/* ── Header ── */}
      <div className="flex items-end justify-between border-b border-vira-neutral-100 dark:border-white/5 pb-v-3">
        <div>
          <h1 className="text-vira-h1 font-black tracking-tighter uppercase text-black dark:text-white">
            Source
          </h1>
          <p className="text-vira-body-sm font-bold text-vira-neutral-400 dark:text-zinc-500 uppercase tracking-widest mt-v-0.5">
            Single source of design truth
          </p>
        </div>
        {/* Stats strip */}
        <div className="flex items-center gap-6 text-right">
          <div>
            <p className="text-2xl font-black tracking-tighter text-vira-primary-500 leading-none">
              {initialRules.length.toString().padStart(2, "0")}
            </p>
            <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mt-0.5">Total Rules</p>
          </div>
          <div>
            <p className="text-2xl font-black tracking-tighter text-black dark:text-white leading-none">
              {Object.values(categoryCounts).filter(Boolean).length}
            </p>
            <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mt-0.5">Categories</p>
          </div>
          <div className="flex gap-2 ml-2">
            <button
              onClick={() => setMode("browse")}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                mode === "browse"
                  ? "bg-black dark:bg-white text-white dark:text-black"
                  : "border border-vira-neutral-100 dark:border-white/10 text-zinc-500 hover:text-black dark:hover:text-white"
              }`}
            >
              Browse
            </button>
            <button
              onClick={() => setMode("import")}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                mode === "import"
                  ? "bg-vira-primary-500 text-white"
                  : "border border-vira-neutral-100 dark:border-white/10 text-zinc-500 hover:text-black dark:hover:text-white"
              }`}
            >
              + Import
            </button>
          </div>
        </div>
      </div>

      {mode === "browse" ? (
        <>
          {/* ── Search + filter ── */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 text-xs">⌕</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rules..."
                className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-vira-neutral-100 dark:border-white/5
                  bg-white dark:bg-zinc-900 text-sm text-black dark:text-zinc-100
                  placeholder-zinc-400 dark:placeholder-zinc-600 outline-none
                  focus:border-vira-primary-500/50 transition-colors"
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {["All", ...CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${
                    filter === cat
                      ? "bg-vira-primary-500 text-white"
                      : "border border-vira-neutral-100 dark:border-white/5 text-zinc-500 dark:text-zinc-400 hover:text-black dark:hover:text-white"
                  }`}
                >
                  {cat}
                  {cat !== "All" && categoryCounts[cat] > 0 && (
                    <span className="ml-1.5 opacity-60">{categoryCounts[cat]}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* ── Token grid ── */}
          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filtered.map((rule) => (
                <TokenCard
                  key={rule._id}
                  rule={rule}
                  onDelete={() => deleteRule(rule._id)}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <p className="text-4xl mb-4 opacity-20">⬡</p>
              <p className="font-black uppercase tracking-widest text-xs text-zinc-400">
                {search ? "No rules match your search" : "No rules yet — import some above"}
              </p>
            </div>
          )}
        </>
      ) : (
        /* ── Import panel ── */
        <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-vira-neutral-100 dark:border-white/5 shadow-sm overflow-hidden">
          {/* Import tab bar */}
          <div className="flex border-b border-vira-neutral-100 dark:border-white/5">
            {IMPORT_TABS.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setImportTab(id)}
                className={`flex-1 px-4 py-3.5 text-xs font-black uppercase tracking-widest transition-all border-b-2 ${
                  importTab === id
                    ? "border-vira-primary-500 text-vira-primary-500"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-6">
            {importTab === "quick" && (
              <form
                ref={formRef}
                action={async (formData: FormData) => {
                  await createRule(formData);
                  formRef.current?.reset();
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    { name: "name",     label: "Component",   placeholder: "e.g. Primary Button",   mono: false },
                    { name: "property", label: "CSS Property", placeholder: "e.g. background-color", mono: true  },
                    { name: "value",    label: "Token / Value", placeholder: "e.g. #10B981",          mono: true  },
                  ].map(({ name, label, placeholder, mono }) => (
                    <div key={name} className="space-y-1.5">
                      <label className="text-xs font-black uppercase tracking-widest text-zinc-400">{label}</label>
                      <input
                        name={name}
                        placeholder={placeholder}
                        required
                        className={`w-full px-3 py-2.5 rounded-xl border border-vira-neutral-100 dark:border-white/5
                          bg-vira-bone dark:bg-zinc-800 text-sm text-black dark:text-zinc-100
                          placeholder-zinc-400 dark:placeholder-zinc-600 outline-none
                          focus:border-vira-primary-500/50 transition-colors ${mono ? "font-mono" : ""}`}
                      />
                    </div>
                  ))}
                  <div className="space-y-1.5">
                    <label className="text-xs font-black uppercase tracking-widest text-zinc-400">Category</label>
                    <select
                      name="category"
                      className="w-full px-3 py-2.5 rounded-xl border border-vira-neutral-100 dark:border-white/5
                        bg-vira-bone dark:bg-zinc-800 text-sm text-black dark:text-zinc-100 font-bold
                        outline-none focus:border-vira-primary-500/50 appearance-none transition-colors"
                    >
                      {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-3 rounded-2xl bg-vira-primary-500 hover:bg-vira-primary-600
                    text-white text-xs font-black uppercase tracking-widest transition-colors"
                >
                  Commit Rule
                </button>
              </form>
            )}

            {importTab === "multi" && (
              <MultiRowPanel
                onCommit={handleBulkCommit}
                onCancel={() => setMode("browse")}
              />
            )}

            {importTab === "paste" && (
              <PastePanel
                onCommit={handleBulkCommit}
                onCancel={() => setMode("browse")}
              />
            )}

            {importTab === "figma" && (
              <FigmaPanel
                onCommit={handleBulkCommit}
                onCancel={() => setMode("browse")}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}