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
      <div className="flex h-screen">
        {/* Sidebar */}
        <div
          className="w-64 flex flex-col border-r flex-shrink-0"
          style={{
            backgroundColor: "var(--ui-bg-1)",
            borderColor: "var(--color-border)",
          }}
        >
          <div className="p-6 pb-4">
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

          <div className="px-4 mb-3">
            <ProjectSelector />
          </div>

          <nav className="flex-1 px-3 pb-4 flex flex-col min-h-0">
            <Sidebar />
          </nav>
        </div>

        {/* Main content */}
        <div className="flex-1 overflow-auto relative">
          {children}
        </div>
      </div>

      {/* Theme toggle — fixed top-right of viewport (always within main content area) */}
      <div className="fixed top-4 right-4 z-40">
        <ThemeToggle />
      </div>
    </ProjectProvider>
  );
}
