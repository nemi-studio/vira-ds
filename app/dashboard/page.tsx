import { SystemPulse } from "@/components/SystemPulse";

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-v-6 animate-in fade-in slide-in-from-bottom-2 duration-300">

      <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-v-3">
        <h1 className="text-vira-h1 font-black tracking-tighter uppercase text-black dark:text-white">
          System Pulse
        </h1>
        <p className="text-vira-body-sm font-bold text-vira-neutral-400 dark:text-zinc-500 uppercase tracking-widest mt-v-0.5">
          Design System Health & ROI Metrics
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-v-4">
        {[
          {
            label: "Drift Prevented",
            value: "247",
            sub: "Violations caught this month",
            color: "text-vira-primary-500",
          },
          {
            label: "Dev Hours Saved",
            value: "~14 hrs",
            sub: "Via automated code fixes",
            color: "text-vira-neutral-700 dark:text-zinc-200",
          },
          {
            label: "System Health",
            value: "92%",
            sub: "Up 8% from last week",
            color: "text-vira-accent-500",
          },
        ].map(({ label, value, sub, color }) => (
          <div
            key={label}
            className="bg-white dark:bg-zinc-900 p-v-4 rounded-3xl
              border border-vira-neutral-100 dark:border-white/5 shadow-sm"
          >
            <h3 className="text-vira-body-sm font-black uppercase tracking-[0.2em] text-vira-neutral-300 dark:text-zinc-500 mb-v-1">
              {label}
            </h3>
            <p className={`text-vira-display-sm font-black tracking-tighter ${color}`}>
              {value}
            </p>
            <p className="text-vira-label font-bold text-vira-neutral-400 dark:text-zinc-500 mt-v-1">
              {sub}
            </p>
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-vira-neutral-100 dark:border-white/5 shadow-sm p-6">
        <SystemPulse />
      </div>

    </div>
  );
}