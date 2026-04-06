// app/dashboard/page.tsx
import { SystemPulse } from "@/components/SystemPulse";

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-v-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="border-b border-vira-neutral-100 pb-v-3">
        <h1 className="text-vira-h1 font-black tracking-tighter uppercase text-black">
          System Pulse
        </h1>
        <p className="text-vira-body-sm font-bold text-vira-neutral-400 uppercase tracking-widest mt-v-0.5">
          Design System Health & ROI Metrics
        </p>
      </div>

      {/* ROI Concept Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-v-4">
        <div className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm">
          <h3 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-300 mb-v-1">Drift Prevented</h3>
          <p className="text-vira-display-sm font-black tracking-tighter text-vira-primary-500">247</p>
          <p className="text-vira-label font-bold text-vira-neutral-400 mt-v-1">Violations caught this month</p>
        </div>
        <div className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm">
          <h3 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-300 mb-v-1">Dev Hours Saved</h3>
          <p className="text-vira-display-sm font-black tracking-tighter text-vira-neutral-500">~14 hrs</p>
          <p className="text-vira-label font-bold text-vira-neutral-400 mt-v-1">Via automated code fixes</p>
        </div>
        <div className="bg-white p-v-4 rounded-3xl border border-vira-neutral-100 shadow-sm">
          <h3 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-300 mb-v-1">System Health</h3>
          <p className="text-vira-display-sm font-black tracking-tighter text-vira-accent-500">92%</p>
          <p className="text-vira-label font-bold text-vira-neutral-400 mt-v-1">Up 8% from last week</p>
        </div>
      </div>

      {/* The Main Chart */}
      <div className="bg-white rounded-3xl border border-vira-neutral-100 shadow-sm p-4">
        <SystemPulse />
      </div>
    </div>
  );
}