import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { ThemeProvider } from "next-themes";
import { ThemeToggle } from "@/components/ThemeToggle";
import SidebarNav from "@/components/SidebarNav";
import UserButton from "@/components/UserButton";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vira | Design System Authority",
  description: "Design governance, enforced.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning>
        <body className="antialiased">
          <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
            <div className="flex h-screen overflow-hidden bg-vira-neutral-50 dark:bg-zinc-950 text-black dark:text-zinc-100">

              {/* Sidebar */}
              <aside className="w-[220px] shrink-0 flex flex-col h-full
                bg-white dark:bg-zinc-900
                border-r border-vira-neutral-100 dark:border-white/5">

                <div className="px-6 pt-7 pb-5 border-b border-vira-neutral-100 dark:border-white/5">
                  <p className="text-vira-h3 font-black tracking-tight text-black dark:text-white">
                    VIRA.
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-vira-neutral-400 dark:text-zinc-500 mt-0.5">
                    Design System Authority
                  </p>
                </div>

                <nav className="flex-1 px-3 py-4">
                  <SidebarNav />
                </nav>

                <div className="px-3 pb-4 space-y-1 border-t border-vira-neutral-100 dark:border-white/5 pt-3">
                  <ThemeToggle />
                  <UserButton />
                </div>
              </aside>

              {/* Main */}
              <main className="flex-1 overflow-y-auto">
                <div className="p-8 h-full">
                  {children}
                </div>
              </main>

            </div>
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  );
};

import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { ThemeToggle } from "@/components/ThemeToggle";
import SidebarNav from "@/components/Sidebar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vira | Design System Authority",
  description: "Design governance, enforced.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          <div className="flex h-screen overflow-hidden bg-vira-neutral-50 dark:bg-zinc-950 text-black dark:text-zinc-100">

            {/* ── Sidebar ── */}
            <aside className="w-[220px] shrink-0 flex flex-col h-full
              bg-white dark:bg-zinc-900
              border-r border-vira-neutral-100 dark:border-white/5">

              {/* Wordmark */}
              <div className="px-6 pt-7 pb-5 border-b border-vira-neutral-100 dark:border-white/5">
                <p className="text-vira-h3 font-black tracking-tight text-black dark:text-white">
                  VIRA.
                </p>
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-vira-neutral-400 dark:text-zinc-500 mt-0.5">
                  Design System Authority
                </p>
              </div>

              {/* Nav */}
              <nav className="flex-1 px-3 py-4">
                <SidebarNav />
              </nav>

              {/* Bottom */}
              <div className="px-3 pb-4 space-y-1 border-t border-vira-neutral-100 dark:border-white/5 pt-3">
                <ThemeToggle />
                <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl
                  hover:bg-vira-neutral-50 dark:hover:bg-white/5 cursor-pointer transition-colors">
                  <div className="w-8 h-8 rounded-full bg-vira-primary-500 flex items-center justify-center shrink-0">
                    <span className="text-white text-xs font-black">CH</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-black dark:text-white truncate">Calvin Hayes</p>
                    <p className="text-[10px] text-vira-neutral-400 dark:text-zinc-500 truncate">iMac Vira-DS</p>
                  </div>
                </div>
              </div>
            </aside>

            {/* ── Main ── */}
            <main className="flex-1 overflow-y-auto">
              <div className="p-8 h-full">
                {children}
              </div>
            </main>

          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}