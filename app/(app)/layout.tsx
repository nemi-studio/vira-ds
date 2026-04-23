import { ThemeToggle } from "@/components/ThemeToggle";
import Sidebar from "@/components/Sidebar";
import UserButton from "@/components/UserButton";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden bg-white dark:bg-zinc-950">
      {/* Sidebar */}
      <aside className="w-[220px] shrink-0 flex flex-col h-full
        bg-vira-neutral-50 dark:bg-zinc-900
        border-r border-vira-neutral-200 dark:border-white/5">

        {/* Logo */}
        <div className="px-6 py-6 border-b border-vira-neutral-200 dark:border-white/5">
          <h1 className="text-2xl font-black tracking-tight text-black dark:text-white">
            VIRA.
          </h1>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4">
          <Sidebar />
        </nav>

        {/* Bottom section */}
        <div className="px-3 pb-4 space-y-2 border-t border-vira-neutral-200 dark:border-white/5 pt-3">
          <ThemeToggle />
          <UserButton />
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto bg-white dark:bg-zinc-950">
        <div className="p-8 h-full">
          {children}
        </div>
      </main>
    </div>
  );
}