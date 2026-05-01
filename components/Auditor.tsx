"use client";
import { useState } from "react";
import { auditCode } from "@/app/actions/audit";

export function Auditor() {
  const [input, setInput] = useState("");
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleAudit = async () => {
    setLoading(true);
    try {
      const report = await auditCode(input, "");
      setResults(report);
    } catch (err) {
      console.error("Audit failed", err);
    }
    setLoading(false);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    // 1. Removed <section>, mt-20, and the "The Vira Sandbox" <h2>
    // 2. Added h-full and flex-col so it stretches with the Inspector
    <div className="flex flex-col h-full w-full">
      
      {/* Input Area */}
      <div className="flex flex-col gap-v-1.5 flex-grow">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="// Paste your CSS or Tailwind classes here..."
          className="w-full h-32 p-v-1.5 bg-white rounded-xl border border-vira-neutral-50 text-vira-neutral-500 font-mono text-vira-body-md focus:border-vira-primary-500 focus:ring-2 focus:ring-vira-primary-100 outline-none transition-all resize-none custom-scrollbar"
        />
        <button
          onClick={handleAudit}
          disabled={loading}
          className="w-full bg-vira-neutral-500 text-white p-v-1.5 rounded-xl font-black uppercase text-vira-body-sm tracking-widest hover:bg-vira-primary-500 transition-all disabled:opacity-50 active:scale-95"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-v-1">
              <span className="w-v-1 h-v-1 bg-white rounded-full animate-ping"></span>
              Scanning Code...
            </span>
          ) : (
            "Run Code Audit"
          )}
        </button>
      </div>

      {/* --- COMPLIANCE DASHBOARD SECTION --- */}
      {results && (
        <div className="mt-v-3 pt-v-3 border-t border-vira-neutral-100 flex flex-col">
          
          <div className="flex items-end gap-v-2 mb-v-2">
            <div className="text-vira-display-md font-black tracking-tighter leading-none text-vira-neutral-500">
              {results.score}%
            </div>
            <div className="flex flex-col pb-v-0.5">
              <span className="text-vira-label font-black uppercase tracking-widest text-vira-neutral-300">
                Code Compliance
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

          <div className="grid gap-v-1.5 overflow-y-auto max-h-[200px] pr-v-1 custom-scrollbar">
            {results.results.map((res: any, i: number) => (
              <div 
                key={i} 
                className={`p-v-1.5 rounded-xl flex justify-between items-center border ${
                  res.status === "pass" 
                    ? "bg-vira-primary-50 border-vira-primary-200 text-vira-primary-800" 
                    : "bg-vira-accent-50 border-vira-accent-200 text-vira-accent-800"
                }`}
              >
                <div className="flex flex-col text-left">
                  <span className="text-vira-label font-black uppercase tracking-widest">{res.rule}</span>
                  <span className="text-vira-code font-mono opacity-70 mt-v-0.25">{res.detail}</span>
                </div>
                
                <div className="flex items-center gap-v-1">
                  {res.status === "fail" && res.suggestion && (
                    <button 
                      onClick={() => handleCopy(res.suggestion)}
                      className="px-v-1.5 py-v-0.5 bg-vira-accent-500 text-white text-vira-label font-black uppercase rounded-lg hover:bg-vira-accent-400 transition-all active:scale-95"
                    >
                      {copied ? "✓ Copied" : `Fix`}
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