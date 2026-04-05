"use client";

import { useEffect, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { getAuditHistory } from "@/app/actions/audit";

export function SystemPulse() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      const history = await getAuditHistory();
      setData(history);
      setLoading(false);
    }
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="w-full h-64 bg-vira-bone rounded-3xl border border-vira-neutral-50 flex items-center justify-center animate-pulse">
        <span className="text-vira-body-sm font-bold text-vira-neutral-300 uppercase tracking-widest">Loading Pulse...</span>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="w-full h-64 bg-vira-bone rounded-3xl border border-vira-neutral-50 flex items-center justify-center">
        <span className="text-vira-body-sm font-bold text-vira-neutral-300 uppercase tracking-widest">Run an audit to generate System Pulse</span>
      </div>
    );
  }

  // Custom premium tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-white p-v-1.5 rounded-xl border border-vira-neutral-50 shadow-lg">
          <p className="text-vira-label font-black text-vira-neutral-400 uppercase tracking-widest mb-v-0.5">{data.date}</p>
          <p className="text-vira-body-sm font-bold text-vira-neutral-300 mb-v-1">Target: <span className="text-vira-neutral-500">{data.target}</span></p>
          <div className="flex items-center gap-v-2">
            <span className="text-vira-display-sm font-black tracking-tighter text-vira-primary-500">{data.score}%</span>
            <div className="flex flex-col">
              <span className="text-vira-label font-bold text-vira-primary-500">{data.passed} Pass</span>
              <span className="text-vira-label font-bold text-vira-accent-500">{data.failed} Fail</span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm w-full">
      <div className="mb-v-4 pb-v-3 border-b border-vira-neutral-50 flex justify-between items-end">
        <div>
          <h2 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-200 mb-v-0.5">System Pulse</h2>
          <p className="text-vira-body-md font-bold text-vira-neutral-400">Historical Compliance Trend</p>
        </div>
        <div className="text-right">
          <p className="text-vira-display-sm font-black tracking-tighter leading-none text-vira-neutral-500">
            {data[data.length - 1]?.score}%
          </p>
          <p className="text-vira-label font-black uppercase tracking-widest text-vira-primary-500 mt-v-0.5">Current Score</p>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#74C69D" stopOpacity={0.3} /> {/* Matches vira-primary-500 */}
                <stop offset="95%" stopColor="#74C69D" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
            <XAxis 
              dataKey="date" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fontSize: 10, fill: '#a3a3a3', fontWeight: 800, textAnchor: 'middle' }}
              dy={10}
            />
            <YAxis 
              domain={[0, 100]} 
              axisLine={false} 
              tickLine={false} 
              tick={{ fontSize: 10, fill: '#a3a3a3', fontWeight: 800 }} 
            />
            <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#f0f0f0', strokeWidth: 2 }} />
            <Area 
              type="monotone" 
              dataKey="score" 
              stroke="#74C69D" 
              strokeWidth={4}
              fillOpacity={1} 
              fill="url(#colorScore)" 
              activeDot={{ r: 6, fill: "#fff", stroke: "#74C69D", strokeWidth: 3 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}