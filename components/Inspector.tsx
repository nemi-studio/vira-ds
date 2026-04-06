"use client";

import { useState } from "react";
import { auditCode } from "@/app/actions/audit";

export function Inspector() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<any>(null);
  
  // Track WHICH item was copied by index, not just a global boolean
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const handleInspect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!url.trim()) return; // Guard against empty submits

    setLoading(true);
    setError(null);
    setResults(null);

    try {
      const res = await fetch("/api/inspect", {
        method: "POST",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      
      if (!res.ok) throw new Error("Failed to fetch URL. Check CORS or URL validity.");
      
      const data = await res.json();

      if (data.html) {
        const auditResults = await auditCode(data.html, url);
        setResults(auditResults);
      } else {
        throw new Error("No HTML returned from target URL.");
      }
    } catch (err: any) {
      console.error("Inspection failed:", err);
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="flex flex-col h-full w-full">
      
      {/* Changed to a form so the 'Enter' key works */}
      <form onSubmit={handleInspect} className="flex gap-v-1.5 relative">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://staging-site.com"
          required
          className="flex-1 p-v-1.5 bg-white rounded-xl border border-vira-neutral-50 text-vira-body-md focus:border-vira-primary-500 focus:ring-2 focus:ring-vira-primary-100 outline-none transition-all text-vira-neutral-500"
        />
        <button
          type="submit"
          disabled={loading || !url.trim()}
          className="bg-vira-neutral-500 text-white px-v-3 py-v-1.5 rounded-xl font-black uppercase text-vira-body-sm tracking-widest hover:bg-vira-primary-500 transition-all disabled:opacity-50 active:scale-95 whitespace-nowrap min-w-[120px] flex justify-center"
        >
          {loading ? (
            <span className="flex items-center gap-v-1">
              <span className="w-v-1 h-v-1 bg-white rounded-full animate-ping"></span>
              Crawling
            </span>
          ) : (
            "Inspect"
          )}
        </button>
      </form>

      {/* Error State */}
      {error && (
        <div className="mt-v-2 p-v-1.5 bg-vira-accent-50 border border-vira-accent-200 text-vira-accent-800 rounded-xl text-vira-body-sm font-bold">
          ⚠️ {error}
        </div>
      )}

      {/* --- COMPLIANCE DASHBOARD SECTION --- */}
      {results && (
        <div className="mt-v-3 pt-v-3 border-t border-vira-neutral-100 flex-grow flex flex-col">
          
          <div className="flex items-end gap-v-2 mb-v-2">
            <div className="text-vira-display-md font-black tracking-tighter leading-none text-vira-neutral-500">
              {results.score}%
            </div>
            <div className="flex flex-col pb-v-0.5">
              <span className="text-vira-label font-black uppercase tracking-widest text-vira-neutral-300">
                Compliance
              </span>
              <span className="text-vira-body-sm font-bold text-vira-primary-600">
                {results.passed} Passed / {results.failed} Failed
              </span>
            </div>
          </div>

          <div className="w-full h-v-1 bg-vira-neutral-100 rounded-full overflow-hidden mb-v-3">
            <div
              className="h-full bg-vira-primary-500 transition-all duration-1000 ease-out"
              style={{ width: `${results.score}%` }}
            />
          </div>

          {/* --- INDIVIDUAL RULES LIST --- */}
          <div className="grid gap-v-1.5 overflow-y-auto max-h-[200px] pr-v-1 custom-scrollbar">
            {results.results.map((res: any, i: number) => (
              <div
                key={i}
                className={`p-v-1.5 rounded-xl flex justify-between items-center border ${
                  res.status === 'pass'
                    ? 'bg-vira-primary-50 border-vira-primary-200 text-vira-primary-800'
                    : 'bg-vira-accent-50 border-vira-accent-200 text-vira-accent-800'
                }`}
              >
                <div className="flex flex-col text-left">
                  <span className="text-vira-label font-black uppercase tracking-widest">{res.rule}</span>
                  <span className="text-vira-code font-mono opacity-70 mt-v-0.25">{res.detail}</span>
                </div>

                <div className="flex items-center gap-v-1">
                  {res.status === "fail" && res.suggestion && (
                    <button
                      onClick={() => handleCopy(res.suggestion, i)}
                      className="px-v-1.5 py-v-0.25 bg-vira-accent-500 text-white text-vira-label font-black uppercase rounded-lg hover:bg-vira-accent-400 transition-all active:scale-95"
                    >
                      {copiedIndex === i ? "✓ Copied" : `Fix`}
                    </button>
                  )}
                  <span className={`text-vira-label font-black uppercase px-v-1 py-v-0.25 rounded border ${
                    res.status === 'pass' 
                      ? 'border-vira-primary-400 text-vira-primary-600' 
                      : 'border-vira-accent-400 text-vira-accent-600'
                  }`}>
                    {res.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}