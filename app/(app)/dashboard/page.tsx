import { SystemPulse } from "@/components/SystemPulse";

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

      {/* Page header */}
      <div className="border-b border-vira-neutral-100 dark:border-white/5 pb-4">
        <h1 className="text-h1 text-black dark:text-white mb-1">
          System Pulse
        </h1>
        <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
          Design system health and ROI metrics
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            label: "Drift prevented",
            value: "—",
            sub: "Run your first audit to see metrics",
            color: "text-vira-primary-500",
          },
          {
            label: "Dev hours saved",
            value: "—",
            sub: "Via automated code fixes",
            color: "text-vira-neutral-700 dark:text-zinc-200",
          },
          {
            label: "System health",
            value: "—",
            sub: "Audit history needed",
            color: "text-vira-accent-500",
          },
        ].map(({ label, value, sub, color }) => (
          <div
            key={label}
            className="bg-white dark:bg-zinc-900 p-6 rounded-2xl
              border border-vira-neutral-100 dark:border-white/5 shadow-sm"
          >
            <h3 className="text-label text-vira-neutral-400 dark:text-zinc-500 mb-2">
              {label}
            </h3>
            <p className={`text-5xl font-bold tracking-tight mb-1 ${color}`}>
              {value}
            </p>
            <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
              {sub}
            </p>
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5 shadow-sm p-6">
        <SystemPulse />
      </div>

    </div>
  );
}