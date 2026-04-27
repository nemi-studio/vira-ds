"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";

export default function AccountPage() {
  const searchParams = useSearchParams();
  const [figmaStatus, setFigmaStatus] = useState<{
    connected: boolean;
    email?: string;
    lastSynced?: string;
  }>({ connected: false });
  const [loading, setLoading] = useState(true);
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    checkFigmaStatus();
    
    // Show success message if just connected
    if (searchParams.get("figma") === "connected") {
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 5000);
    }
  }, [searchParams]);

  async function checkFigmaStatus() {
    try {
      const res = await fetch("/api/figma/status");
      const data = await res.json();
      setFigmaStatus(data);
    } catch (err) {
      console.error("Failed to check Figma status:", err);
    } finally {
      setLoading(false);
    }
  }

  async function connectFigma() {
    window.location.href = "/api/figma/auth";
  }

  async function disconnectFigma() {
    if (!confirm("Disconnect Figma? This will stop syncing design tokens.")) return;

    try {
      await fetch("/api/figma/disconnect", { method: "POST" });
      setFigmaStatus({ connected: false });
    } catch (err) {
      console.error("Failed to disconnect Figma:", err);
    }
  }

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <h1 className="text-h1 text-black dark:text-white mb-2">Account Settings</h1>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
            Manage your integrations
          </p>
        </div>

        {/* Success message */}
        {showSuccess && (
          <div className="bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 rounded-xl p-4">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-green-700 dark:text-green-400">
                Successfully connected to Figma!
              </span>
            </div>
          </div>
        )}

        {/* Figma Integration */}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white mb-1">
                Figma Integration
              </h2>
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                Sync design tokens from your Figma files
              </p>
            </div>
            <div className="shrink-0">
              <svg className="w-8 h-8" viewBox="0 0 38 57" fill="none">
                <path d="M19 28.5C19 23.2533 23.2533 19 28.5 19C33.7467 19 38 23.2533 38 28.5C38 33.7467 33.7467 38 28.5 38C23.2533 38 19 33.7467 19 28.5Z" fill="#1ABCFE"/>
                <path d="M0 47.5C0 42.2533 4.25329 38 9.5 38H19V47.5C19 52.7467 14.7467 57 9.5 57C4.25329 57 0 52.7467 0 47.5Z" fill="#0ACF83"/>
                <path d="M19 0V19H28.5C33.7467 19 38 14.7467 38 9.5C38 4.25329 33.7467 0 28.5 0H19Z" fill="#FF7262"/>
                <path d="M0 9.5C0 14.7467 4.25329 19 9.5 19H19V0H9.5C4.25329 0 0 4.25329 0 9.5Z" fill="#F24E1E"/>
                <path d="M0 28.5C0 33.7467 4.25329 38 9.5 38H19V19H9.5C4.25329 19 0 23.2533 0 28.5Z" fill="#A259FF"/>
              </svg>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 text-sm text-vira-neutral-500 dark:text-zinc-500">
              <div className="w-4 h-4 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
              Checking connection...
            </div>
          ) : figmaStatus.connected ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <span className="text-sm font-semibold text-black dark:text-white">
                  Connected to {figmaStatus.email}
                </span>
              </div>
              {figmaStatus.lastSynced && (
                <p className="text-xs text-vira-neutral-500 dark:text-zinc-500">
                  Last synced: {new Date(figmaStatus.lastSynced).toLocaleString()}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={disconnectFigma}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    border border-red-500 text-red-600 dark:text-red-400
                    hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                >
                  Disconnect
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={connectFigma}
              className="px-4 py-2 rounded-lg text-sm font-semibold
                bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
            >
              Connect Figma
            </button>
          )}
        </div>
      </div>
    </div>
  );
}