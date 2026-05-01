import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import ProjectSelector from "@/components/ProjectSelector";
import ThemeToggle from "@/components/ThemeToggle";
import Image from "next/image";
import { ProjectProvider } from "@/lib/context/ProjectContext";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  return (
    <ProjectProvider>
    <div className="flex h-screen bg-vira-neutral-50 dark:bg-black">
      {/* Sidebar */}
      <div className="w-64 border-r border-vira-neutral-200 dark:border-white/5 bg-white dark:bg-zinc-950 flex flex-col">
        <div className="p-6">
          <Image
            src="/vira-logo-dark.svg"
            alt="Vira"
            width={80}
            height={32}
            className="dark:hidden"
          />
          <Image
            src="/vira-logo-light.svg"
            alt="Vira"
            width={80}
            height={32}
            className="hidden dark:block"
          />
        </div>
        <div className="px-4 mb-4">
          <ProjectSelector />
        </div>
        <nav className="flex-1 px-4">
          <Sidebar />
        </nav>
        
        {/* Footer with theme toggle */}
        <div className="p-4 border-t border-vira-neutral-200 dark:border-white/5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-vira-neutral-500 dark:text-zinc-500">
              Theme
            </span>
            <ThemeToggle />
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-auto">
        {children}
      </div>
    </div>
    </ProjectProvider>
  );
}