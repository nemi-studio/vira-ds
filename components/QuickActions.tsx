"use client";

import Link from "next/link";

interface QuickActionsProps {
  stats: {
    totalRules: number;
    totalAssets: number;
    totalAudits: number;
  };
}

export function QuickActions({ stats }: QuickActionsProps) {
  const actions = [
    {
      label: "Run Audit",
      href: "/sandbox",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
      ),
      color: "bg-vira-primary-500",
      enabled: stats.totalRules > 0,
      disabledMessage: "Add rules first",
    },
    {
      label: "Add Rules",
      href: "/source",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
      ),
      color: "bg-blue-500",
      enabled: true,
    },
    {
      label: "Upload Assets",
      href: "/assets",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      color: "bg-purple-500",
      enabled: true,
    },
    {
      label: "View History",
      href: "/history",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      color: "bg-green-500",
      enabled: stats.totalAudits > 0,
      disabledMessage: "Run an audit first",
    },
  ];

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-bold text-vira-neutral-500 dark:text-zinc-500 uppercase tracking-wider mb-4">
        Quick Actions
      </h2>
      {actions.map((action) => (
        <Link
          key={action.label}
          href={action.href}
          className={`flex items-center gap-3 p-4 rounded-xl border transition-all ${
            action.enabled
              ? "border-vira-neutral-200 dark:border-white/10 hover:border-vira-primary-500/50 hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 cursor-pointer"
              : "border-vira-neutral-100 dark:border-white/5 opacity-50 cursor-not-allowed"
          }`}
          onClick={(e) => {
            if (!action.enabled) {
              e.preventDefault();
              alert(action.disabledMessage || "This action is not available yet");
            }
          }}
        >
          <div className={`w-10 h-10 rounded-lg ${action.color} flex items-center justify-center text-white shrink-0`}>
            {action.icon}
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-black dark:text-white">
              {action.label}
            </p>
            {!action.enabled && action.disabledMessage && (
              <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                {action.disabledMessage}
              </p>
            )}
          </div>
          {action.enabled && (
            <svg className="w-5 h-5 text-vira-neutral-400 dark:text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          )}
        </Link>
      ))}
    </div>
  );
}