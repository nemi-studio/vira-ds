import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import ProjectSelector from "@/components/ProjectSelector";
import SidebarLogo from "@/components/SidebarLogo";
import SearchOverlay from "@/components/SearchOverlay";
import { FloatingCounsel } from "@/components/FloatingCounsel";
import { ProjectProvider } from "@/lib/context/ProjectContext";
import { SearchProvider } from "@/lib/context/SearchContext";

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
    <SearchProvider>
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
            <SidebarLogo />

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

        <SearchOverlay />
        <FloatingCounsel />
      </ProjectProvider>
    </SearchProvider>
  );
}
