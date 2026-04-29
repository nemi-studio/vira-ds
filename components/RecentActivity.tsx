"use client";

import { useState, useEffect } from "react";
import { getRecentAuditLogs } from "@/app/actions/audit";

interface AuditLog {
  id: string;
  score: number;
  target: string;
  passed: number;
  failed: number;
  date: string;
}

export function RecentActivity({ userId }: { userId: string }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchLogs() {
      try {
        const data = await getRecentAuditLogs(userId);
        setLogs(data.slice(0, 5)); // Show only 5 most recent
      } catch (err) {
        console.error("Failed to fetch recent activity:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchLogs();
  }, [userId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="w-5 h-5 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
          No recent activity. Run your first audit in Vira Console!
        </p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-sm font-bold text-vira-neutral-500 dark:text-zinc-500 uppercase tracking-wider mb-4">
        Recent Activity
      </h2>
      <div className="space-y-3">
        {logs.map((log) => (
          <div
            key={log.id}
            className="flex items-center justify-between p-3 rounded-lg
              border border-vira-neutral-200 dark:border-white/5
              hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <div className="flex items-center gap-3 flex-1">
              <div className={`w-2 h-2 rounded-full ${
                log.score >= 80 ? "bg-green-500" :
                log.score >= 60 ? "bg-yellow-500" :
                "bg-red-500"
              }`} />
              <div className="flex-1">
                <p className="text-sm font-semibold text-black dark:text-white">
                  {log.target}
                </p>
                <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                  {log.passed} passed, {log.failed} failed • {log.date}
                </p>
              </div>
            </div>
            <div className={`text-sm font-bold ${
              log.score >= 80 ? "text-green-500" :
              log.score >= 60 ? "text-yellow-500" :
              "text-red-500"
            }`}>
              {log.score}%
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}