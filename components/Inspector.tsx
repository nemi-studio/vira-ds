"use client";
import { useState } from "react";
import { auditCode } from "@/app/actions/audit";

export function Inspector() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any[]>([]);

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

      const [copied, setCopied] = useState(false);
  
    const handleCopy = (text: string) => {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000); // Reset after 2 seconds
    };

  return (
    <div className="mt-12 p-8 bg-black text-white rounded-3xl shadow-2xl">
      <h3 className="text-lg font-black uppercase tracking-tighter mb-4 text-gray-400">Live URL Inspector</h3>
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
          {loading ? "Scanning..." : "Inspect Site"}
        </button>
      </div>

      {results.length > 0 && (
        <div className="mt-8 grid gap-3">
          {results.map((res, i) => (
            <div 
              key={i} 
              className={`p-4 rounded-xl flex justify-between items-center border ${
                res.status === 'pass' 
                  ? 'bg-green-900/10 border-green-900/50 text-green-400' 
                  : 'bg-red-900/10 border-red-900/50 text-red-400'
              }`}
            >
              <div className="flex flex-col">
                <span className="text-[10px] font-black uppercase tracking-widest">{res.rule}</span>
                <span className="text-[10px] font-mono opacity-70">{res.detail}</span>
              </div>

              <div className="flex items-center gap-3">
                {res.status === "fail" && res.suggestion && (
                  <button 
                   onClick={() => handleCopy(res.suggestion)}
                    className="..."
                  >
                  {copied ? "✓ Copied!" : `Copy Fix: ${res.suggestion}`}
                  </button>
                )}
                <span className={`text-[9px] font-black uppercase px-2 py-1 rounded border ${
                  res.status === 'pass' ? 'border-green-500/50 text-green-500' : 'border-red-500/50 text-red-500'
                }`}>
                  {res.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}