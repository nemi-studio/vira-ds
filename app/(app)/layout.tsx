import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import ProjectSelector from "@/components/ProjectSelector";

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
    <div className="flex h-screen bg-vira-neutral-50 dark:bg-black">
      {/* Sidebar */}
      <div className="w-64 border-r border-vira-neutral-200 dark:border-white/5 bg-white dark:bg-zinc-950 flex flex-col">
        <div className="p-6">
          <h1 className="text-2xl font-bold text-black dark:text-white">
            <span className="text-vira-primary-500">◈</span> vira
          </h1>
        </div>
        <div className="px-4 mb-4">
          <ProjectSelector />
        </div>
        <nav className="flex-1 px-4">
          <Sidebar />
        </nav>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-auto">
        {children}
      </div>
    </div>
  );
}