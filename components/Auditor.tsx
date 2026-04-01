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
      const report = await auditCode(input);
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
    <section className="mt-20 border-t border-gray-100 pt-12 pb-20">
      <h2 className="text-sm font-black uppercase tracking-[0.3em] text-gray-400 mb-8 text-center">
        The Vira Sandbox
      </h2>
      
      <div className="bg-black rounded-3xl p-8 shadow-2xl">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="// Paste your CSS or Tailwind classes here..."
          className="w-full h-40 bg-transparent text-green-400 font-mono text-sm outline-none resize-none mb-4"
        />
        <button
          onClick={handleAudit}
          disabled={loading}
          className="w-full bg-white text-black py-4 rounded-xl font-bold hover:bg-gray-200 transition active:scale-[0.98]"
        >
          {loading ? "Vira is scanning..." : "Run System Audit"}
        </button>
      </div>

      {results && (
        <div className="mt-12">
          <div className="flex items-end gap-4 mb-6">
            <div className="text-6xl font-black tracking-tighter leading-none text-black">
              {results.score}%
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
                System Compliance
              </span>
              <span className="text-xs font-bold text-green-600">
                {results.passed} Passed / {results.failed} Failed
              </span>
            </div>
          </div>
          
          <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden mb-12">
            <div 
              className="h-full bg-black transition-all duration-1000 ease-out"
              style={{ width: `${results.score}%` }}
            />
          </div>

          <div className="space-y-3">
            {results.results.map((res: any, i: number) => (
              <div 
                key={i} 
                className={`p-4 rounded-xl border flex justify-between items-center ${
                  res.status === "pass" 
                    ? "bg-green-50 border-green-100 text-green-700" 
                    : "bg-red-50 border-red-100 text-red-700"
                }`}
              >
                <div className="flex flex-col">
                  <span className="font-bold text-xs uppercase tracking-tight">{res.rule}</span>
                  <span className="text-[10px] opacity-80">{res.detail}</span>
                </div>
                
                <div className="flex items-center gap-3">
                  {res.status === "fail" && res.suggestion && (
                    <button 
                      onClick={() => handleCopy(res.suggestion)}
                      className="px-3 py-1 bg-red-500 text-white text-[9px] font-black uppercase rounded hover:bg-red-600 transition shadow-sm"
                    >
                      {copied ? "✓ Copied" : `Fix: ${res.suggestion}`}
                    </button>
                  )}
                  <span className={`text-[10px] font-black uppercase px-2 py-1 rounded ${
                    res.status === 'pass' ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800'
                  }`}>
                    {res.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}