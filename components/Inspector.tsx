"use client";
import { useState } from "react";
import { auditCode } from "@/app/actions/audit";

export function Inspector() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  const handleInspect = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/inspect", {
        method: "POST",
        body: JSON.stringify({ url }),
      });
      const data = await res.json();

      if (data.html) {
        const auditResults = await auditCode(data.html);
        setResults(auditResults);
      }
    } catch (err) {
      console.error("Inspection failed");
    }
    setLoading(false);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mt-12 p-8 bg-black text-white rounded-3xl shadow-2xl">
      <h3 className="text-lg font-black uppercase tracking-tighter mb-4 text-gray-400 text-left">Live URL Inspector</h3>
      <div className="flex gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://your-staging-site.com"
          className="flex-1 p-4 bg-gray-900 rounded-xl border border-gray-800 text-sm focus:border-blue-500 outline-none transition text-white"
        />
        <button
          onClick={handleInspect}
          disabled={loading}
          className="bg-white text-black px-8 py-4 rounded-xl font-black uppercase text-xs hover:bg-gray-200 transition disabled:opacity-50 active:scale-95"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 bg-black rounded-full animate-ping"></span>
              Vira is Crawling...
            </span>
          ) : (
            "Inspect Site"
          )}
        </button>
      </div>

      {/* --- COMPLIANCE DASHBOARD SECTION --- */}
      {results && (
        <div className="mt-12 border-t border-gray-800 pt-8">
          <div className="flex items-end gap-4 mb-6">
            <div className="text-6xl font-black tracking-tighter leading-none text-white">
              {results.score}%
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">
                URL Compliance
              </span>
              <span className="text-xs font-bold text-green-400">
                {results.passed} Passed / {results.failed} Failed
              </span>
            </div>
          </div>

          <div className="w-full h-2 bg-gray-900 rounded-full overflow-hidden mb-12">
            <div
              className="h-full bg-white transition-all duration-1000 ease-out"
              style={{ width: `${results.score}%` }}
            />
          </div>

          {/* --- INDIVIDUAL RULES LIST --- */}
          <div className="grid gap-3">
            {results.results.map((res: any, i: number) => (
              <div
                key={i}
                className={`p-4 rounded-xl flex justify-between items-center border ${res.status === 'pass'
                    ? 'bg-green-900/10 border-green-900/50 text-green-400'
                    : 'bg-red-900/10 border-red-900/50 text-red-400'
                  }`}
              >
                <div className="flex flex-col text-left">
                  <span className="text-[10px] font-black uppercase tracking-widest">{res.rule}</span>
                  <span className="text-[10px] font-mono opacity-70">{res.detail}</span>
                </div>

                <div className="flex items-center gap-3">
                  {res.status === "fail" && res.suggestion && (
                    <button
                      onClick={() => handleCopy(res.suggestion)}
                      className="px-3 py-1 bg-red-500 text-white text-[9px] font-black uppercase rounded hover:bg-red-400 transition"
                    >
                      {copied ? "✓ Copied" : `Fix: ${res.suggestion}`}
                    </button>
                  )}
                  <span className={`text-[9px] font-black uppercase px-2 py-1 rounded border ${res.status === 'pass' ? 'border-green-500/50 text-green-500' : 'border-red-500/50 text-red-500'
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