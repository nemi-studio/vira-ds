import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { ThemeProvider } from "next-themes";
import { ThemeToggle } from "@/components/ThemeToggle";
import SidebarNav from "@/components/Sidebar";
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
}